import type { Express, Request, Response, NextFunction } from 'express';
import {
  AuthedRequest,
  HAS_PRIVILEGED_SUPABASE_KEY,
  clearSessionCookie,
  cookieIsSecure,
  countAdmins,
  supabaseServer,
  requireAuth,
  writeAudit,
} from '../../server-kernel.ts';

export function registerAccountSupportRoutes(app: Express): void {
  // Signed-in account: profile + own support tickets.
  app.get('/api/account/overview', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const userId = req.authUser!.id;
    const [{ data: profile, error: profileError }, { data: issues, error: issueError }] =
      await Promise.all([
        supabaseServer
          .from('profiles')
          .select('id,email,display_name,status,created_at,portfolio_slug')
          .eq('id', userId)
          .maybeSingle(),
        supabaseServer
          .from('support_issues')
          .select('id,subject,status,priority,created_at,updated_at,resolved_at')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false }),
      ]);
    if (profileError || issueError) {
      res.status(500).json({ error: 'Unable to load your account.' });
      return;
    }
    res.json({
      profile: profile || null,
      issues: issues || [],
      counts: {
        open: (issues || []).filter((i) => i.status === 'open').length,
        inProgress: (issues || []).filter((i) => i.status === 'in_progress').length,
        resolved: (issues || []).filter((i) => i.status === 'resolved').length,
      },
    });
  });

  app.patch('/api/account/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 80) : '';
    const { error } = await supabaseServer
      .from('profiles')
      .update({ display_name: displayName })
      .eq('id', req.authUser!.id);
    if (error) {
      res.status(400).json({ error: 'Unable to update your profile.' });
      return;
    }
    res.json({ ok: true, displayName });
  });

  app.delete('/api/account', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!supabaseServer || !HAS_PRIVILEGED_SUPABASE_KEY) {
      res.status(503).json({
        error: 'Account deletion requires the database backend with a privileged key.',
      });
      return;
    }
    const user = req.authUser!;
    const confirmation =
      typeof req.body?.confirm === 'string' ? req.body.confirm.trim().toUpperCase() : '';
    if (confirmation !== 'DELETE') {
      res.status(400).json({ error: 'Type DELETE to confirm account removal.' });
      return;
    }
    if (user.role === 'admin') {
      const admins = await countAdmins();
      if (admins === null || admins <= 1) {
        res.status(409).json({
          error: 'You are the only administrator. Promote another admin before deleting this account.',
        });
        return;
      }
    }
    const { error } = await supabaseServer.auth.admin.deleteUser(user.id);
    if (error) {
      res.status(500).json({ error: 'Unable to delete your account. Please try again.' });
      return;
    }
    await writeAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'account.delete',
      entity: 'user',
      entityId: user.id,
      req,
    });
    res.setHeader('Set-Cookie', clearSessionCookie(cookieIsSecure(req)));
    res.json({ ok: true });
  });

  app.get('/api/account/issues', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const { data, error } = await supabaseServer
      .from('support_issues')
      .select('id,subject,status,priority,created_at,updated_at,resolved_at')
      .eq('user_id', req.authUser!.id)
      .order('updated_at', { ascending: false });
    if (error) {
      res.status(500).json({ error: 'Unable to load your issues.' });
      return;
    }
    res.json({ issues: data || [] });
  });

  app.post('/api/account/issues', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (subject.length < 3 || subject.length > 200) {
      res.status(400).json({ error: 'Subject must be between 3 and 200 characters.' });
      return;
    }
    if (body.length < 1 || body.length > 5000) {
      res.status(400).json({ error: 'Describe your issue in 1 to 5000 characters.' });
      return;
    }
    const { data, error } = await supabaseServer
      .from('support_issues')
      .insert({ user_id: req.authUser!.id, subject, body })
      .select('id,subject,status,priority,created_at,updated_at,resolved_at')
      .single();
    if (error || !data) {
      res.status(500).json({ error: 'Unable to create your issue.' });
      return;
    }
    await supabaseServer.from('support_messages').insert({
      issue_id: data.id,
      author_id: req.authUser!.id,
      body,
    });
    res.status(201).json({ issue: data });
  });

  app.get('/api/account/issues/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const { data: issue, error } = await supabaseServer
      .from('support_issues')
      .select('id,user_id,subject,body,status,priority,created_at,updated_at,resolved_at')
      .eq('id', req.params.id)
      .eq('user_id', req.authUser!.id)
      .maybeSingle();
    if (error || !issue) {
      res.status(404).json({ error: 'Issue not found.' });
      return;
    }
    const { data: messages } = await supabaseServer
      .from('support_messages')
      .select('id,author_id,body,is_solution,created_at')
      .eq('issue_id', issue.id)
      .order('created_at', { ascending: true });
    const authorIds = Array.from(new Set((messages || []).map((m) => m.author_id)));
    const { data: authors } = authorIds.length
      ? await supabaseServer.from('profiles').select('id,display_name,email').in('id', authorIds)
      : { data: [] as Array<{ id: string; display_name: string; email: string }> };
    res.json({ issue, messages: messages || [], authors: authors || [] });
  });

  app.post(
    '/api/account/issues/:id/messages',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      if (!supabaseServer) {
        res.status(503).json({ error: 'Database backend is not configured.' });
        return;
      }
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      if (body.length < 1 || body.length > 5000) {
        res.status(400).json({ error: 'Message must be 1 to 5000 characters.' });
        return;
      }
      const { data: issue } = await supabaseServer
        .from('support_issues')
        .select('id,status')
        .eq('id', req.params.id)
        .eq('user_id', req.authUser!.id)
        .maybeSingle();
      if (!issue) {
        res.status(404).json({ error: 'Issue not found.' });
        return;
      }
      if (issue.status === 'resolved') {
        res.status(409).json({ error: 'This issue is resolved. Open a new issue to continue.' });
        return;
      }
      const { data, error } = await supabaseServer
        .from('support_messages')
        .insert({ issue_id: issue.id, author_id: req.authUser!.id, body })
        .select('id,author_id,body,is_solution,created_at')
        .single();
      if (error || !data) {
        res.status(500).json({ error: 'Unable to send your message.' });
        return;
      }
      await supabaseServer
        .from('support_issues')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', issue.id);
      res.status(201).json({ message: data });
    },
  );
}
