import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  createBlog,
  createProject,
  createTechStack,
  deleteBlog,
  deleteMessage,
  deleteProject,
  deleteTechStack,
  fetchAccountDashboard,
  markAllMessagesRead,
  toggleMessageRead,
  updateBlog,
  updateProject,
  updateSiteProfile,
  updateTechStack,
  uploadImageToStorage,
  type BlogInput,
  type ProjectInput,
  type SiteProfileInput,
  type TechStackInput,
} from '../lib/api';
import {
  DEFAULT_SITE_PROFILE,
  filterBlogs,
  filterMessages,
  filterProjects,
  filterTechStacks,
  parseSkillTags,
  toggleStackToken,
} from '../../../shared/portfolioUtils';
import type { AdminOverviewResponse, BlogPost, ContactMessage, Project, PublishStatus, TechIconName, TechStackCategory } from '../../../shared/types';

type ContentTab = 'projects' | 'tech' | 'blogs' | 'profile' | 'messages';

interface Props { onToast: (m: string) => void; publishToken?: number; onPublishHandled?: () => void; }

const IMAGE_PRESETS = [
  { label: 'TaskFlow Workspace', url: '/src/assets/images/project_taskflow_1796043858850.jpg' },
  { label: 'ShopPulse Analytics', url: '/src/assets/images/project_shoppulse_1796043859087.jpg' },
  { label: 'DevNotes CMS', url: '/src/assets/images/project_devnotes_1796043859153.jpg' },
];
const TECH_ICON_OPTIONS: Array<{ value: TechIconName; label: string }> = [
  { value: 'web', label: 'Frontend / UI' }, { value: 'dns', label: 'Backend / API' }, { value: 'shield', label: 'Auth / Security' },
  { value: 'storage', label: 'Database / Storage' }, { value: 'terminal', label: 'CLI / DevOps' }, { value: 'cloud', label: 'Cloud / Hosting' },
  { value: 'code', label: 'Code / Languages' }, { value: 'layers', label: 'Architecture' },
];

