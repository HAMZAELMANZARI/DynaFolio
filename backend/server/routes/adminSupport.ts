import type { Express, Request, Response, NextFunction } from 'express';
import {
  AuthedRequest,
  supabaseServer,
  writeAudit,
  requireAdmin,
} from '../../server-kernel.ts';

export function registerAdminSupportRoutes(app: Express): void {
  // Admin: support metrics and ticket management.
  app.get('/api/admin/support/summary', requireAdmin, async (_req, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [users, newUsers, openIssues, resolvedIssues] = await Promise.all([
      supabaseServer.from('profiles').select('id', { count: 'exact', head: true }),
      supabaseServer
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', sevenDaysAgo),
      supabaseServer
        .from('support_issues')
        .select('id', { count: 'exact', head: true })
        .in('status', ['open', 'in_progress']),
      supabaseServer
        .from('support_issues')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'resolved'),
    ]);
    res.json({
      totalUsers: users.count ?? 0,
      newUsers7d: newUsers.count ?? 0,
      openIssues: openIssues.count ?? 0,
      resolvedIssues: resolvedIssues.count ?? 0,
    });
  });

  app.get('/api/admin/issues', requireAdmin, async (req, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    let query = supabaseServer
      .from('support_issues')
      .select('id,user_id,subject,status,priority,created_at,updated_at,resolved_at')
      .order('updated_at', { ascending: false });
    if (status === 'open' || status === 'in_progress' || status === 'resolved') {
      query = query.eq('status', status);
    }
    const { data: issues, error } = await query;
    if (error) {
      res.status(500).json({ error: 'Unable to load issues.' });
      return;
    }
    const userIds = Array.from(new Set((issues || []).map((issue) => issue.user_id)));
    const { data: profiles } = userIds.length
      ? await supabaseServer.from('profiles').select('id,email,display_name').in('id', userIds)
      : { data: [] as Array<{ id: string; email: string; display_name: string }> };
    const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
    res.json({
      issues: (issues || []).map((issue) => ({
        ...issue,
        user_email: profileMap.get(issue.user_id)?.email || '',
        user_name: profileMap.get(issue.user_id)?.display_name || '',
      })),
    });
  });

  app.get('/api/admin/issues/:id', requireAdmin, async (req, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const { data: issue, error } = await supabaseServer
      .from('support_issues')
      .select('id,user_id,subject,body,status,priority,created_at,updated_at,resolved_at')
      .eq('id', req.params.id)
      .maybeSingle();
    if (error || !issue) {
      res.status(404).json({ error: 'Issue not found.' });
      return;
    }
    const [{ data: messages }, { data: profile }] = await Promise.all([
      supabaseServer
        .from('support_messages')
        .select('id,author_id,body,is_solution,created_at')
        .eq('issue_id', issue.id)
        .order('created_at', { ascending: true }),
      supabaseServer
        .from('profiles')
        .select('id,email,display_name')
        .eq('id', issue.user_id)
        .maybeSingle(),
    ]);
    const authorIds = Array.from(new Set((messages || []).map((m) => m.author_id)));
    const { data: authors } = authorIds.length
      ? await supabaseServer.from('profiles').select('id,display_name,email').in('id', authorIds)
      : { data: [] as Array<{ id: string; display_name: string; email: string }> };
    res.json({
      issue: { ...issue, user_email: profile?.email || '', user_name: profile?.display_name || '' },
      messages: messages || [],
      authors: authors || [],
    });
  });

  app.post(
    '/api/admin/issues/:id/messages',
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      if (!supabaseServer) {
        res.status(503).json({ error: 'Database backend is not configured.' });
        return;
      }
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      const isSolution = Boolean(req.body?.isSolution);
      if (body.length < 1 || body.length > 5000) {
        res.status(400).json({ error: 'Message must be 1 to 5000 characters.' });
        return;
      }
      const { data: issue } = await supabaseServer
        .from('support_issues')
        .select('id,status')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!issue) {
        res.status(404).json({ error: 'Issue not found.' });
        return;
      }

      if (isSolution) {
        await supabaseServer
          .from('support_messages')
          .update({ is_solution: false })
          .eq('issue_id', issue.id)
          .eq('is_solution', true);
      }

      const { data: message, error } = await supabaseServer
        .from('support_messages')
        .insert({
          issue_id: issue.id,
          author_id: req.authUser!.id,
          body,
          is_solution: isSolution,
        })
        .select('id,author_id,body,is_solution,created_at')
        .single();
      if (error || !message) {
        res.status(500).json({ error: 'Unable to send the reply.' });
        return;
      }

      const nextStatus = isSolution
        ? 'resolved'
        : issue.status === 'open'
          ? 'in_progress'
          : issue.status;
      const { data: updatedIssue } = await supabaseServer
        .from('support_issues')
        .update({
          status: nextStatus,
          resolved_at: nextStatus === 'resolved' ? new Date().toISOString() : null,
        })
        .eq('id', issue.id)
        .select('id,status,priority,updated_at,resolved_at')
        .single();

      await writeAudit({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        action: isSolution ? 'issue.solution' : 'issue.reply',
        entity: 'support_issues',
        entityId: issue.id,
        req,
      });

      res.status(201).json({ message, issue: updatedIssue });
    },
  );

  app.patch('/api/admin/issues/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const status = req.body?.status;
    const priority = req.body?.priority;
    const patch: Record<string, unknown> = {};
    if (status !== undefined) {
      if (status !== 'open' && status !== 'in_progress' && status !== 'resolved') {
        res.status(400).json({ error: 'Invalid issue status.' });
        return;
      }
      patch.status = status;
      patch.resolved_at = status === 'resolved' ? new Date().toISOString() : null;
    }
    if (priority !== undefined) {
      if (priority !== 'low' && priority !== 'normal' && priority !== 'high') {
        res.status(400).json({ error: 'Invalid issue priority.' });
        return;
      }
      patch.priority = priority;
    }
    if (Object.keys(patch).length === 0) {
      res.status(400).json({ error: 'Nothing to update.' });
      return;
    }
    const { data, error } = await supabaseServer
      .from('support_issues')
      .update(patch)
      .eq('id', req.params.id)
      .select('id,status,priority,updated_at,resolved_at')
      .maybeSingle();
    if (error || !data) {
      res.status(404).json({ error: 'Issue not found.' });
      return;
    }
    await writeAudit({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'issue.updated',
      entity: 'support_issues',
      entityId: data.id,
      req,
      metadata: patch,
    });
    res.json({ issue: data });
  });
}
