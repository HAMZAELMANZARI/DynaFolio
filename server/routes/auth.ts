import type { Express, Request, Response, NextFunction } from 'express';
import {
  AuthedRequest,
  ENV_ADMIN_EMAIL,
  SUPABASE_URL,
  supabaseServer,
  supabaseAuth,
  detectDatabaseMode,
  fetchUserRole,
  isSuspended,
  countAdmins,
  writeAudit,
  loginAttempts,
  getClientIp,
  checkRateLimit,
  recordAttempt,
  requireAuth,
  sessionCookie,
  clearSessionCookie,
  cookieIsSecure,
  claimAdminBootstrap,
  releaseAdminBootstrapClaim,
  signupRequiresConfirmation,
  logger,
} from '../../server-kernel.ts';

export function registerAuthRoutes(app: Express): void {
  // Auth Status, First-Run Bootstrap, Sign-In, and Invitations
  app.get('/api/auth/status', async (_req: Request, res: Response) => {
    const admins = await countAdmins();
    const needsSetup = admins === null ? true : admins === 0;
    const databaseMode = await detectDatabaseMode();
    res.json({
      needsSetup,
      adminEmail: ENV_ADMIN_EMAIL,
      databaseMode,
      supabaseUrl: SUPABASE_URL,
    });
  });

  app.post('/api/auth/setup', async (req: Request, res: Response) => {
    let bootstrapClaimed = false;
    try {
      if (!supabaseServer || !supabaseAuth) {
        res.status(503).json({ error: 'Authentication backend is not configured.' });
        return;
      }
      const ip = getClientIp(req);
      const limit = checkRateLimit(loginAttempts, `setup:${ip}`, 5);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSec));
        res.status(429).json({ error: 'Too many setup attempts. Try again later.' });
        return;
      }

      const admins = await countAdmins();
      if (admins === null) {
        res.status(503).json({ error: 'Database is not ready for first-run setup.' });
        return;
      }
      if (admins > 0) {
        res.status(409).json({ error: 'Admin account is already configured.' });
        return;
      }

      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
        res.status(400).json({ error: 'Please enter a valid admin email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Admin password must be between 8 and 128 characters.' });
        return;
      }

      recordAttempt(loginAttempts, `setup:${ip}`);

      if (!(await claimAdminBootstrap())) {
        res.status(409).json({ error: 'Admin account is already being configured.' });
        return;
      }
      bootstrapClaimed = true;

      const { data: created, error: createError } = await supabaseServer.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: email.split('@')[0] },
      });
      if (createError || !created.user) {
        await releaseAdminBootstrapClaim();
        bootstrapClaimed = false;
        res.status(400).json({ error: createError?.message || 'Unable to create admin account.' });
        return;
      }

      const { error: roleError } = await supabaseServer
        .from('user_roles')
        .upsert(
          { user_id: created.user.id, role: 'admin', granted_by: created.user.id },
          { onConflict: 'user_id,role' },
        );
      if (roleError) {
        await supabaseServer.auth.admin.deleteUser(created.user.id);
        await releaseAdminBootstrapClaim();
        bootstrapClaimed = false;
        res.status(500).json({ error: 'Unable to complete admin account setup.' });
        return;
      }
      bootstrapClaimed = false;

      const { data: signIn, error: signInError } = await supabaseAuth.auth.signInWithPassword({
        email,
        password,
      });

      await writeAudit({
        actorId: created.user.id,
        actorEmail: email,
        action: 'admin.bootstrap',
        entity: 'user_roles',
        entityId: created.user.id,
        req,
      });

      if (signInError || !signIn.session) {
        res.status(201).json({ token: '', email, role: 'admin', userId: created.user.id, expiresAt: 0 });
        return;
      }

      const expiresAt = (signIn.session.expires_at || 0) * 1000;
      res.setHeader('Set-Cookie', sessionCookie(signIn.session.access_token, expiresAt, cookieIsSecure(req)));
      res.status(201).json({
        token: '',
        email,
        role: 'admin',
        userId: signIn.user?.id || created.user.id,
        expiresAt,
      });
    } catch (err) {
      if (bootstrapClaimed) await releaseAdminBootstrapClaim();
      logger.fromError('Admin setup failed', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to complete admin setup.',
      });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      if (!supabaseAuth) {
        res.status(503).json({ error: 'Authentication backend is not configured.' });
        return;
      }
      const ip = getClientIp(req);
      const limit = checkRateLimit(loginAttempts, ip, 5);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSec));
        res.status(429).json({
          error: `Rate limit exceeded (max 5 attempts / 15 min). Try again in ${Math.ceil(limit.retryAfterSec / 60)} min.`,
        });
        return;
      }

      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const { data, error } = await supabaseAuth.auth.signInWithPassword({ email, password });
      if (error || !data.session || !data.user) {
        recordAttempt(loginAttempts, ip);
        const updated = checkRateLimit(loginAttempts, ip, 5);
        res.status(401).json({
          error:
            updated.remaining > 0
              ? `Invalid email or password. ${updated.remaining} attempt(s) remaining.`
              : 'Rate limit exceeded (max 5 attempts / 15 min).',
        });
        return;
      }

      const [role, suspended] = await Promise.all([
        fetchUserRole(data.user.id),
        isSuspended(data.user.id),
      ]);
      if (!role || suspended || role !== 'admin') {
        res.status(403).json({ error: 'This account does not have admin access.' });
        return;
      }

      loginAttempts.delete(ip);
      const expiresAt = (data.session.expires_at || 0) * 1000;
      res.setHeader('Set-Cookie', sessionCookie(data.session.access_token, expiresAt, cookieIsSecure(req)));
      res.json({
        token: '',
        email: data.user.email || email,
        role: 'admin',
        userId: data.user.id,
        expiresAt,
      });
    } catch (err) {
      logger.fromError('Admin login failed', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Authentication failed.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({
      id: req.authUser?.id,
      email: req.authUser?.email,
      role: req.authUser?.role,
      expiresAt: (req.authUser?.exp || 0) * 1000,
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    res.setHeader('Set-Cookie', clearSessionCookie(cookieIsSecure(req)));
    res.status(204).end();
  });

  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    try {
      if (!supabaseServer || !supabaseAuth) {
        res.status(503).json({ error: 'Authentication backend is not configured.' });
        return;
      }
      const ip = getClientIp(req);
      const limit = checkRateLimit(loginAttempts, `signup:${ip}`, 8);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSec));
        res.status(429).json({ error: 'Too many signup attempts. Try again later.' });
        return;
      }

      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const displayName =
        typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 80) : '';

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }

      recordAttempt(loginAttempts, `signup:${ip}`);

      const { data: existing } = await supabaseServer
        .from('profiles')
        .select('id')
        .eq('email', email)
        .maybeSingle();
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const { data: signedUp, error: signUpError } = await supabaseAuth.auth.signUp({
        email,
        password,
        options: {
          data: displayName ? { display_name: displayName } : {},
        },
      });
      if (signUpError || !signedUp.user) {
        res.status(409).json({
          error:
            signUpError?.message?.includes('already')
              ? 'An account with this email already exists.'
              : signUpError?.message || 'Unable to create your account.',
        });
        return;
      }

      if (signupRequiresConfirmation(signedUp.session)) {
        const unverify = await supabaseServer.auth.admin.updateUserById(signedUp.user.id, {
          email_confirm: false,
        });
        if (unverify.error) {
          await supabaseServer.auth.admin.deleteUser(signedUp.user.id);
          res.status(503).json({ error: 'Email confirmation is required but is not configured.' });
          return;
        }
        const invited = await supabaseServer.auth.admin.inviteUserByEmail(email);
        if (invited.error) {
          await supabaseServer.auth.admin.deleteUser(signedUp.user.id);
          res.status(502).json({ error: 'Unable to send a confirmation email.' });
          return;
        }
      }

      await writeAudit({
        actorId: signedUp.user.id,
        actorEmail: email,
        action: 'user.signup',
        entity: 'profiles',
        entityId: signedUp.user.id,
        req,
        metadata: { requiresConfirmation: true },
      });

      res.status(201).json({
        requiresConfirmation: true,
        email,
        userId: signedUp.user.id,
      });
    } catch (err) {
      logger.fromError('Signup failed', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to create your account.',
      });
    }
  });

  // Public portal sign-in for any active account (member, reviewer, admin).
  app.post('/api/auth/user-login', async (req: Request, res: Response) => {
    try {
      if (!supabaseAuth) {
        res.status(503).json({ error: 'Authentication backend is not configured.' });
        return;
      }
      const ip = getClientIp(req);
      const limit = checkRateLimit(loginAttempts, `user:${ip}`, 5);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSec));
        res.status(429).json({
          error: `Rate limit exceeded (max 5 attempts / 15 min). Try again in ${Math.ceil(limit.retryAfterSec / 60)} min.`,
        });
        return;
      }

      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const { data, error } = await supabaseAuth.auth.signInWithPassword({ email, password });
      if (error || !data.session || !data.user) {
        recordAttempt(loginAttempts, `user:${ip}`);
        const updated = checkRateLimit(loginAttempts, `user:${ip}`, 5);
        res.status(401).json({
          error:
            updated.remaining > 0
              ? `Invalid email or password. ${updated.remaining} attempt(s) remaining.`
              : 'Rate limit exceeded (max 5 attempts / 15 min).',
        });
        return;
      }

      const [role, suspended] = await Promise.all([
        fetchUserRole(data.user.id),
        isSuspended(data.user.id),
      ]);
      if (!role || suspended) {
        res.status(403).json({ error: 'This account is not available. Contact the administrator.' });
        return;
      }

      loginAttempts.delete(`user:${ip}`);
      const expiresAt = (data.session.expires_at || 0) * 1000;
      res.setHeader('Set-Cookie', sessionCookie(data.session.access_token, expiresAt, cookieIsSecure(req)));
      res.json({
        token: '',
        email: data.user.email || email,
        role,
        userId: data.user.id,
        expiresAt,
      });
    } catch (err) {
      logger.fromError('User login failed', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Authentication failed.',
      });
    }
  });
}