export function UserContentPanel({ onToast, publishToken, onPublishHandled }: Props) {
  const [activeTab, setActiveTab] = useState<ContentTab>('projects');
  const [searchQuery, setSearchQuery] = useState('');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingPortrait, setUploadingPortrait] = useState(false);

  const [profileForm, setProfileForm] = useState<SiteProfileInput>(() => { const { updatedAt: _u, ...rest } = DEFAULT_SITE_PROFILE; return rest; });
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projectForm, setProjectForm] = useState<ProjectInput>({ title:'', stack:'', description:'', imageUrl:'', liveUrl:'', githubUrl:'', status:'Published', featured:true });
  const [techModalOpen, setTechModalOpen] = useState(false);
  const [editingTech, setEditingTech] = useState<TechStackCategory | null>(null);
  const [techSkillsInput, setTechSkillsInput] = useState('');
  const [techForm, setTechForm] = useState<TechStackInput>({ title:'', icon:'web', description:'', skills:[], status:'Published', order:1 });
  const [blogModalOpen, setBlogModalOpen] = useState(false);
  const [editingBlog, setEditingBlog] = useState<BlogPost | null>(null);
  const [blogForm, setBlogForm] = useState<BlogInput>({ title:'', summary:'', content:'', readTime:'5 min read', status:'Published', featured:true });
  const [deleteTarget, setDeleteTarget] = useState<{ type:'project'|'tech'|'blog'|'message'; id:string; label:string } | null>(null);

  const syncProfileFormFromOverview = useCallback((data: AdminOverviewResponse) => {
    if (data.profile) { const { updatedAt: _u, ...rest } = data.profile; setProfileForm(rest); }
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true); setError(null);
    try { const data = await fetchAccountDashboard(); setOverview(data); syncProfileFormFromOverview(data); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to load dashboard data.'); }
    finally { setLoading(false); }
  }, [syncProfileFormFromOverview]);

  useEffect(() => { void loadOverview(); }, [loadOverview]);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') { setProjectModalOpen(false); setTechModalOpen(false); setBlogModalOpen(false); setDeleteTarget(null); } };
    window.addEventListener('keydown', onKeyDown); return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  useEffect(() => {
    if (publishToken) {
      openNewProjectModal();
      onPublishHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publishToken]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProjects = useMemo(() => filterProjects(overview?.projects ?? [], searchQuery), [overview?.projects, searchQuery]);
  const filteredTechStacks = useMemo(() => filterTechStacks(overview?.techStacks ?? [], searchQuery), [overview?.techStacks, searchQuery]);
  const availableTechSkills = useMemo(() => parseSkillTags((overview?.techStacks ?? []).flatMap((c) => c.skills)), [overview?.techStacks]);
  const filteredBlogs = useMemo(() => filterBlogs(overview?.blogs ?? [], searchQuery), [overview?.blogs, searchQuery]);
  const filteredMessages = useMemo(() => filterMessages(overview?.messages ?? [], searchQuery), [overview?.messages, searchQuery]);
  const metrics = overview?.metrics ?? { totalProjects:0,publishedProjects:0,draftProjects:0,totalTechStacks:0,publishedTechStacks:0,totalBlogs:0,publishedBlogs:0,totalReads:0,unreadMessages:0,totalMessages:0 };

  function openNewProjectModal() { setEditingProject(null); setProjectForm({ title:'', stack:'MongoDB · Express · React · Node.js', description:'', imageUrl:IMAGE_PRESETS[0].url, liveUrl:'https://demo.ehtshamul.dev', githubUrl:'https://github.com/ehtshamul', status:'Published', featured:true }); setProjectModalOpen(true); }
  function openEditProjectModal(project: Project) { setEditingProject(project); setProjectForm({ title:project.title, stack:project.stack, description:project.description, imageUrl:project.imageUrl, liveUrl:project.liveUrl, githubUrl:project.githubUrl, status:project.status, featured:project.featured }); setProjectModalOpen(true); }
  function openNewBlogModal() { setEditingBlog(null); setBlogForm({ title:'', summary:'', content:'', readTime:'5 min read', status:'Published', featured:true }); setBlogModalOpen(true); }
  function openEditBlogModal(blog: BlogPost) { setEditingBlog(blog); setBlogForm({ title:blog.title, summary:blog.summary, content:blog.content, readTime:blog.readTime, status:blog.status, featured:blog.featured }); setBlogModalOpen(true); }
  function openNewTechModal() { setEditingTech(null); setTechSkillsInput(''); setTechForm({ title:'', icon:'code', description:'', skills:[], status:'Published', order:(overview?.techStacks.length ?? 0)+1 }); setTechModalOpen(true); }
  function openEditTechModal(item: TechStackCategory) { setEditingTech(item); setTechSkillsInput(item.skills.join(', ')); setTechForm({ title:item.title, icon:item.icon, description:item.description, skills:item.skills, status:item.status, order:item.order }); setTechModalOpen(true); }

  async function withBusy<T>(fn: () => Promise<T>, success?: string): Promise<T | null> {
    if (busyAction) return null; setBusyAction(true); setError(null);
    try { const r = await fn(); if (success) onToast(success); return r; }
    catch (err) { setError(err instanceof Error ? err.message : 'Action failed.'); return null; }
    finally { setBusyAction(false); }
  }

  async function handleSaveProject(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const updated = await withBusy(() => editingProject ? updateProject(editingProject.id, projectForm) : createProject(projectForm), editingProject ? 'Project updated.' : 'Project created.'); if (updated) { setOverview(updated); setProjectModalOpen(false); } }
  async function handleToggleProjectFeatured(project: Project) { const updated = await withBusy(() => updateProject(project.id, { featured: !project.featured }), !project.featured ? `"${project.title}" featured.` : `"${project.title}" unfeatured.`); if (updated) setOverview(updated); }
  async function handleSaveTechStack(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const skills = parseSkillTags(techSkillsInput); if (skills.length === 0) { setError('Please enter at least one skill tag.'); return; } const updated = await withBusy(() => editingTech ? updateTechStack(editingTech.id, { ...techForm, skills }) : createTechStack({ ...techForm, skills }), editingTech ? 'Technical stack updated.' : 'Technical stack created.'); if (updated) { setOverview(updated); setTechModalOpen(false); } }
  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const updated = await withBusy(() => updateSiteProfile(profileForm), 'Site profile updated.'); if (updated) { setOverview(updated); syncProfileFormFromOverview(updated); } }
  async function handleSaveBlog(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const updated = await withBusy(() => editingBlog ? updateBlog(editingBlog.id, blogForm) : createBlog(blogForm), editingBlog ? 'Blog post updated.' : 'Blog post created.'); if (updated) { setOverview(updated); setBlogModalOpen(false); } }
  async function handleConfirmDelete() { if (!deleteTarget) return; const t = deleteTarget; const fn = t.type === 'project' ? () => deleteProject(t.id) : t.type === 'tech' ? () => deleteTechStack(t.id) : t.type === 'blog' ? () => deleteBlog(t.id) : () => deleteMessage(t.id); const updated = await withBusy(fn, `Deleted "${t.label}".`); if (updated) { setOverview(updated); setDeleteTarget(null); } }
  async function handleToggleMessageRead(msg: ContactMessage) { const updated = await withBusy(() => toggleMessageRead(msg.id, !msg.read)); if (updated) setOverview(updated); }
  async function handleMarkAllRead() { const updated = await withBusy(() => markAllMessagesRead(), 'All messages marked as read.'); if (updated) setOverview(updated); }

  async function uploadFile(file: File, onUrl: (url: string) => void, setUploading: (v: boolean) => void) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) { setError('Please select a JPEG, PNG, or WebP image.'); return; }
    if (file.size > 4 * 1024 * 1024) { setError('Image must be smaller than 4 MB.'); return; }
    setUploading(true); setError(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result||'')); r.onerror = () => reject(new Error('Failed to read image.')); r.readAsDataURL(file); });
      const res = await uploadImageToStorage({ filename: file.name, mimeType: file.type, dataBase64 }); onUrl(res.publicUrl); onToast(`Uploaded ${file.name}.`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Upload failed.'); } finally { setUploading(false); }
  }

  const tabs: Array<{ id: ContentTab; icon: string; label: string; count?: number }> = [
    { id: 'projects', icon: 'folder_open', label: 'Projects', count: metrics.totalProjects },
    { id: 'tech', icon: 'layers', label: 'Technical stack', count: metrics.totalTechStacks },
    { id: 'blogs', icon: 'article', label: 'Blog posts', count: metrics.totalBlogs },
    { id: 'profile', icon: 'tune', label: 'Site profile' },
    { id: 'messages', icon: 'inbox', label: 'Messages', count: metrics.unreadMessages },
  ];

  return (
    <div className="flex flex-col gap-gutter-lg">
      {error ? (
        <div role="alert" className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 flex items-center justify-between gap-gutter-sm font-body text-body-sm">
          <span>{error}</span><button type="button" onClick={() => setError(null)} className="underline font-body text-label-md cursor-pointer">Close</button>
        </div>
      ) : null}

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-gutter-md">
        {[
          { label: 'Projects', value: metrics.totalProjects, note: `${metrics.publishedProjects} published` },
          { label: 'Tech stack', value: metrics.totalTechStacks, note: `${metrics.publishedTechStacks} published` },
          { label: 'Blog posts', value: metrics.totalBlogs, note: `${metrics.publishedBlogs} published` },
          { label: 'Reads', value: metrics.totalReads, note: 'Total reads' },
          { label: 'Messages', value: metrics.unreadMessages, note: `${metrics.totalMessages} total` },
        ].map((c) => (
          <article key={c.label} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
            <p className="font-body text-label-md text-light-on-surface-variant">{c.label}</p>
            <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">{c.value}</p>
            <p className="font-mono text-mono-sm text-light-on-surface-variant">{c.note}</p>
          </article>
        ))}
      </section>

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md">
        <div className="border-b border-light-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <nav className="flex flex-wrap gap-gutter-xs">
            {tabs.map((tab) => (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`inline-flex items-center gap-gutter-xs px-3 py-2 rounded font-body text-label-lg cursor-pointer ${activeTab===tab.id ? 'bg-light-surface-container-low text-light-primary' : 'text-light-on-surface-variant hover:bg-light-surface-container-low'}`}>
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">{tab.icon}</span><span>{tab.label}</span>
                {tab.count !== undefined ? <span className="font-mono text-mono-sm tabular-nums">{tab.count}</span> : null}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-gutter-sm">
            {activeTab !== 'profile' ? (
              <label className="relative flex items-center">
                <span className="material-symbols-outlined text-body-lg text-light-outline absolute left-3 pointer-events-none" aria-hidden="true">search</span>
                <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Filter entries..." className="w-44 sm:w-56 rounded border border-light-outline-variant bg-light-surface-container-low pl-10 pr-gutter-md py-2 font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none" />
              </label>
            ) : null}
            {activeTab === 'projects' ? <button type="button" onClick={openNewProjectModal} className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer">New project</button> : null}
            {activeTab === 'tech' ? <button type="button" onClick={openNewTechModal} className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer">New category</button> : null}
            {activeTab === 'blogs' ? <button type="button" onClick={openNewBlogModal} className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer">New post</button> : null}
            {activeTab === 'messages' ? <button type="button" onClick={handleMarkAllRead} disabled={metrics.unreadMessages===0||busyAction} className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary disabled:opacity-50 font-body text-label-lg cursor-pointer">Mark all read</button> : null}
          </div>
        </div>

        <div className="p-gutter-lg">
          {loading ? <p className="font-body text-body-md text-light-on-surface-variant">Loading content...</p> : null}

          {!loading && activeTab === 'projects' ? (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between"><h3 className="font-headline text-title-lg text-light-on-surface">Projects</h3><span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">Showing {filteredProjects.length} of {metrics.totalProjects}</span></div>
              {filteredProjects.length === 0 ? <p className="font-body text-body-md text-light-on-surface-variant">{normalizedQuery ? `No projects match "${searchQuery}".` : 'No projects yet.'}</p> : (
                <div className="overflow-x-auto"><table className="w-full text-left border-collapse"><thead className="bg-light-surface-container-low border-b border-light-outline-variant"><tr>{['Project','Stack','Status','Updated','Actions'].map((h,i)=><th key={h} className={`px-gutter-md py-3 font-body text-label-md text-light-on-surface-variant ${i===4?'text-right':''}`}>{h}</th>)}</tr></thead><tbody className="divide-y divide-light-outline-variant">
                  {filteredProjects.map((project) => (
                    <tr key={project.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-3.5 font-body text-body-md text-light-on-surface"><div className="flex items-center gap-gutter-sm"><span>{project.title}</span>{project.featured ? <span className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-primary">Featured</span> : null}</div></td>
                      <td className="px-gutter-md py-3.5 font-mono text-mono-sm text-light-on-surface-variant">{project.stack}</td>
                      <td className="px-gutter-md py-3.5"><span className={`inline-flex px-2.5 py-0.5 rounded-full font-body text-label-md ${project.status==='Published'?'bg-success-container text-on-success-container':'bg-warning-container text-on-warning-container'}`}>{project.status}</span></td>
                      <td className="px-gutter-md py-3.5 font-body text-body-sm text-light-on-surface-variant tabular-nums">{project.updatedAt}</td>
                      <td className="px-gutter-md py-3.5 text-right"><div className="inline-flex items-center gap-gutter-xs">
                        <button type="button" onClick={() => handleToggleProjectFeatured(project)} className={`inline-flex items-center justify-center w-9 h-9 rounded hover:bg-light-surface-container-low cursor-pointer ${project.featured?'text-light-primary':'text-light-on-surface-variant'}`} aria-label={project.featured?`Unfeature ${project.title}`:`Feature ${project.title}`}><span className="material-symbols-outlined text-body-lg" aria-hidden="true">{project.featured?'star':'star_outline'}</span></button>
                        <button type="button" onClick={() => openEditProjectModal(project)} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer" aria-label={`Edit ${project.title}`}><span className="material-symbols-outlined text-body-lg" aria-hidden="true">edit</span></button>
                        <button type="button" onClick={() => setDeleteTarget({type:'project',id:project.id,label:project.title})} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error cursor-pointer" aria-label={`Delete ${project.title}`}><span className="material-symbols-outlined text-body-lg" aria-hidden="true">delete</span></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody></table></div>
              )}
            </div>
          ) : null}

          {!loading && activeTab === 'tech' ? (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between"><h3 className="font-headline text-title-lg text-light-on-surface">Technical stack</h3><span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{filteredTechStacks.length} of {metrics.totalTechStacks}</span></div>
              {filteredTechStacks.length === 0 ? <p className="font-body text-body-md text-light-on-surface-variant">{normalizedQuery ? `No categories match "${searchQuery}".` : 'No technical stack categories yet.'}</p> : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {filteredTechStacks.map((category) => (
                    <article key={category.id} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                      <div className="flex flex-col gap-gutter-sm">
                        <div className="flex items-start justify-between gap-gutter-sm">
                          <div className="flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">{category.icon}</span><div><h4 className="font-headline text-title-md text-light-on-surface">{category.title}</h4><p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">Order #{category.order} · Updated {category.updatedAt}</p></div></div>
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-body text-label-md ${category.status==='Published'?'bg-success-container text-on-success-container':'bg-warning-container text-on-warning-container'}`}>{category.status}</span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant">{category.description}</p>
                        <div className="flex flex-wrap gap-gutter-xs pt-1">{category.skills.map((skill) => <span key={skill} className="px-2.5 py-1 rounded-full bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface">{skill}</span>)}</div>
                      </div>
                      <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-xs">
                        <button type="button" onClick={() => openEditTechModal(category)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md cursor-pointer"><span className="material-symbols-outlined text-body-md" aria-hidden="true">edit</span><span>Edit</span></button>
                        <button type="button" onClick={() => setDeleteTarget({type:'tech',id:category.id,label:category.title})} className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error font-body text-label-md cursor-pointer"><span className="material-symbols-outlined text-body-md" aria-hidden="true">delete</span><span>Delete</span></button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {!loading && activeTab === 'blogs' ? (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between"><h3 className="font-headline text-title-lg text-light-on-surface">Blog posts</h3><span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{filteredBlogs.length} articles</span></div>
              {filteredBlogs.length === 0 ? <p className="font-body text-body-md text-light-on-surface-variant">{normalizedQuery ? `No blog posts match "${searchQuery}".` : 'No articles yet.'}</p> : (
                <div className="border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
                  {filteredBlogs.map((post) => (
                    <div key={post.id} className="p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md hover:bg-light-surface-container-low">
                      <div className="flex flex-col gap-gutter-xs min-w-0 flex-1"><h4 className="font-headline text-title-md text-light-on-surface">{post.title}</h4><p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{post.publishedAt} · {post.readTime} · {post.reads} reads</p></div>
                      <div className="flex items-center gap-gutter-sm shrink-0">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-body text-label-md ${post.status==='Published'?'bg-success-container text-on-success-container':'bg-warning-container text-on-warning-container'}`}>{post.status}</span>
                        <button type="button" onClick={() => openEditBlogModal(post)} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer" aria-label={`Edit ${post.title}`}><span className="material-symbols-outlined text-body-lg" aria-hidden="true">edit</span></button>
                        <button type="button" onClick={() => setDeleteTarget({type:'blog',id:post.id,label:post.title})} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error cursor-pointer" aria-label={`Delete ${post.title}`}><span className="material-symbols-outlined text-body-lg" aria-hidden="true">delete</span></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {!loading && activeTab === 'profile' ? (
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between"><h3 className="font-headline text-title-lg text-light-on-surface">Site profile &amp; copy</h3>{overview?.profile?.updatedAt ? <span className="font-mono text-mono-sm text-light-on-surface-variant">Updated {overview.profile.updatedAt}</span> : null}</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Monogram</span><input type="text" required maxLength={4} value={profileForm.brandInitial} onChange={(e)=>setProfileForm((f)=>({...f,brandInitial:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Brand name</span><input type="text" required value={profileForm.brandName} onChange={(e)=>setProfileForm((f)=>({...f,brandName:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Availability badge</span><input type="text" required value={profileForm.availabilityText} onChange={(e)=>setProfileForm((f)=>({...f,availabilityText:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md" /></label>
              </div>
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Hero headline</span><input type="text" required value={profileForm.heroHeadline} onChange={(e)=>setProfileForm((f)=>({...f,heroHeadline:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md" /></label>
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Hero bio</span><textarea rows={3} required value={profileForm.heroBio} onChange={(e)=>setProfileForm((f)=>({...f,heroBio:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md" /></label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Portrait title</span><input type="text" required value={profileForm.portraitTitle} onChange={(e)=>setProfileForm((f)=>({...f,portraitTitle:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Portrait tagline</span><input type="text" required value={profileForm.portraitSubtitle} onChange={(e)=>setProfileForm((f)=>({...f,portraitSubtitle:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Experience badge</span><input type="text" required value={profileForm.experienceLabel} onChange={(e)=>setProfileForm((f)=>({...f,experienceLabel:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Portrait image URL</span><input type="text" value={profileForm.portraitUrl} onChange={(e)=>setProfileForm((f)=>({...f,portraitUrl:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <label className="self-start px-2.5 py-1 rounded border border-light-primary/40 bg-light-surface-container-low font-body text-body-sm text-light-primary cursor-pointer"><span>{uploadingPortrait ? 'Uploading...' : 'Upload portrait'}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingPortrait} onChange={(e)=>{const file=e.target.files?.[0]; if(file) void uploadFile(file,(url)=>setProfileForm((f)=>({...f,portraitUrl:url})), setUploadingPortrait); e.currentTarget.value='';}} className="sr-only" /></label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Projects heading</span><input type="text" required value={profileForm.projectsHeading} onChange={(e)=>setProfileForm((f)=>({...f,projectsHeading:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Technical stack heading</span><input type="text" required value={profileForm.skillsHeading} onChange={(e)=>setProfileForm((f)=>({...f,skillsHeading:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Blog heading</span><input type="text" required value={profileForm.blogHeading} onChange={(e)=>setProfileForm((f)=>({...f,blogHeading:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Contact heading</span><input type="text" required value={profileForm.contactHeading} onChange={(e)=>setProfileForm((f)=>({...f,contactHeading:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Contact email</span><input type="email" required value={profileForm.contactEmail} onChange={(e)=>setProfileForm((f)=>({...f,contactEmail:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">GitHub handle</span><input type="text" required value={profileForm.githubHandle} onChange={(e)=>setProfileForm((f)=>({...f,githubHandle:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">GitHub URL</span><input type="url" required value={profileForm.githubUrl} onChange={(e)=>setProfileForm((f)=>({...f,githubUrl:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
              </div>
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Footer text</span><input type="text" required value={profileForm.footerText} onChange={(e)=>setProfileForm((f)=>({...f,footerText:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
              <div className="flex justify-end"><button type="submit" disabled={busyAction} className="px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-lg cursor-pointer">{busyAction?'Saving...':'Save site profile'}</button></div>
            </form>
          ) : null}

          {!loading && activeTab === 'messages' ? (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between"><h3 className="font-headline text-title-lg text-light-on-surface">Contact inbox</h3><span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{metrics.unreadMessages} unread</span></div>
              {filteredMessages.length === 0 ? <p className="font-body text-body-md text-light-on-surface-variant">{normalizedQuery ? `No messages match "${searchQuery}".` : 'Your inbox is empty.'}</p> : (
                <div className="border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
                  {filteredMessages.map((msg) => (
                    <div key={msg.id} className={`p-gutter-lg flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-md ${msg.read?'bg-light-surface-container-lowest':'bg-light-surface-container-low/50'}`}>
                      <div className="flex flex-col gap-gutter-xs flex-1">
                        <div className="flex flex-wrap items-center gap-gutter-sm"><span className="font-headline text-title-md text-light-on-surface">{msg.name}</span><span className="font-mono text-mono-sm text-light-on-surface-variant">{msg.email}</span>{!msg.read ? <span className="font-mono text-mono-sm text-light-primary font-semibold">Unread</span> : null}</div>
                        <p className="font-body text-body-md text-light-on-surface-variant">{msg.message}</p>
                      </div>
                      <div className="flex items-center gap-gutter-sm shrink-0">
                        <span className={`font-mono text-mono-sm tabular-nums ${msg.read?'text-light-on-surface-variant':'text-light-primary'}`}>{msg.createdAt}</span>
                        <button type="button" onClick={() => handleToggleMessageRead(msg)} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer" aria-label={msg.read?'Mark as unread':'Mark as read'}><span className="material-symbols-outlined text-body-lg" aria-hidden="true">{msg.read?'mark_email_unread':'mark_email_read'}</span></button>
                        <button type="button" onClick={() => setDeleteTarget({type:'message',id:msg.id,label:`message from ${msg.name}`})} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error cursor-pointer" aria-label={`Delete message from ${msg.name}`}><span className="material-symbols-outlined text-body-lg" aria-hidden="true">delete</span></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {projectModalOpen ? (
        <div role="dialog" aria-modal="true" aria-labelledby="project-editor-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md" onClick={() => setProjectModalOpen(false)}>
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg" onClick={(e)=>e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md"><h2 id="project-editor-title" className="font-headline text-headline-md text-light-on-surface">{editingProject?'Edit project':'New project'}</h2><button type="button" onClick={()=>setProjectModalOpen(false)} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"><span className="material-symbols-outlined text-body-lg">close</span></button></div>
            <form onSubmit={handleSaveProject} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Project title</span><input type="text" required value={projectForm.title} onChange={(e)=>setProjectForm((f)=>({...f,title:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
              <div className="flex flex-col gap-gutter-xs">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Tech stack</span><input type="text" required value={projectForm.stack} onChange={(e)=>setProjectForm((f)=>({...f,stack:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                {availableTechSkills.length>0 ? <div className="flex flex-wrap items-center gap-1.5 pt-1"><span className="font-body text-body-sm text-light-on-surface-variant">Tags:</span>{availableTechSkills.map((skill)=>{const active=projectForm.stack.toLowerCase().split(/[·,]+/).map((s)=>s.trim()).includes(skill.toLowerCase()); return <button key={skill} type="button" onClick={()=>setProjectForm((f)=>({...f,stack:toggleStackToken(f.stack,skill)}))} className={`px-2 py-0.5 rounded-full font-mono text-mono-sm border cursor-pointer ${active?'bg-light-primary text-light-on-primary border-light-primary':'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'}`}>{skill}</button>;})}</div> : null}
              </div>
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Description</span><textarea rows={3} required value={projectForm.description} onChange={(e)=>setProjectForm((f)=>({...f,description:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
              <div className="flex flex-col gap-gutter-xs">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Preview image URL</span><input type="text" value={projectForm.imageUrl} onChange={(e)=>setProjectForm((f)=>({...f,imageUrl:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <div className="flex flex-wrap items-center gap-gutter-xs"><span className="font-body text-body-sm text-light-on-surface-variant">Presets:</span>{IMAGE_PRESETS.map((p)=><button key={p.label} type="button" onClick={()=>setProjectForm((f)=>({...f,imageUrl:p.url}))} className="px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm cursor-pointer">{p.label}</button>)}<label className="px-2 py-0.5 rounded border border-light-primary/40 bg-light-surface-container-low font-body text-body-sm text-light-primary cursor-pointer"><span>{uploadingImage?'Uploading...':'Upload'}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingImage} onChange={(e)=>{const file=e.target.files?.[0]; if(file) void uploadFile(file,(url)=>setProjectForm((f)=>({...f,imageUrl:url})), setUploadingImage); e.currentTarget.value='';}} className="sr-only" /></label></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Live demo URL</span><input type="text" value={projectForm.liveUrl} onChange={(e)=>setProjectForm((f)=>({...f,liveUrl:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">GitHub URL</span><input type="text" value={projectForm.githubUrl} onChange={(e)=>setProjectForm((f)=>({...f,githubUrl:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md items-center"><label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Status</span><select value={projectForm.status} onChange={(e)=>setProjectForm((f)=>({...f,status:e.target.value as PublishStatus}))} className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2"><option value="Published">Published</option><option value="Draft">Draft</option></select></label><label className="inline-flex items-center gap-gutter-sm pt-gutter-md cursor-pointer"><input type="checkbox" checked={projectForm.featured} onChange={(e)=>setProjectForm((f)=>({...f,featured:e.target.checked}))} className="rounded border-light-outline-variant text-light-primary" /><span className="font-body text-body-md text-light-on-surface">Featured on portfolio</span></label></div>
              <div className="pt-gutter-md border-t border-light-outline-variant flex justify-end gap-gutter-sm"><button type="button" onClick={()=>setProjectModalOpen(false)} className="px-gutter-lg py-2 rounded border border-light-outline-variant font-body text-label-lg cursor-pointer">Cancel</button><button type="submit" disabled={busyAction} className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-lg cursor-pointer">{busyAction?'Saving...':editingProject?'Save changes':'Create project'}</button></div>
            </form>
          </div>
        </div>
      ) : null}

      {blogModalOpen ? (
        <div role="dialog" aria-modal="true" aria-labelledby="blog-editor-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md" onClick={() => setBlogModalOpen(false)}>
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg" onClick={(e)=>e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md"><h2 id="blog-editor-title" className="font-headline text-headline-md text-light-on-surface">{editingBlog?'Edit blog post':'New blog post'}</h2><button type="button" onClick={()=>setBlogModalOpen(false)} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"><span className="material-symbols-outlined text-body-lg">close</span></button></div>
            <form onSubmit={handleSaveBlog} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Article title</span><input type="text" required value={blogForm.title} onChange={(e)=>setBlogForm((f)=>({...f,title:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Summary</span><textarea rows={2} required value={blogForm.summary} onChange={(e)=>setBlogForm((f)=>({...f,summary:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Article content</span><textarea rows={6} required value={blogForm.content} onChange={(e)=>setBlogForm((f)=>({...f,content:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Read time</span><input type="text" value={blogForm.readTime} onChange={(e)=>setBlogForm((f)=>({...f,readTime:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Status</span><select value={blogForm.status} onChange={(e)=>setBlogForm((f)=>({...f,status:e.target.value as PublishStatus}))} className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2"><option value="Published">Published</option><option value="Draft">Draft</option></select></label>
              </div>
              <label className="inline-flex items-center gap-gutter-sm cursor-pointer"><input type="checkbox" checked={blogForm.featured} onChange={(e)=>setBlogForm((f)=>({...f,featured:e.target.checked}))} className="rounded border-light-outline-variant text-light-primary" /><span className="font-body text-body-md text-light-on-surface">Featured in Recent writing</span></label>
              <div className="pt-gutter-md border-t border-light-outline-variant flex justify-end gap-gutter-sm"><button type="button" onClick={()=>setBlogModalOpen(false)} className="px-gutter-lg py-2 rounded border border-light-outline-variant font-body text-label-lg cursor-pointer">Cancel</button><button type="submit" disabled={busyAction} className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-lg cursor-pointer">{busyAction?'Saving...':editingBlog?'Save changes':'Publish post'}</button></div>
            </form>
          </div>
        </div>
      ) : null}

      {techModalOpen ? (
        <div role="dialog" aria-modal="true" aria-labelledby="tech-editor-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md" onClick={() => setTechModalOpen(false)}>
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg" onClick={(e)=>e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md"><h2 id="tech-editor-title" className="font-headline text-headline-md text-light-on-surface">{editingTech?'Edit technical stack category':'New technical stack category'}</h2><button type="button" onClick={()=>setTechModalOpen(false)} className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"><span className="material-symbols-outlined text-body-lg">close</span></button></div>
            <form onSubmit={handleSaveTechStack} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Category title</span><input type="text" required value={techForm.title} onChange={(e)=>setTechForm((f)=>({...f,title:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Icon</span><select value={techForm.icon} onChange={(e)=>setTechForm((f)=>({...f,icon:e.target.value as TechIconName}))} className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2">{TECH_ICON_OPTIONS.map((opt)=><option key={opt.value} value={opt.value}>{opt.label} ({opt.value})</option>)}</select></label>
              </div>
              <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Description</span><textarea rows={2} required value={techForm.description} onChange={(e)=>setTechForm((f)=>({...f,description:e.target.value}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2" /></label>
              <div className="flex flex-col gap-gutter-xs"><label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Skills (comma-separated)</span><input type="text" required value={techSkillsInput} onChange={(e)=>setTechSkillsInput(e.target.value)} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>{parseSkillTags(techSkillsInput).length>0 ? <div className="flex flex-wrap gap-1.5 pt-1">{parseSkillTags(techSkillsInput).map((tag)=><span key={tag} className="px-2.5 py-0.5 rounded-full bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface">{tag}</span>)}</div> : null}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Display order</span><input type="number" min={1} max={99} value={techForm.order} onChange={(e)=>setTechForm((f)=>({...f,order:Math.max(1,Number(e.target.value)||1)}))} className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm" /></label>
                <label className="flex flex-col gap-gutter-xs"><span className="font-body text-label-md text-light-on-surface">Status</span><select value={techForm.status} onChange={(e)=>setTechForm((f)=>({...f,status:e.target.value as PublishStatus}))} className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2"><option value="Published">Published</option><option value="Draft">Draft</option></select></label>
              </div>
              <div className="pt-gutter-md border-t border-light-outline-variant flex justify-end gap-gutter-sm"><button type="button" onClick={()=>setTechModalOpen(false)} className="px-gutter-lg py-2 rounded border border-light-outline-variant font-body text-label-lg cursor-pointer">Cancel</button><button type="submit" disabled={busyAction} className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-lg cursor-pointer">{busyAction?'Saving...':editingTech?'Save changes':'Create category'}</button></div>
            </form>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div role="dialog" aria-modal="true" aria-labelledby="delete-confirm-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md" onClick={() => setDeleteTarget(null)}>
          <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md" onClick={(e)=>e.stopPropagation()}>
            <h2 id="delete-confirm-title" className="font-headline text-title-lg text-light-on-surface">Confirm deletion</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">Are you sure you want to permanently delete <span className="font-semibold text-light-on-surface">{deleteTarget.label}</span>? This action cannot be undone.</p>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-gutter-lg py-2 rounded border border-light-outline-variant font-body text-label-lg cursor-pointer">Cancel</button>
              <button type="button" disabled={busyAction} onClick={handleConfirmDelete} className="px-gutter-lg py-2 rounded bg-light-error text-light-on-error hover:opacity-90 disabled:opacity-60 font-body text-label-lg cursor-pointer">{busyAction?'Deleting...':'Delete'}</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
