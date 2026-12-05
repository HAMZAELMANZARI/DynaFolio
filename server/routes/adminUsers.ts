import type { Express, Request, Response, NextFunction } from 'express';
import {
  AppRole,
  AuthedRequest,
  supabaseServer,
  countAdmins,
  writeAudit,
  requireAdmin,
} from '../../server-kernel.ts';

export function registerAdminUserRoutes(app: Express): void {
  // Admin: list users and change roles.
  app.get('/api/admin/users', requireAdmin, async (_req: AuthedRequest, res: Response) => {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Database backend is not configured.' });
      return;
    }
    const [{ data: profiles, error: profileError }, { data: roles, error: roleError }] =
      await Promise.all([
        supabaseServer
          .from('profiles')
          .select('id,email,display_name,status,created_at')
          .order('created_at', { ascending: false }),
        supabaseServer.from('user_roles').select('user_id,role'),
      ]);
    if (profileError || roleError) {
      res.status(500).json({ error: 'Unable to load users.' });
      return;
    }
    const roleMap = new Map<string, AppRole[]>();
    for (const row of roles || []) {
      const list = roleMap.get(row.user_id) || [];
      list.push(row.role as AppRole);
      roleMap.set(row.user_id, list);
    }
    res.json({
      users: (profiles || []).map((profile) => ({
        ...profile,
        roles: roleMap.get(profile.id) || [],
      })),
    });
  });

  app.patch(
    '/api/admin/users/:id/role',
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      if (!supabaseServer) {
        res.status(503).json({ error: 'Database backend is not configured.' });
        return;
      }
      const userId = req.params.id;
      const requested = req.body?.role;
      const role: AppRole | null =
        requested === 'admin' || requested === 'reviewer' || requested === 'member'
          ? requested
          : null;
      if (!role) {
        res.status(400).json({ error: 'Role must be admin, reviewer, or member.' });
        return;
      }
      if (userId === req.authUser!.id && role !== 'admin') {
        res.status(400).json({ error: 'You cannot remove your own admin role.' });
        return;
      }
      if (role !== 'admin') {
        const { data: targetRoles } = await supabaseServer
          .from('user_roles')
          .select('role')
          .eq('user_id', userId);
        const isAdminTarget = (targetRoles || []).some((r) => r.role === 'admin');
        if (isAdminTarget && (await countAdmins()) === 1) {
          res.status(400).json({ error: 'At least one admin account is required.' });
          return;
        }
      }

      const { error: deleteError } = await supabaseServer
        .from('user_roles')
        .delete()
        .eq('user_id', userId);
      if (deleteError) {
        res.status(500).json({ error: 'Unable to update role.' });
        return;
      }
      const { error: insertError } = await supabaseServer
        .from('user_roles')
        .insert({ user_id: userId, role, granted_by: req.authUser!.id });
      if (insertError) {
        res.status(500).json({ error: 'Unable to assign role.' });
        return;
      }
      await writeAudit({
        actorId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        action: 'user.role_changed',
        entity: 'user_roles',
        entityId: userId,
        req,
        metadata: { role },
      });
      res.json({ ok: true, role });
    },
  );
}
