import type { Express, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import {
  AuthUser,
  AuthedRequest,
  supabaseServer,
  defaultUserStore,
  ensureUserStore,
  saveUserStore,
  userSlugFromEmail,
  hasOwnerScopedContent,
  ensureUserProfileSlug,
  loadAllFromSupabase,
  type StoreData,
  formatShortDate,
  requireAuth,
  computeOverview,
  sanitizeStatus,
  sanitizeTechIcon,
  sanitizeUrl,
  requestBody,
  parsePatchSkills,
  validateProjectPatch,
  validateBlogPatch,
  validateTechStackPatch,
  getUserOverview,
  logger,
} from '../../server-kernel.ts';
import type {
  BlogPost,
  Project,
  SiteProfile,
  TechStackCategory,
} from '../../../shared/types.ts';
import {
  DEFAULT_SITE_PROFILE,
  parseSkillTags,
} from '../../../shared/portfolioUtils.ts';

export function registerAccountContentRoutes(app: Express): void {
  async function ensureOwnerProfileRow(user: AuthUser): Promise<void> {
    if (!supabaseServer) return;
    const slug = await ensureUserProfileSlug(user);
    const displayName = user.email.split('@')[0] || 'User';
    try {
      await supabaseServer.from('site_profile').upsert({
        id: `profile-${user.id.slice(0,12)}`, owner_id: user.id,
        brand_initial: (displayName[0]||'U').toUpperCase(), brand_name: displayName, availability_text: DEFAULT_SITE_PROFILE.availabilityText,
        hero_headline: `${displayName}'s portfolio`, hero_bio: DEFAULT_SITE_PROFILE.heroBio, portrait_url: DEFAULT_SITE_PROFILE.portraitUrl,
        portrait_title: displayName, portrait_subtitle: DEFAULT_SITE_PROFILE.portraitSubtitle, experience_label: DEFAULT_SITE_PROFILE.experienceLabel,
        projects_heading: DEFAULT_SITE_PROFILE.projectsHeading, projects_subtitle: DEFAULT_SITE_PROFILE.projectsSubtitle,
        skills_heading: DEFAULT_SITE_PROFILE.skillsHeading, skills_subtitle: DEFAULT_SITE_PROFILE.skillsSubtitle,
        blog_heading: DEFAULT_SITE_PROFILE.blogHeading, blog_subtitle: DEFAULT_SITE_PROFILE.blogSubtitle,
        contact_heading: DEFAULT_SITE_PROFILE.contactHeading, contact_subtitle: DEFAULT_SITE_PROFILE.contactSubtitle,
        contact_email: user.email, github_handle: DEFAULT_SITE_PROFILE.githubHandle, github_url: DEFAULT_SITE_PROFILE.githubUrl,
        footer_text: DEFAULT_SITE_PROFILE.footerText, updated_at: new Date().toISOString(),
      }, { onConflict: 'owner_id' });
    } catch (err) {
      logger.warn('Owner site profile upsert failed', { userId: user.id, error: err instanceof Error ? err.message : String(err) });
    }
    try {
      await supabaseServer.from('profiles').upsert({ id:user.id, email:user.email, portfolio_slug: slug, display_name: displayName }, { onConflict:'id' });
    } catch (err) {
      logger.warn('Owner profile slug upsert failed', { userId: user.id, error: err instanceof Error ? err.message : String(err) });
    }
  }

  async function respondWithStorage(
    user: AuthUser,
    store: StoreData,
    res: Response,
    status = 200,
  ): Promise<void> {
    if (!supabaseServer) {
      res.status(503).json({ error: 'Supabase Storage is not configured.' });
      return;
    }
    try {
      await saveUserStore(user.id, store);
    } catch (err) {
      logger.warn('Supabase Storage write failed', {
        userId: user.id,
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(503).json({ error: 'Unable to save your portfolio to Supabase Storage.' });
      return;
    }
    res.status(status).json(computeOverview(store, 'supabase-storage'));
  }

  app.post('/api/account/projects', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const stack = typeof req.body?.stack === 'string' ? req.body.stack.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (title.length < 2 || title.length > 120) return res.status(400).json({ error: 'Project title must be 2–120 characters.' });
    if (stack.length < 2 || stack.length > 120) return res.status(400).json({ error: 'Tech stack must be 2–120 characters.' });
    if (description.length < 10 || description.length > 500) return res.status(400).json({ error: 'Description must be 10–500 characters.' });
    const project: Project = { id:`proj-${crypto.randomUUID().slice(0,8)}`, title, stack, description, imageUrl:sanitizeUrl(req.body?.imageUrl), liveUrl:sanitizeUrl(req.body?.liveUrl,'https://demo.ehtshamul.dev'), githubUrl:sanitizeUrl(req.body?.githubUrl,'https://github.com/ehtshamul'), status:sanitizeStatus(req.body?.status), featured:req.body?.featured!==false, updatedAt:formatShortDate() };
    if (await hasOwnerScopedContent() && supabaseServer) {
      await ensureOwnerProfileRow(user);
      const { error } = await supabaseServer.from('projects').insert({ id:project.id, owner_id:user.id, title, stack, description, image_url:project.imageUrl, live_url:project.liveUrl, github_url:project.githubUrl, status:project.status, featured:project.featured, updated_at:new Date().toISOString() });
      if (error) return res.status(500).json({ error: 'Unable to save project.' });
      return res.status(201).json(await getUserOverview(user));
    }
    const store = await ensureUserStore(user.id, user.email, user.email.split('@')[0]); store.projects.unshift(project); return respondWithStorage(user, store, res, 201);
  });

  app.patch('/api/account/projects/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = requestBody(req.body);
    const invalid = validateProjectPatch(body);
    if (invalid) return res.status(400).json({ error: invalid });
    const user=req.authUser!;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof body.title==='string') patch.title=body.title.trim();
      if (typeof body.stack==='string') patch.stack=body.stack.trim();
      if (typeof body.description==='string') patch.description=body.description.trim();
      if (body.imageUrl!==undefined) patch.image_url=sanitizeUrl(body.imageUrl);
      if (body.liveUrl!==undefined) patch.live_url=sanitizeUrl(body.liveUrl);
      if (body.githubUrl!==undefined) patch.github_url=sanitizeUrl(body.githubUrl);
      if (body.status!==undefined) patch.status=sanitizeStatus(body.status);
      if (typeof body.featured==='boolean') patch.featured=body.featured;
      const { data, error } = await supabaseServer.from('projects').update(patch).eq('id', req.params.id).eq('owner_id', user.id).select('id');
      if (error) return res.status(500).json({ error: 'Unable to update project.' });
      if (!data || data.length===0) return res.status(404).json({ error: 'Project not found.' });
      return res.json(await getUserOverview(user));
    }
    const store = await ensureUserStore(user.id, user.email, user.email.split('@')[0]);
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });
    if (typeof body.title === 'string') project.title=body.title.trim();
    if (typeof body.stack === 'string') project.stack=body.stack.trim();
    if (typeof body.description === 'string') project.description=body.description.trim();
    if (body.imageUrl !== undefined) project.imageUrl = sanitizeUrl(body.imageUrl);
    if (body.liveUrl !== undefined) project.liveUrl = sanitizeUrl(body.liveUrl);
    if (body.githubUrl !== undefined) project.githubUrl = sanitizeUrl(body.githubUrl);
    if (body.status !== undefined) project.status = sanitizeStatus(body.status);
    if (typeof body.featured === 'boolean') project.featured = body.featured;
    project.updatedAt = formatShortDate(); return respondWithStorage(user, store, res);
  });

  app.delete('/api/account/projects/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const { data, error } = await supabaseServer.from('projects').delete().eq('id', req.params.id).eq('owner_id', user.id).select('id');
      if (error) return res.status(500).json({ error: 'Unable to delete project.' });
      if (!data || data.length===0) return res.status(404).json({ error: 'Project not found.' });
      return res.json(await getUserOverview(user));
    }
    const store = await ensureUserStore(user.id, user.email, user.email.split('@')[0]);
    const before = store.projects.length; store.projects = store.projects.filter((p) => p.id !== req.params.id);
    if (store.projects.length === before) return res.status(404).json({ error: 'Project not found.' });
    return respondWithStorage(user, store, res);
  });

  app.post('/api/account/blogs', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!; const title=typeof req.body?.title==='string'?req.body.title.trim():''; const summary=typeof req.body?.summary==='string'?req.body.summary.trim():''; const content=typeof req.body?.content==='string'?req.body.content.trim():'';
    if (title.length<4||title.length>160) return res.status(400).json({error:'Blog title must be 4–160 characters.'});
    if (summary.length<10||summary.length>350) return res.status(400).json({error:'Summary must be 10–350 characters.'});
    if (content.length<20||content.length>15000) return res.status(400).json({error:'Content must be 20–15,000 characters.'});
    const blog: BlogPost = { id:`blog-${crypto.randomUUID().slice(0,8)}`, title, summary, content, readTime: typeof req.body?.readTime==='string' && req.body.readTime.trim()?req.body.readTime.trim().slice(0,40):'5 min read', reads:0, status:sanitizeStatus(req.body?.status), featured:req.body?.featured!==false, publishedAt:formatShortDate() };
    if (await hasOwnerScopedContent() && supabaseServer) {
      await ensureOwnerProfileRow(user);
      const { error } = await supabaseServer.from('blogs').insert({ id:blog.id, owner_id:user.id, title, summary, content, read_time:blog.readTime, reads:0, status:blog.status, featured:blog.featured, published_at:new Date().toISOString() });
      if (error) return res.status(500).json({ error:'Unable to save blog post.' });
      return res.status(201).json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); store.blogs.unshift(blog); return respondWithStorage(user, store, res, 201);
  });

  app.patch('/api/account/blogs/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = requestBody(req.body);
    const invalid = validateBlogPatch(body);
    if (invalid) return res.status(400).json({ error: invalid });
    const user=req.authUser!;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const patch: Record<string, unknown> = {};
      if (typeof body.title==='string') patch.title=body.title.trim();
      if (typeof body.summary==='string') patch.summary=body.summary.trim();
      if (typeof body.content==='string') patch.content=body.content.trim();
      if (typeof body.readTime==='string') patch.read_time=body.readTime.trim().slice(0,40);
      if (body.status!==undefined) patch.status=sanitizeStatus(body.status);
      if (typeof body.featured==='boolean') patch.featured=body.featured;
      const { data, error } = await supabaseServer.from('blogs').update(patch).eq('id', req.params.id).eq('owner_id', user.id).select('id');
      if (error) return res.status(500).json({ error:'Unable to update blog post.' });
      if (!data || data.length===0) return res.status(404).json({ error:'Blog post not found.' });
      return res.json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); const blog=store.blogs.find((b)=>b.id===req.params.id);
    if(!blog) return res.status(404).json({error:'Blog post not found.'});
    if (typeof body.title==='string') blog.title=body.title.trim();
    if (typeof body.summary==='string') blog.summary=body.summary.trim();
    if (typeof body.content==='string') blog.content=body.content.trim();
    if (typeof body.readTime==='string' && body.readTime.trim()) blog.readTime=body.readTime.trim().slice(0,40);
    if (body.status!==undefined) blog.status=sanitizeStatus(body.status);
    if (typeof body.featured==='boolean') blog.featured=body.featured;
    return respondWithStorage(user, store, res);
  });

  app.delete('/api/account/blogs/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const { data, error } = await supabaseServer.from('blogs').delete().eq('id', req.params.id).eq('owner_id', user.id).select('id');
      if (error) return res.status(500).json({ error:'Unable to delete blog post.' });
      if (!data || data.length===0) return res.status(404).json({ error:'Blog post not found.' });
      return res.json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); const before=store.blogs.length; store.blogs=store.blogs.filter((b)=>b.id!==req.params.id);
    if(store.blogs.length===before) return res.status(404).json({error:'Blog post not found.'});
    return respondWithStorage(user, store, res);
  });

  app.patch('/api/account/messages/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!; const read = req.body?.read !== false;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const { data, error } = await supabaseServer.from('messages').update({ read }).eq('id', req.params.id).eq('owner_id', user.id).select('id');
      if (error) return res.status(500).json({ error:'Unable to update message.' });
      if (!data || data.length===0) return res.status(404).json({ error:'Message not found.' });
      return res.json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); const msg=store.messages.find((m)=>m.id===req.params.id);
    if(!msg) return res.status(404).json({error:'Message not found.'}); msg.read=read; return respondWithStorage(user, store, res);
  });

  app.post('/api/account/messages/mark-all-read', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const { error } = await supabaseServer.from('messages').update({ read: true }).eq('owner_id', user.id).eq('read', false);
      if (error) return res.status(500).json({ error:'Unable to update messages.' });
      return res.json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); store.messages=store.messages.map((m)=>({ ...m, read:true })); return respondWithStorage(user, store, res);
  });

  app.delete('/api/account/messages/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const { data, error } = await supabaseServer.from('messages').delete().eq('id', req.params.id).eq('owner_id', user.id).select('id');
      if (error) return res.status(500).json({ error:'Unable to delete message.' });
      if (!data || data.length===0) return res.status(404).json({ error:'Message not found.' });
      return res.json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); const before=store.messages.length; store.messages=store.messages.filter((m)=>m.id!==req.params.id);
    if(store.messages.length===before) return res.status(404).json({error:'Message not found.'});
    return respondWithStorage(user, store, res);
  });

  app.patch('/api/account/site-profile', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!; const body = (req.body ?? {}) as Record<string, unknown>;
    const pickText = (key: keyof SiteProfile, maxLen: number, minLen = 0): string | undefined => { const val = body[key]; if (typeof val !== 'string') return undefined; const trimmed = val.trim().slice(0, maxLen); if (trimmed.length < minLen) return undefined; return trimmed; };
    const brandName = pickText('brandName',60,2); const heroHeadline = pickText('heroHeadline',200,5); const heroBio = pickText('heroBio',600,10); const contactEmail = pickText('contactEmail',160,3);
    if (body.brandName !== undefined && !brandName) return res.status(400).json({ error: 'Display name must be 2–60 characters.' });
    if (body.heroHeadline !== undefined && !heroHeadline) return res.status(400).json({ error: 'Hero headline must be 5–200 characters.' });
    if (body.heroBio !== undefined && !heroBio) return res.status(400).json({ error: 'Hero bio must be 10–600 characters.' });
    if (contactEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return res.status(400).json({ error: 'Please provide a valid contact email address.' });
    if (await hasOwnerScopedContent() && supabaseServer) {
      await ensureOwnerProfileRow(user);
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      const map: Array<[string,string,number,number]> = [['brandInitial','brand_initial',4,1],['brandName','brand_name',60,2],['availabilityText','availability_text',100,2],['heroHeadline','hero_headline',200,5],['heroBio','hero_bio',600,10],['portraitTitle','portrait_title',80,1],['portraitSubtitle','portrait_subtitle',120,1],['experienceLabel','experience_label',40,1],['projectsHeading','projects_heading',80,2],['projectsSubtitle','projects_subtitle',220,0],['skillsHeading','skills_heading',80,2],['skillsSubtitle','skills_subtitle',220,0],['blogHeading','blog_heading',80,2],['blogSubtitle','blog_subtitle',220,0],['contactHeading','contact_heading',80,2],['contactSubtitle','contact_subtitle',350,0],['contactEmail','contact_email',160,3],['githubHandle','github_handle',120,2],['footerText','footer_text',200,2]];
      for (const [k,col,max,min] of map) { const v = pickText(k as keyof SiteProfile, max, min); if (v !== undefined) patch[col] = k==='brandInitial'?v.toUpperCase():v; }
      if (body.portraitUrl !== undefined) patch.portrait_url = sanitizeUrl(body.portraitUrl, DEFAULT_SITE_PROFILE.portraitUrl);
      if (body.githubUrl !== undefined) patch.github_url = sanitizeUrl(body.githubUrl, DEFAULT_SITE_PROFILE.githubUrl);
      const { data, error } = await supabaseServer.from('site_profile').update(patch).eq('owner_id', user.id).select('owner_id');
      if (error || !data || data.length===0) {
        const base = (await loadAllFromSupabase(user.id))?.profile || defaultUserStore(user.email, user.email.split('@')[0]).profile;
        await supabaseServer.from('site_profile').upsert({ id:`profile-${user.id.slice(0,12)}`, owner_id:user.id, brand_initial:(pickText('brandInitial',4,1)??base.brandInitial).toUpperCase(), brand_name:brandName??base.brandName, availability_text:pickText('availabilityText',100,2)??base.availabilityText, hero_headline:heroHeadline??base.heroHeadline, hero_bio:heroBio??base.heroBio, portrait_url: body.portraitUrl!==undefined ? sanitizeUrl(body.portraitUrl,base.portraitUrl):base.portraitUrl, portrait_title:pickText('portraitTitle',80,1)??base.portraitTitle, portrait_subtitle:pickText('portraitSubtitle',120,1)??base.portraitSubtitle, experience_label:pickText('experienceLabel',40,1)??base.experienceLabel, projects_heading:pickText('projectsHeading',80,2)??base.projectsHeading, projects_subtitle:pickText('projectsSubtitle',220,0)??base.projectsSubtitle, skills_heading:pickText('skillsHeading',80,2)??base.skillsHeading, skills_subtitle:pickText('skillsSubtitle',220,0)??base.skillsSubtitle, blog_heading:pickText('blogHeading',80,2)??base.blogHeading, blog_subtitle:pickText('blogSubtitle',220,0)??base.blogSubtitle, contact_heading:pickText('contactHeading',80,2)??base.contactHeading, contact_subtitle:pickText('contactSubtitle',350,0)??base.contactSubtitle, contact_email:contactEmail??base.contactEmail, github_handle:pickText('githubHandle',120,2)??base.githubHandle, github_url: body.githubUrl!==undefined ? sanitizeUrl(body.githubUrl,base.githubUrl):base.githubUrl, footer_text:pickText('footerText',200,2)??base.footerText, updated_at:new Date().toISOString() }, { onConflict:'owner_id' });
      }
      try {
        await supabaseServer.from('profiles').upsert({ id:user.id, email:user.email, display_name: brandName || undefined, headline: heroHeadline || undefined, portfolio_slug: userSlugFromEmail(user.email||user.id) }, { onConflict:'id' });
      } catch (err) {
        logger.warn('Profile refresh upsert failed', { userId: user.id, error: err instanceof Error ? err.message : String(err) });
      }
      return res.json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); const existing=store.profile;
    store.profile = { ...existing, brandInitial:(pickText('brandInitial',4,1)??existing.brandInitial).toUpperCase(), brandName:brandName??existing.brandName, availabilityText:pickText('availabilityText',100,2)??existing.availabilityText, heroHeadline:heroHeadline??existing.heroHeadline, heroBio:heroBio??existing.heroBio, portraitUrl: body.portraitUrl!==undefined ? sanitizeUrl(body.portraitUrl,existing.portraitUrl):existing.portraitUrl, portraitTitle:pickText('portraitTitle',80,1)??existing.portraitTitle, portraitSubtitle:pickText('portraitSubtitle',120,1)??existing.portraitSubtitle, experienceLabel:pickText('experienceLabel',40,1)??existing.experienceLabel, projectsHeading:pickText('projectsHeading',80,2)??existing.projectsHeading, projectsSubtitle:pickText('projectsSubtitle',220,0)??existing.projectsSubtitle, skillsHeading:pickText('skillsHeading',80,2)??existing.skillsHeading, skillsSubtitle:pickText('skillsSubtitle',220,0)??existing.skillsSubtitle, blogHeading:pickText('blogHeading',80,2)??existing.blogHeading, blogSubtitle:pickText('blogSubtitle',220,0)??existing.blogSubtitle, contactHeading:pickText('contactHeading',80,2)??existing.contactHeading, contactSubtitle:pickText('contactSubtitle',350,0)??existing.contactSubtitle, contactEmail:contactEmail??existing.contactEmail, githubHandle:pickText('githubHandle',120,2)??existing.githubHandle, githubUrl: body.githubUrl!==undefined ? sanitizeUrl(body.githubUrl,existing.githubUrl):existing.githubUrl, footerText:pickText('footerText',200,2)??existing.footerText, updatedAt:formatShortDate() };
    return respondWithStorage(user, store, res);
  });

  app.post('/api/account/tech-stacks', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!; const title=typeof req.body?.title==='string'?req.body.title.trim():''; const description=typeof req.body?.description==='string'?req.body.description.trim():''; const skills=parseSkillTags(Array.isArray(req.body?.skills)?req.body.skills:typeof req.body?.skills==='string'?req.body.skills:[]);
    if (title.length<2||title.length>80) return res.status(400).json({error:'Category title must be 2–80 characters.'});
    if (description.length<5||description.length>300) return res.status(400).json({error:'Category description must be 5–300 characters.'});
    if (skills.length===0) return res.status(400).json({error:'Please include at least one skill tag.'});
    const item: TechStackCategory = { id:`tech-${crypto.randomUUID().slice(0,8)}`, title, icon:sanitizeTechIcon(req.body?.icon), description, skills, status:sanitizeStatus(req.body?.status), order:Math.max(1,Math.min(99,Number(req.body?.order)||1)), updatedAt:formatShortDate() };
    if (await hasOwnerScopedContent() && supabaseServer) {
      await ensureOwnerProfileRow(user);
      const { error } = await supabaseServer.from('tech_stacks').insert({ id:item.id, owner_id:user.id, title:item.title, icon:item.icon, description:item.description, skills:item.skills, status:item.status, display_order:item.order, updated_at:new Date().toISOString() });
      if (error) return res.status(500).json({ error:'Unable to save tech stack.' });
      return res.status(201).json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); store.techStacks.push(item); store.techStacks.sort((a,b)=>a.order-b.order); return respondWithStorage(user, store, res, 201);
  });

  app.patch('/api/account/tech-stacks/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = requestBody(req.body);
    const invalid = validateTechStackPatch(body);
    if (invalid) return res.status(400).json({ error: invalid });
    const user=req.authUser!;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof body.title==='string') patch.title=body.title.trim();
      if (typeof body.description==='string') patch.description=body.description.trim();
      if (body.skills!==undefined) patch.skills=parsePatchSkills(body.skills);
      if (body.icon!==undefined) patch.icon=sanitizeTechIcon(body.icon);
      if (body.status!==undefined) patch.status=sanitizeStatus(body.status);
      if (body.order!==undefined) patch.display_order=Math.max(1,Math.min(99,Number(body.order)||1));
      const { data, error } = await supabaseServer.from('tech_stacks').update(patch).eq('id', req.params.id).eq('owner_id', user.id).select('id');
      if (error) return res.status(500).json({ error:'Unable to update tech stack.' });
      if (!data || data.length===0) return res.status(404).json({ error:'Technical stack category not found.' });
      return res.json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); const item=store.techStacks.find((t)=>t.id===req.params.id);
    if(!item) return res.status(404).json({error:'Technical stack category not found.'});
    if (typeof body.title==='string') item.title=body.title.trim();
    if (typeof body.description==='string') item.description=body.description.trim();
    if (body.skills!==undefined) item.skills=parsePatchSkills(body.skills);
    if (body.icon!==undefined) item.icon=sanitizeTechIcon(body.icon);
    if (body.status!==undefined) item.status=sanitizeStatus(body.status);
    if (body.order!==undefined) item.order=Math.max(1,Math.min(99,Number(body.order)||1));
    item.updatedAt=formatShortDate(); store.techStacks.sort((a,b)=>a.order-b.order); return respondWithStorage(user, store, res);
  });

  app.delete('/api/account/tech-stacks/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user=req.authUser!;
    if (await hasOwnerScopedContent() && supabaseServer) {
      const { data, error } = await supabaseServer.from('tech_stacks').delete().eq('id', req.params.id).eq('owner_id', user.id).select('id');
      if (error) return res.status(500).json({ error:'Unable to delete tech stack.' });
      if (!data || data.length===0) return res.status(404).json({ error:'Technical stack category not found.' });
      return res.json(await getUserOverview(user));
    }
    const store=await ensureUserStore(user.id,user.email,user.email.split('@')[0]); const before=store.techStacks.length; store.techStacks=store.techStacks.filter((t)=>t.id!==req.params.id);
    if(store.techStacks.length===before) return res.status(404).json({error:'Technical stack category not found.'});
    return respondWithStorage(user, store, res);
  });
}
