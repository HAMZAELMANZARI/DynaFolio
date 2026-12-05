import type { Express, Request, Response } from 'express';
import {
  supabaseServer,
  ensureStore,
  saveStore,
  saveUserStore,
  getPublicUserStoreBySlug,
  hasOwnerScopedContent,
  getOwnerBySlug,
  listPublicUsersSupabase,
  loadAllFromSupabase,
  logger,
} from '../../server-kernel.ts';
import {
  PORTRAIT_FILENAME,
} from '../../../shared/portfolioUtils.ts';

export function registerPublicRoutes(app: Express): void {
  async function listPublicUsers(): Promise<Array<{ slug: string; name: string; headline: string }>> {
    if (await hasOwnerScopedContent()) {
      return listPublicUsersSupabase();
    }
    return [];
  }

  app.get('/api/public/users', async (_req: Request, res: Response) => {
    res.json({ users: await listPublicUsers() });
  });

  app.get('/api/public/portfolio', async (req: Request, res: Response) => {
    const slug = typeof req.query.user === 'string' ? req.query.user.trim().toLowerCase() : '';
    const ownerScoped = await hasOwnerScopedContent();

    async function respondForOwner(owner: { userId: string; email: string; slug: string; name: string; headline: string }) {
      if (ownerScoped) {
        const sb = await loadAllFromSupabase(owner.userId);
        if (sb) {
          return res.json({
            profile: sb.profile,
            projects: sb.projects.filter((p) => p.status === 'Published'),
            techStacks: sb.techStacks.filter((t) => t.status === 'Published').sort((a,b)=>a.order-b.order),
            blogs: sb.blogs.filter((b) => b.status === 'Published'),
            portraitUrl: sb.profile.portraitUrl,
            databaseMode: 'supabase',
            user: { slug: owner.slug, name: sb.profile.brandName || owner.name, headline: sb.profile.heroHeadline || owner.headline },
          });
        }
      }
      const found = await getPublicUserStoreBySlug(owner.slug);
      if (!found) return res.status(404).json({ error: 'Portfolio not found.' });
      const store = found.store;
      return res.json({
        profile: store.profile,
        projects: store.projects.filter((p) => p.status === 'Published'),
        techStacks: store.techStacks.filter((t) => t.status === 'Published').sort((a,b)=>a.order-b.order),
        blogs: store.blogs.filter((b) => b.status === 'Published'),
        portraitUrl: store.profile.portraitUrl,
        databaseMode: 'supabase-storage',
        user: { slug: owner.slug, name: store.profile.brandName, headline: store.profile.heroHeadline },
      });
    }

    if (slug) {
      if (ownerScoped) {
        const owner = await getOwnerBySlug(slug);
        if (owner) return respondForOwner(owner);
      }
      const found = await getPublicUserStoreBySlug(slug);
      if (!found) return res.status(404).json({ error: 'Portfolio not found.' });
      const store = found.store;
      return res.json({
        profile: store.profile,
        projects: store.projects.filter((p) => p.status === 'Published'),
        techStacks: store.techStacks.filter((t) => t.status === 'Published').sort((a,b)=>a.order-b.order),
        blogs: store.blogs.filter((b) => b.status === 'Published'),
        portraitUrl: store.profile.portraitUrl,
        databaseMode: 'supabase-storage',
        user: { slug, name: store.profile.brandName, headline: store.profile.heroHeadline },
      });
    }

    const users = await listPublicUsers();
    if (users.length > 0) {
      const first = users[0];
      if (ownerScoped) {
        const owner = await getOwnerBySlug(first.slug);
        if (owner) return respondForOwner(owner);
      }
      const found = await getPublicUserStoreBySlug(first.slug);
      if (found) {
        const store = found.store;
        return res.json({
          profile: store.profile, projects: store.projects.filter((p)=>p.status==='Published'),
          techStacks: store.techStacks.filter((t)=>t.status==='Published').sort((a,b)=>a.order-b.order),
          blogs: store.blogs.filter((b)=>b.status==='Published'), portraitUrl: store.profile.portraitUrl,
          databaseMode: 'supabase-storage', user: { slug:first.slug, name: store.profile.brandName, headline: store.profile.heroHeadline },
        });
      }
    }

    const store = await ensureStore();
    res.json({
      profile: store.profile,
      projects: store.projects.filter((p) => p.status === 'Published'),
      techStacks: store.techStacks.filter((t) => t.status === 'Published').sort((a, b) => a.order - b.order),
      blogs: store.blogs.filter((b) => b.status === 'Published'),
      portraitUrl: store.profile.portraitUrl || `/src/assets/images/${PORTRAIT_FILENAME}`,
      databaseMode: supabaseServer ? 'supabase-storage' : 'local-preview',
    });
  });

  app.post('/api/public/blogs/:id/read', async (req: Request, res: Response) => {
    const slug = typeof req.query.user === 'string' ? req.query.user.trim().toLowerCase() : '';
    if (slug && await hasOwnerScopedContent() && supabaseServer) {
      const owner = await getOwnerBySlug(slug);
      if (!owner) return res.status(404).json({ error: 'Portfolio not found.' });
      const { data: row, error } = await supabaseServer.from('blogs').select('id,reads').eq('id', req.params.id).eq('owner_id', owner.userId).eq('status', 'Published').maybeSingle();
      if (error || !row) return res.status(404).json({ error: 'Article not found.' });
      const nextReads = Number(row.reads || 0) + 1;
      await supabaseServer.from('blogs').update({ reads: nextReads }).eq('id', req.params.id).eq('owner_id', owner.userId);
      return res.json({ reads: nextReads });
    }
    if (slug) {
      const found = await getPublicUserStoreBySlug(slug);
      if (!found) return res.status(404).json({ error: 'Portfolio not found.' });
      const blog = found.store.blogs.find((b) => b.id === req.params.id && b.status === 'Published');
      if (!blog) return res.status(404).json({ error: 'Article not found.' });
      blog.reads += 1;
      try {
        await saveUserStore(found.userId, found.store);
      } catch (err) {
        logger.warn('Blog read persistence failed', { userId: found.userId, error: err instanceof Error ? err.message : String(err) });
        return res.status(503).json({ error: 'Unable to record the read right now.' });
      }
      return res.json({ reads: blog.reads });
    }
    const store = await ensureStore();
    const blog = store.blogs.find((b) => b.id === req.params.id && b.status === 'Published');
    if (!blog) return res.status(404).json({ error: 'Article not found.' });
    blog.reads += 1;
    try {
      await saveStore(store);
    } catch (err) {
      logger.warn('Global blog read persistence failed', { error: err instanceof Error ? err.message : String(err) });
      return res.status(503).json({ error: 'Unable to record the read right now.' });
    }
    res.json({ reads: blog.reads });
  });
}
