import type { Express, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import {
  AppRole,
  AuthedRequest,
  supabaseServer,
  supabaseAuth,
  writeAudit,
  loginAttempts,
  getClientIp,
  checkRateLimit,
  recordAttempt,
  requireAdmin,
  sessionCookie,
  cookieIsSecure,
  validateInviteInput,
  hashInviteToken,
  invitationIsRedeemable,
  logger,
} from '../../server-kernel.ts';
import type {
  Invitation,
} from '../../../shared/types.ts';

export function registerInvitationRoutes(app: Express): void {
  // Invited users set their own password with a one-time, hashed token.
  app.post('/api/auth/accept-invite', async (req: Request, res: Response) => {
    try {
      if (!supabaseServer || !supabaseAuth) {
        res.status(503).json({ error: 'Authentication backend is not configured.' });
        return;
      }
      const ip = getClientIp(req);
      const limit = checkRateLimit(loginAttempts, `invite:${ip}`, 10);
      if (!limit.allowed) {
        res.status(429).json({ error: 'Too many attempts. Try again later.' });
        return;
      }

      const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const inputError = validateInviteInput(token, password);
      if (inputError) {
        res.status(400).json({ error: inputError });
        return;
      }

      recordAttempt(loginAttempts, `invite:${ip}`);
      const tokenHash = hashInviteToken(token);
      const { data: invitation, error } = await supabaseServer
        .from('invitations')
        .select('id,email,role,user_id,expires_at,accepted_at')
        .eq('token_hash', tokenHash)
        .maybeSingle();

      if (error || !invitation || !invitationIsRedeemable(invitation)) {
        res.status(400).json({ error: 'Invitation is invalid or has expired.' });
        return;
      }

      const { data: claimed, error: claimError } = await supabaseServer
        .from('invitations')
        .update({ accepted_at: new Date().toISOString() })
        .eq('id', invitation.id)
        .is('accepted_at', null)
        .select('id');
      if (claimError || !claimed || claimed.length === 0) {
        res.status(400).json({ error: 'Invitation is invalid or has expired.' });
        return;
      }

      const { error: updateError } = await supabaseServer.auth.admin.updateUserById(
        invitation.user_id,
        { password, email_confirm: true },
      );
      if (updateError) {
        res.status(500).json({ error: 'Unable to set the account password.' });
        return;
      }

      const { data: signIn } = await supabaseAuth.auth.signInWithPassword({
        email: invitation.email,
        password,
      });

      await writeAudit({
        actorId: invitation.user_id,
        actorEmail: invitation.email,
        action: 'invitation.accepted',
        entity: 'invitations',
        entityId: invitation.id,
        req,
      });

      const expiresAt = (signIn.session?.expires_at || 0) * 1000;
      if (signIn.session?.access_token) {
        res.setHeader('Set-Cookie', sessionCookie(signIn.session.access_token, expiresAt, cookieIsSecure(req)));
      }
      res.json({
        token: '',
        email: invitation.email,
        role: invitation.role,
        userId: invitation.user_id,
        expiresAt,
      });
    } catch (err) {
      logger.fromError('Invitation acceptance failed', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to accept invitation.',
      });
    }
  });

  // Admin: invite a member/reviewer/admin.
  app.post('/api/admin/invitations', requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      if (!supabaseServer) {
        res.status(503).json({ error: 'Database backend is not configured.' });
        return;
      }
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const requestedRole = req.body?.role;
      const role: AppRole =
        requestedRole === 'admin' ? 'admin' : requestedRole === 'reviewer' ? 'reviewer' : 'member';

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const { data: existing } = await supabaseServer
        .from('invitations')
        .select('id')
        .eq('email', email)
        .is('accepted_at', null)
        .maybeSingle();
      if (existing) {
        res.status(409).json({ error: 'A pending invitation already exists for this email.' });
        return;
      }

      const tempPassword = crypto.randomBytes(32).toString('base64url') + 'Aa1!';
      const { data: created, error: createError } = await supabaseServer.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { display_name: email.split('@')[0] },
      });
      if (createError || !created.user) {
        res.status(409).json({
          error: createError?.message || 'Unable to create the invited account.',
        });
        return;
      }

      const { error: roleError } = await supabaseServer
        .from('user_roles')
        .upsert(
          { user_id: created.user.id, role, granted_by: req.authUser!.id },
          { onConflict: 'user_id,role' },
        );
      if (roleError) {
        res.status(500).json({ error: 'Account created but role assignment failed.' });
        return;
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashInviteToken(rawToken);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const { error: inviteError } = await supabaseServer.from('invitations').insert({
        email,
        role,
        token_hash: tokenHash,
        invited_by: req.authUser!.id,
        expires_at: expiresAt,
        user_id: created.user.id,
      });
      if (inviteError) {
        res.status(500).json({ error: 'Unable to create invitation record.' });
        return;
      }

      await writeAudit({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        action: 'invitation.created',
        entity: 'invitations',
        entityId: created.user.id,
        req,
        metadata: { email, role },
      });

      res.status(201).json({
        invitation: { email, role, expiresAt },
        acceptToken: rawToken,
        acceptUrl: `/admin/login#invite=${rawToken}`,
      });
    } catch (err) {
      logger.fromError('Invitation creation failed', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to create invitation.',
      });
    }
  });

  app.get('/api/admin/invitations', requireAdmin, async (_req: AuthedRequest, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const { data, error } = await supabaseServer
      .from('invitations')
      .select('id,email,role,expires_at,accepted_at,created_at')
      .order('created_at', { ascending: false });
    if (error) {
      res.status(500).json({ error: 'Unable to load invitations.' });
      return;
    }
    res.json({ invitations: data || [] });
  });

  app.delete(
    '/api/admin/invitations/:id',
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      if (!supabaseServer) {
        res.status(503).json({ error: 'Database backend is not configured.' });
        return;
      }
      const id = req.params.id;
      const { data: invitation, error: lookupError } = await supabaseServer
        .from('invitations')
        .select('id,email,user_id,accepted_at')
        .eq('id', id)
        .maybeSingle();
      if (lookupError) {
        res.status(500).json({ error: 'Unable to load invitation.' });
        return;
      }
      if (!invitation) {
        res.status(404).json({ error: 'Invitation not found.' });
        return;
      }
      if (invitation.accepted_at) {
        res.status(409).json({ error: 'Accepted invitations cannot be revoked.' });
        return;
      }
      if (invitation.user_id) {
        const { error: userError } = await supabaseServer.auth.admin.deleteUser(
          invitation.user_id,
        );
        if (userError) {
          res.status(409).json({ error: 'Unable to revoke the pending account.' });
          return;
        }
      }
      const { error } = await supabaseServer.from('invitations').delete().eq('id', id);
      if (error) {
        res.status(400).json({ error: 'Unable to revoke invitation.' });
        return;
      }
      await writeAudit({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        action: 'invitation.revoked',
        entity: 'invitations',
        entityId: id,
        req,
        metadata: { email: invitation.email },
      });
      res.status(204).end();
    },
  );
}
