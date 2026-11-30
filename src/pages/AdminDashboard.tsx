import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  clearStoredSession,
  createBlog,
  createProject,
  createTechStack,
  deleteBlog,
  deleteMessage,
  deleteProject,
  deleteTechStack,
  fetchAdminOverview,
  fetchSupabaseSchema,
  markAllMessagesRead,
  syncSchemaToStorage,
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
} from '../lib/portfolioUtils';
import type {
  AdminOverviewResponse,
  BlogPost,
  ContactMessage,
  Project,
  PublishStatus,
  TechIconName,
  TechStackCategory,
} from '../types';

type DashboardTab = 'projects' | 'tech' | 'blogs' | 'profile' | 'messages';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

const IMAGE_PRESETS = [
  {
    label: 'TaskFlow Workspace',
    url: '/src/assets/images/project_taskflow_1796043858850.jpg',
  },
  {
    label: 'ShopPulse Analytics',
    url: '/src/assets/images/project_shoppulse_1796043859087.jpg',
  },
  {
    label: 'DevNotes CMS',
    url: '/src/assets/images/project_devnotes_1796043859153.jpg',
  },
];

const TECH_ICON_OPTIONS: Array<{ value: TechIconName; label: string }> = [
  { value: 'web', label: 'Frontend / UI' },
  { value: 'dns', label: 'Backend / API' },
  { value: 'shield', label: 'Auth / Security' },
  { value: 'storage', label: 'Database / Storage' },
  { value: 'terminal', label: 'CLI / DevOps' },
  { value: 'cloud', label: 'Cloud / Hosting' },
  { value: 'code', label: 'Code / Languages' },
  { value: 'layers', label: 'Architecture' },
];

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('projects');
  const [searchQuery, setSearchQuery] = useState('');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [syncingStorage, setSyncingStorage] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingPortrait, setUploadingPortrait] = useState(false);
  const [schemaDismissed, setSchemaDismissed] = useState(false);

  // Site Profile Editor state
  const [profileForm, setProfileForm] = useState<SiteProfileInput>(() => {
    const { updatedAt: _u, ...rest } = DEFAULT_SITE_PROFILE;
    return rest;
  });

  // Project Editor Modal state
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projectForm, setProjectForm] = useState<ProjectInput>({
    title: '',
    stack: '',
    description: '',
    imageUrl: '',
    liveUrl: '',
    githubUrl: '',
    status: 'Published',
    featured: true,
  });

  // Technical Stack Editor Modal state
  const [techModalOpen, setTechModalOpen] = useState(false);
  const [editingTech, setEditingTech] = useState<TechStackCategory | null>(null);
  const [techSkillsInput, setTechSkillsInput] = useState('');
  const [techForm, setTechForm] = useState<TechStackInput>({
    title: '',
    icon: 'web',
    description: '',
    skills: [],
    status: 'Published',
    order: 1,
  });

  // Blog Editor Modal state
  const [blogModalOpen, setBlogModalOpen] = useState(false);
  const [editingBlog, setEditingBlog] = useState<BlogPost | null>(null);
  const [blogForm, setBlogForm] = useState<BlogInput>({
    title: '',
    summary: '',
    content: '',
    readTime: '5 min read',
    status: 'Published',
    featured: true,
  });

  // Delete Confirmation Modal state
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'project' | 'tech' | 'blog' | 'message';
    id: string;
    label: string;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3200);
  }, []);

  const syncProfileFormFromOverview = useCallback((data: AdminOverviewResponse) => {
    if (data.profile) {
      const { updatedAt: _u, ...rest } = data.profile;
      setProfileForm(rest);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminOverview();
      setOverview(data);
      syncProfileFormFromOverview(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load dashboard data.';
      setError(message);
      if (message.toLowerCase().includes('session') || message.toLowerCase().includes('auth')) {
        clearStoredSession();
        onNavigate('/admin/login');
      }
    } finally {
      setLoading(false);
    }
  }, [onNavigate, syncProfileFormFromOverview]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProjectModalOpen(false);
        setTechModalOpen(false);
        setBlogModalOpen(false);
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredProjects = useMemo(
    () => filterProjects(overview?.projects ?? [], searchQuery),
    [overview?.projects, searchQuery],
  );

  const filteredTechStacks = useMemo(
    () => filterTechStacks(overview?.techStacks ?? [], searchQuery),
    [overview?.techStacks, searchQuery],
  );

  const availableTechSkills = useMemo(() => {
    const all = (overview?.techStacks ?? []).flatMap((cat) => cat.skills);
    return parseSkillTags(all);
  }, [overview?.techStacks]);

  const filteredBlogs = useMemo(
    () => filterBlogs(overview?.blogs ?? [], searchQuery),
    [overview?.blogs, searchQuery],
  );

  const filteredMessages = useMemo(
    () => filterMessages(overview?.messages ?? [], searchQuery),
    [overview?.messages, searchQuery],
  );

  function openNewProjectModal() {
    setEditingProject(null);
    setProjectForm({
      title: '',
      stack: 'MongoDB · Express · React · Node.js',
      description: '',
      imageUrl: IMAGE_PRESETS[0].url,
      liveUrl: 'https://demo.ehtshamul.dev',
      githubUrl: 'https://github.com/ehtshamul',
      status: 'Published',
      featured: true,
    });
    setProjectModalOpen(true);
  }

  function openEditProjectModal(project: Project) {
    setEditingProject(project);
    setProjectForm({
      title: project.title,
      stack: project.stack,
      description: project.description,
      imageUrl: project.imageUrl,
      liveUrl: project.liveUrl,
      githubUrl: project.githubUrl,
      status: project.status,
      featured: project.featured,
    });
    setProjectModalOpen(true);
  }

  function openNewBlogModal() {
    setEditingBlog(null);
    setBlogForm({
      title: '',
      summary: '',
      content: '',
      readTime: '5 min read',
      status: 'Published',
      featured: true,
    });
    setBlogModalOpen(true);
  }

  function openEditBlogModal(blog: BlogPost) {
    setEditingBlog(blog);
    setBlogForm({
      title: blog.title,
      summary: blog.summary,
      content: blog.content,
      readTime: blog.readTime,
      status: blog.status,
      featured: blog.featured,
    });
    setBlogModalOpen(true);
  }

  function openNewTechModal() {
    setEditingTech(null);
    const nextOrder = (overview?.techStacks.length ?? 0) + 1;
    setTechSkillsInput('');
    setTechForm({
      title: '',
      icon: 'code',
      description: '',
      skills: [],
      status: 'Published',
      order: nextOrder,
    });
    setTechModalOpen(true);
  }

  function openEditTechModal(item: TechStackCategory) {
    setEditingTech(item);
    setTechSkillsInput(item.skills.join(', '));
    setTechForm({
      title: item.title,
      icon: item.icon,
      description: item.description,
      skills: item.skills,
      status: item.status,
      order: item.order,
    });
    setTechModalOpen(true);
  }

  async function handleSaveProject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      const updated = editingProject
        ? await updateProject(editingProject.id, projectForm)
        : await createProject(projectForm);
      setOverview(updated);
      setProjectModalOpen(false);
      showToast(editingProject ? 'Project updated.' : 'New project created.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleProjectFeatured(project: Project) {
    if (busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      const updated = await updateProject(project.id, { featured: !project.featured });
      setOverview(updated);
      showToast(
        !project.featured
          ? `"${project.title}" marked as featured on public portfolio.`
          : `"${project.title}" removed from featured showcase.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update featured status.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveTechStack(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busyAction) return;
    const skills = parseSkillTags(techSkillsInput);
    if (skills.length === 0) {
      setError('Please enter at least one skill tag (comma-separated).');
      return;
    }
    setBusyAction(true);
    setError(null);
    try {
      const payload: TechStackInput = { ...techForm, skills };
      const updated = editingTech
        ? await updateTechStack(editingTech.id, payload)
        : await createTechStack(payload);
      setOverview(updated);
      setTechModalOpen(false);
      showToast(
        editingTech ? 'Technical stack category updated.' : 'New technical stack category added.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save technical stack category.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      const updated = await updateSiteProfile(profileForm);
      setOverview(updated);
      syncProfileFormFromOverview(updated);
      showToast('Public portfolio profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update portfolio profile.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveBlog(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      const updated = editingBlog
        ? await updateBlog(editingBlog.id, blogForm)
        : await createBlog(blogForm);
      setOverview(updated);
      setBlogModalOpen(false);
      showToast(editingBlog ? 'Blog post updated.' : 'New blog post published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save blog post.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      let updated: AdminOverviewResponse;
      if (deleteTarget.type === 'project') {
        updated = await deleteProject(deleteTarget.id);
      } else if (deleteTarget.type === 'tech') {
        updated = await deleteTechStack(deleteTarget.id);
      } else if (deleteTarget.type === 'blog') {
        updated = await deleteBlog(deleteTarget.id);
      } else {
        updated = await deleteMessage(deleteTarget.id);
      }
      setOverview(updated);
      showToast(`Deleted "${deleteTarget.label}".`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete entry.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleMessageRead(msg: ContactMessage) {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const updated = await toggleMessageRead(msg.id, !msg.read);
      setOverview(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update message.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleMarkAllRead() {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const updated = await markAllMessagesRead();
      setOverview(updated);
      showToast('All messages marked as read.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark messages read.');
    } finally {
      setBusyAction(false);
    }
  }

  function handleSignOut() {
    clearStoredSession();
    onNavigate('/admin/login');
  }

  async function handleCopySchema() {
    try {
      const sql = await fetchSupabaseSchema();
      await navigator.clipboard.writeText(sql);
      showToast('Copied supabase/schema.sql to clipboard. Paste it into your Supabase SQL Editor.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load SQL schema.');
    }
  }

  async function handleSyncToStorage() {
    if (syncingStorage) return;
    setSyncingStorage(true);
    setError(null);
    try {
      const result = await syncSchemaToStorage();
      setOverview(result.overview);
      showToast(
        `Synced ${result.uploadedAssets.length} image(s) and ${result.uploadedDataFiles.length} JSON schema file(s) to Supabase Storage.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to transform and sync data to Supabase Storage.',
      );
    } finally {
      setSyncingStorage(false);
    }
  }

  async function handleUploadProjectImage(file: File) {
    if (uploadingImage) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be smaller than 4 MB.');
      return;
    }
    setUploadingImage(true);
    setError(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected image file.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadImageToStorage({
        filename: file.name,
        mimeType: file.type,
        dataBase64,
      });
      setProjectForm((f) => ({ ...f, imageUrl: res.publicUrl }));
      showToast(`Uploaded ${file.name} to Supabase Storage.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleUploadPortraitImage(file: File) {
    if (uploadingPortrait) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be smaller than 4 MB.');
      return;
    }
    setUploadingPortrait(true);
    setError(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected image file.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadImageToStorage({
        filename: file.name,
        mimeType: file.type,
        dataBase64,
      });
      setProfileForm((f) => ({ ...f, portraitUrl: res.publicUrl }));
      showToast(`Uploaded ${file.name} to Supabase Storage. Save profile to publish.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Portrait upload failed.');
    } finally {
      setUploadingPortrait(false);
    }
  }

  const metrics = overview?.metrics ?? {
    totalProjects: 0,
    publishedProjects: 0,
    draftProjects: 0,
    totalTechStacks: 0,
    publishedTechStacks: 0,
    totalBlogs: 0,
    publishedBlogs: 0,
    totalReads: 0,
    unreadMessages: 0,
    totalMessages: 0,
  };

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col lg:flex-row">
      {/* Persistent Left Sidebar */}
      <aside className="w-full lg:w-60 lg:min-h-screen bg-light-surface-container-lowest border-b lg:border-b-0 lg:border-r border-light-outline-variant flex flex-col justify-between shrink-0">
        <div className="p-gutter-lg flex flex-col gap-gutter-xl">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-mono text-label-md">
                E
              </span>
              <div>
                <p className="font-headline text-title-md text-light-on-surface">Portfolio CMS</p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant">
                  {overview?.databaseMode === 'supabase'
                    ? 'Supabase SQL'
                    : overview?.databaseMode === 'supabase-storage'
                      ? 'Supabase Storage'
                      : 'JWT Active'}
                </p>
              </div>
            </div>

            <div className="flex lg:hidden items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="px-2.5 py-1.5 rounded border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-pointer"
              >
                Site
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-2.5 py-1.5 rounded text-light-error hover:bg-light-error-container font-body text-label-md cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>

          <nav aria-label="Dashboard sections" className="flex lg:flex-col gap-gutter-xs overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('projects')}
              className={`shrink-0 flex items-center justify-between gap-gutter-sm px-3 py-2.5 rounded font-body text-label-lg text-left transition-colors duration-state-change ease-out cursor-pointer ${
                activeTab === 'projects'
                  ? 'bg-light-surface-container-low text-light-primary'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span className="flex items-center gap-gutter-sm whitespace-nowrap">
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  folder_open
                </span>
                <span>Projects</span>
              </span>
              <span className="font-mono text-mono-sm tabular-nums">{metrics.totalProjects}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('tech')}
              className={`shrink-0 flex items-center justify-between gap-gutter-sm px-3 py-2.5 rounded font-body text-label-lg text-left transition-colors duration-state-change ease-out cursor-pointer ${
                activeTab === 'tech'
                  ? 'bg-light-surface-container-low text-light-primary'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span className="flex items-center gap-gutter-sm whitespace-nowrap">
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  layers
                </span>
                <span>Technical stack</span>
              </span>
              <span className="font-mono text-mono-sm tabular-nums">{metrics.totalTechStacks}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('blogs')}
              className={`shrink-0 flex items-center justify-between gap-gutter-sm px-3 py-2.5 rounded font-body text-label-lg text-left transition-colors duration-state-change ease-out cursor-pointer ${
                activeTab === 'blogs'
                  ? 'bg-light-surface-container-low text-light-primary'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span className="flex items-center gap-gutter-sm whitespace-nowrap">
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  article
                </span>
                <span>Blog posts</span>
              </span>
              <span className="font-mono text-mono-sm tabular-nums">{metrics.totalBlogs}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`shrink-0 flex items-center justify-between gap-gutter-sm px-3 py-2.5 rounded font-body text-label-lg text-left transition-colors duration-state-change ease-out cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-light-surface-container-low text-light-primary'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span className="flex items-center gap-gutter-sm whitespace-nowrap">
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  tune
                </span>
                <span>Site profile</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={`shrink-0 flex items-center justify-between gap-gutter-sm px-3 py-2.5 rounded font-body text-label-lg text-left transition-colors duration-state-change ease-out cursor-pointer ${
                activeTab === 'messages'
                  ? 'bg-light-surface-container-low text-light-primary'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span className="flex items-center gap-gutter-sm whitespace-nowrap">
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  inbox
                </span>
                <span>Messages</span>
              </span>
              <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-light-primary text-light-on-primary tabular-nums font-body text-label-md">
                {metrics.unreadMessages}
              </span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:flex p-gutter-lg border-t border-light-outline-variant flex-col gap-gutter-xs">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-gutter-sm px-3 py-2 rounded text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-lg transition-colors duration-state-change ease-out text-left cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              open_in_new
            </span>
            <span>View live site</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center gap-gutter-sm px-3 py-2 rounded text-light-error hover:bg-light-error-container font-body text-label-lg transition-colors duration-state-change ease-out text-left cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              logout
            </span>
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Content management
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Manage published portfolio items, markdown articles, and incoming contact inquiries.
            </p>
          </div>

          <div className="flex items-center gap-gutter-md">
            <label className="relative flex items-center">
              <span
                className="material-symbols-outlined text-body-lg text-light-outline absolute left-3 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter entries..."
                className="w-44 sm:w-56 rounded border border-light-outline-variant bg-light-surface-container-low pl-10 pr-gutter-md py-2 font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              />
            </label>

            <button
              type="button"
              onClick={handleSyncToStorage}
              disabled={syncingStorage || loading}
              className="hidden sm:inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-lg text-light-primary" aria-hidden="true">
                cloud_upload
              </span>
              <span className="font-body text-label-md">
                {syncingStorage ? 'Syncing...' : 'Sync to Storage'}
              </span>
            </button>

            {activeTab === 'projects' ? (
              <button
                type="button"
                onClick={openNewProjectModal}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  add
                </span>
                <span className="font-body text-label-lg">New project</span>
              </button>
            ) : activeTab === 'tech' ? (
              <button
                type="button"
                onClick={openNewTechModal}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  add
                </span>
                <span className="font-body text-label-lg">New category</span>
              </button>
            ) : activeTab === 'blogs' ? (
              <button
                type="button"
                onClick={openNewBlogModal}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  add
                </span>
                <span className="font-body text-label-lg">New post</span>
              </button>
            ) : activeTab === 'profile' ? (
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  open_in_new
                </span>
                <span className="font-body text-label-lg">Preview portfolio</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={metrics.unreadMessages === 0 || busyAction}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  done_all
                </span>
                <span className="font-body text-label-lg">Mark all read</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-gutter-lg flex flex-col gap-gutter-xl max-w-6xl w-full mx-auto">
          {toast ? (
            <div
              role="status"
              className="rounded border border-success/30 bg-success-container text-on-success-container px-gutter-md py-2.5 flex items-center justify-between gap-gutter-sm font-body text-body-sm"
            >
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-on-success-container hover:underline font-body text-label-md cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 flex items-center justify-between gap-gutter-sm font-body text-body-sm"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="underline font-body text-label-md cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : null}

          {overview?.databaseMode === 'local-preview' && !schemaDismissed ? (
            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-headline text-title-md text-light-on-surface">
                  Supabase schema & Storage setup required
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Connected to{' '}
                  <span className="font-mono text-mono-sm">
                    {overview.supabaseUrl || 'Supabase'}
                  </span>
                  . Run <span className="font-mono text-mono-sm">supabase/schema.sql</span> in your
                  Supabase SQL Editor to create tables and Storage buckets (
                  <span className="font-mono text-mono-sm">portfolio-assets</span> &{' '}
                  <span className="font-mono text-mono-sm">portfolio-data</span>), then sync data.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                <button
                  type="button"
                  onClick={handleCopySchema}
                  className="px-gutter-md py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  Copy SQL Schema
                </button>
                <button
                  type="button"
                  onClick={handleSyncToStorage}
                  disabled={syncingStorage}
                  className="px-gutter-md py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-50 font-body text-label-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  {syncingStorage ? 'Syncing...' : 'Sync Schema & Images to Storage'}
                </button>
                <button
                  type="button"
                  onClick={loadOverview}
                  className="px-gutter-md py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md cursor-pointer whitespace-nowrap shrink-0"
                >
                  Re-check Supabase
                </button>
                <button
                  type="button"
                  onClick={() => setSchemaDismissed(true)}
                  aria-label="Dismiss Supabase setup notice"
                  className="px-2 py-2 text-light-on-surface-variant hover:text-light-on-surface font-body text-label-md cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : null}

          {/* KPI Summary Row */}
          <section
            aria-label="Portfolio overview metrics"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
          >
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Total projects
              </span>
              <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                {metrics.totalProjects}
              </p>
              <span className="font-mono text-mono-sm text-success tabular-nums">
                {metrics.publishedProjects} published · {metrics.draftProjects} draft
              </span>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Blog posts
              </span>
              <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                {metrics.totalBlogs}
              </p>
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                {metrics.totalReads.toLocaleString()} monthly reads
              </span>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Unread messages
              </span>
              <p className="font-headline text-headline-lg text-light-primary tabular-nums">
                {metrics.unreadMessages}
              </p>
              <span className="font-mono text-mono-sm text-light-secondary tabular-nums">
                {metrics.totalMessages} total inquiries
              </span>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                API security
              </span>
              <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                99.9%
              </p>
              <span className="font-mono text-mono-sm text-success">Helmet · Rate limit on</span>
            </article>
          </section>

          {loading ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="h-10 bg-light-surface-container-low rounded animate-pulse" />
              ))}
            </div>
          ) : null}

          {/* Tab Panel: Projects Table */}
          {!loading && activeTab === 'projects' ? (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <h2 className="font-headline text-title-lg text-light-on-surface">Projects</h2>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  Showing {filteredProjects.length} of {metrics.totalProjects}
                </span>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {normalizedQuery
                      ? `No projects match "${searchQuery}".`
                      : 'No projects created yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={openNewProjectModal}
                    className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer"
                  >
                    Create first project
                  </button>
                </div>
              ) : (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th
                          scope="col"
                          className="px-gutter-lg py-3 font-body text-label-md text-light-on-surface-variant"
                        >
                          Project
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-lg py-3 font-body text-label-md text-light-on-surface-variant"
                        >
                          Stack
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-lg py-3 font-body text-label-md text-light-on-surface-variant"
                        >
                          Status
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-lg py-3 font-body text-label-md text-light-on-surface-variant"
                        >
                          Updated
                        </th>
                        <th
                          scope="col"
                          className="px-gutter-lg py-3 font-body text-label-md text-light-on-surface-variant text-right"
                        >
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {filteredProjects.map((project) => (
                        <tr
                          key={project.id}
                          className="hover:bg-light-surface-container-low transition-colors duration-state-change ease-out"
                        >
                          <td className="px-gutter-lg py-3.5 font-body text-body-md text-light-on-surface">
                            <div className="flex items-center gap-gutter-sm">
                              <span>{project.title}</span>
                              {project.featured ? (
                                <span className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-primary">
                                  Featured
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-gutter-lg py-3.5 font-mono text-mono-sm text-light-on-surface-variant">
                            {project.stack}
                          </td>
                          <td className="px-gutter-lg py-3.5">
                            <span
                              role="status"
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-body text-label-md ${
                                project.status === 'Published'
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-warning-container text-on-warning-container'
                              }`}
                            >
                              {project.status}
                            </span>
                          </td>
                          <td className="px-gutter-lg py-3.5 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {project.updatedAt}
                          </td>
                          <td className="px-gutter-lg py-3.5 text-right">
                            <div className="inline-flex items-center gap-gutter-xs">
                              <button
                                type="button"
                                onClick={() => handleToggleProjectFeatured(project)}
                                aria-label={
                                  project.featured
                                    ? `Unfeature ${project.title}`
                                    : `Feature ${project.title}`
                                }
                                title={
                                  project.featured
                                    ? 'Remove from featured showcase'
                                    : 'Feature on public portfolio'
                                }
                                className={`inline-flex items-center justify-center w-9 h-9 rounded hover:bg-light-surface-container-low cursor-pointer ${
                                  project.featured
                                    ? 'text-light-primary'
                                    : 'text-light-on-surface-variant'
                                }`}
                              >
                                <span
                                  className="material-symbols-outlined text-body-lg"
                                  aria-hidden="true"
                                >
                                  {project.featured ? 'star' : 'star_outline'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditProjectModal(project)}
                                aria-label={`Edit ${project.title}`}
                                className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface cursor-pointer"
                              >
                                <span
                                  className="material-symbols-outlined text-body-lg"
                                  aria-hidden="true"
                                >
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'project',
                                    id: project.id,
                                    label: project.title,
                                  })
                                }
                                aria-label={`Delete ${project.title}`}
                                className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error cursor-pointer"
                              >
                                <span
                                  className="material-symbols-outlined text-body-lg"
                                  aria-hidden="true"
                                >
                                  delete
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}

          {/* Tab Panel: Technical Stack */}
          {!loading && activeTab === 'tech' ? (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Technical stack
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Manage the skill categories displayed on the public portfolio and quick-tag picker for projects.
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {filteredTechStacks.length} of {metrics.totalTechStacks}
                </span>
              </div>

              {filteredTechStacks.length === 0 ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {normalizedQuery
                      ? `No technical stack categories match "${searchQuery}".`
                      : 'No technical stack categories configured yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={openNewTechModal}
                    className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer"
                  >
                    Create first category
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {filteredTechStacks.map((category) => (
                    <article
                      key={category.id}
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                    >
                      <div className="flex flex-col gap-gutter-sm">
                        <div className="flex items-start justify-between gap-gutter-sm">
                          <div className="flex items-center gap-gutter-sm">
                            <span
                              className="material-symbols-outlined text-title-lg text-light-primary"
                              aria-hidden="true"
                            >
                              {category.icon}
                            </span>
                            <div>
                              <h3 className="font-headline text-title-md text-light-on-surface">
                                {category.title}
                              </h3>
                              <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                                Order #{category.order} · Updated {category.updatedAt}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-body text-label-md ${
                              category.status === 'Published'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {category.status}
                          </span>
                        </div>

                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {category.description}
                        </p>

                        <div className="flex flex-wrap gap-gutter-xs pt-1">
                          {category.skills.map((skill) => (
                            <span
                              key={skill}
                              className="px-2.5 py-1 rounded-full bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => openEditTechModal(category)}
                          aria-label={`Edit ${category.title}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-body text-label-md cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            edit
                          </span>
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              type: 'tech',
                              id: category.id,
                              label: category.title,
                            })
                          }
                          aria-label={`Delete ${category.title}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error font-body text-label-md cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            delete
                          </span>
                          <span>Delete</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {/* Tab Panel: Blog Posts */}
          {!loading && activeTab === 'blogs' ? (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <h2 className="font-headline text-title-lg text-light-on-surface">Blog posts</h2>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {filteredBlogs.length} articles
                </span>
              </div>

              {filteredBlogs.length === 0 ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {normalizedQuery
                      ? `No blog posts match "${searchQuery}".`
                      : 'No articles written yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={openNewBlogModal}
                    className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer"
                  >
                    Write first article
                  </button>
                </div>
              ) : (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
                  {filteredBlogs.map((post) => (
                    <div
                      key={post.id}
                      className="p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md hover:bg-light-surface-container-low transition-colors duration-state-change ease-out"
                    >
                      <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                        <h3 className="font-headline text-title-md text-light-on-surface">
                          {post.title}
                        </h3>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                          {post.publishedAt} · {post.readTime} · {post.reads} reads
                        </p>
                      </div>
                      <div className="flex items-center gap-gutter-sm shrink-0">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-body text-label-md ${
                            post.status === 'Published'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {post.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditBlogModal(post)}
                          aria-label={`Edit ${post.title}`}
                          className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface cursor-pointer"
                        >
                          <span
                            className="material-symbols-outlined text-body-lg"
                            aria-hidden="true"
                          >
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              type: 'blog',
                              id: post.id,
                              label: post.title,
                            })
                          }
                          aria-label={`Delete ${post.title}`}
                          className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error cursor-pointer"
                        >
                          <span
                            className="material-symbols-outlined text-body-lg"
                            aria-hidden="true"
                          >
                            delete
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {/* Tab Panel: Site Profile */}
          {!loading && activeTab === 'profile' ? (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Site profile &amp; copy
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Control hero messaging, portrait metadata, section headings, contact info, and footer text dynamically.
                  </p>
                </div>
                {overview?.profile?.updatedAt ? (
                  <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    Updated {overview.profile.updatedAt}
                  </span>
                ) : null}
              </div>

              <form
                onSubmit={handleSaveProfile}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-xl"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Monogram / Initial
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      value={profileForm.brandInitial}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, brandInitial: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Brand / Developer name
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.brandName}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, brandName: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Availability badge
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.availabilityText}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, availabilityText: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Hero headline
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.heroHeadline}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, heroHeadline: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Hero bio paragraph
                    </span>
                    <textarea
                      rows={3}
                      required
                      value={profileForm.heroBio}
                      onChange={(e) => setProfileForm((f) => ({ ...f, heroBio: e.target.value }))}
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                </div>

                <div className="border-t border-light-outline-variant pt-gutter-lg grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Portrait card title
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.portraitTitle}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, portraitTitle: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Portrait card tagline
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.portraitSubtitle}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, portraitSubtitle: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Experience badge
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.experienceLabel}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, experienceLabel: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Portrait image URL
                    </span>
                    <input
                      type="text"
                      value={profileForm.portraitUrl}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, portraitUrl: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <div className="flex items-center gap-gutter-xs">
                    <label className="px-2.5 py-1 rounded border border-light-primary/40 bg-light-surface-container-low font-body text-body-sm text-light-primary hover:border-light-primary cursor-pointer">
                      <span>{uploadingPortrait ? 'Uploading...' : 'Upload portrait to Storage'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingPortrait}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadPortraitImage(file);
                          e.currentTarget.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                <div className="border-t border-light-outline-variant pt-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Projects section heading
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.projectsHeading}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, projectsHeading: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Technical stack heading
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.skillsHeading}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, skillsHeading: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Blog section heading
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.blogHeading}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, blogHeading: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Contact section heading
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.contactHeading}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, contactHeading: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                </div>

                <div className="border-t border-light-outline-variant pt-gutter-lg grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Contact email
                    </span>
                    <input
                      type="email"
                      required
                      value={profileForm.contactEmail}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, contactEmail: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      GitHub display handle
                    </span>
                    <input
                      type="text"
                      required
                      value={profileForm.githubHandle}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, githubHandle: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      GitHub profile URL
                    </span>
                    <input
                      type="url"
                      required
                      value={profileForm.githubUrl}
                      onChange={(e) =>
                        setProfileForm((f) => ({ ...f, githubUrl: e.target.value }))
                      }
                      className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Footer text</span>
                  <input
                    type="text"
                    required
                    value={profileForm.footerText}
                    onChange={(e) =>
                      setProfileForm((f) => ({ ...f, footerText: e.target.value }))
                    }
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>

                <div className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
                  >
                    {busyAction ? 'Saving...' : 'Save site profile'}
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {/* Tab Panel: Contact Messages */}
          {!loading && activeTab === 'messages' ? (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <h2 className="font-headline text-title-lg text-light-on-surface">Contact inbox</h2>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {metrics.unreadMessages} unread
                </span>
              </div>

              {filteredMessages.length === 0 ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {normalizedQuery
                      ? `No messages match "${searchQuery}".`
                      : 'Your contact inbox is empty.'}
                  </p>
                </div>
              ) : (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
                  {filteredMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-gutter-lg flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-md transition-colors duration-state-change ease-out ${
                        msg.read ? 'bg-light-surface-container-lowest' : 'bg-light-surface-container-low/50'
                      }`}
                    >
                      <div className="flex flex-col gap-gutter-xs flex-1">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <span className="font-headline text-title-md text-light-on-surface">
                            {msg.name}
                          </span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            {msg.email}
                          </span>
                          {!msg.read ? (
                            <span className="font-mono text-mono-sm text-light-primary font-semibold">
                              Unread
                            </span>
                          ) : null}
                        </div>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          {msg.message}
                        </p>
                      </div>
                      <div className="flex items-center gap-gutter-sm shrink-0">
                        <span
                          className={`font-mono text-mono-sm tabular-nums ${
                            msg.read ? 'text-light-on-surface-variant' : 'text-light-primary'
                          }`}
                        >
                          {msg.createdAt}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleMessageRead(msg)}
                          aria-label={msg.read ? 'Mark as unread' : 'Mark as read'}
                          title={msg.read ? 'Mark as unread' : 'Mark as read'}
                          className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-primary cursor-pointer"
                        >
                          <span
                            className="material-symbols-outlined text-body-lg"
                            aria-hidden="true"
                          >
                            {msg.read ? 'mark_email_unread' : 'mark_email_read'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              type: 'message',
                              id: msg.id,
                              label: `message from ${msg.name}`,
                            })
                          }
                          aria-label={`Delete message from ${msg.name}`}
                          className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-error-container hover:text-light-error cursor-pointer"
                        >
                          <span
                            className="material-symbols-outlined text-body-lg"
                            aria-hidden="true"
                          >
                            delete
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : null}
        </main>
      </div>

      {/* Project Editor Modal */}
      {projectModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-editor-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md"
          onClick={() => setProjectModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
              <h2
                id="project-editor-title"
                className="font-headline text-headline-md text-light-on-surface"
              >
                {editingProject ? 'Edit project' : 'New project'}
              </h2>
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                aria-label="Close project editor"
                className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveProject} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Project title</span>
                <input
                  type="text"
                  required
                  value={projectForm.title}
                  onChange={(e) => setProjectForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="TaskFlow MERN Workspace"
                  className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Tech stack</span>
                  <input
                    type="text"
                    required
                    value={projectForm.stack}
                    onChange={(e) => setProjectForm((f) => ({ ...f, stack: e.target.value }))}
                    placeholder="MongoDB · Express · React · JWT"
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>
                {availableTechSkills.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Technical stack tags:
                    </span>
                    {availableTechSkills.map((skill) => {
                      const active = projectForm.stack
                        .toLowerCase()
                        .split(/[·,]+/)
                        .map((s) => s.trim())
                        .includes(skill.toLowerCase());
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() =>
                            setProjectForm((f) => ({
                              ...f,
                              stack: toggleStackToken(f.stack, skill),
                            }))
                          }
                          className={`px-2 py-0.5 rounded-full font-mono text-mono-sm border transition-colors cursor-pointer ${
                            active
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary'
                          }`}
                        >
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Description</span>
                <textarea
                  rows={3}
                  required
                  value={projectForm.description}
                  onChange={(e) => setProjectForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Short architectural summary for portfolio cards..."
                  className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Preview image URL (optional)
                  </span>
                  <input
                    type="text"
                    value={projectForm.imageUrl}
                    onChange={(e) => setProjectForm((f) => ({ ...f, imageUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Presets:
                  </span>
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setProjectForm((f) => ({ ...f, imageUrl: preset.url }))}
                      className="px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm text-light-on-surface hover:border-light-primary cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <label className="px-2 py-0.5 rounded border border-light-primary/40 bg-light-surface-container-low font-body text-body-sm text-light-primary hover:border-light-primary cursor-pointer">
                    <span>{uploadingImage ? 'Uploading...' : 'Upload to Storage'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadProjectImage(file);
                        e.currentTarget.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setProjectForm((f) => ({ ...f, imageUrl: '' }))}
                    className="px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm text-light-on-surface-variant hover:border-light-primary cursor-pointer"
                  >
                    Use fallback
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Live demo URL
                  </span>
                  <input
                    type="text"
                    value={projectForm.liveUrl}
                    onChange={(e) => setProjectForm((f) => ({ ...f, liveUrl: e.target.value }))}
                    placeholder="https://demo.ehtshamul.dev"
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">GitHub URL</span>
                  <input
                    type="text"
                    value={projectForm.githubUrl}
                    onChange={(e) => setProjectForm((f) => ({ ...f, githubUrl: e.target.value }))}
                    placeholder="https://github.com/ehtshamul"
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md items-center pt-gutter-xs">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Status</span>
                  <select
                    value={projectForm.status}
                    onChange={(e) =>
                      setProjectForm((f) => ({
                        ...f,
                        status: e.target.value as PublishStatus,
                      }))
                    }
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  >
                    <option value="Published">Published</option>
                    <option value="Draft">Draft</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-gutter-sm pt-gutter-md cursor-pointer">
                  <input
                    type="checkbox"
                    checked={projectForm.featured}
                    onChange={(e) => setProjectForm((f) => ({ ...f, featured: e.target.checked }))}
                    className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                  <span className="font-body text-body-md text-light-on-surface">
                    Featured on portfolio
                  </span>
                </label>
              </div>

              <div className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(false)}
                  className="px-gutter-lg py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-body text-label-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
                >
                  {busyAction ? 'Saving...' : editingProject ? 'Save changes' : 'Create project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Blog Editor Modal */}
      {blogModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="blog-editor-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md"
          onClick={() => setBlogModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
              <h2
                id="blog-editor-title"
                className="font-headline text-headline-md text-light-on-surface"
              >
                {editingBlog ? 'Edit blog post' : 'New blog post'}
              </h2>
              <button
                type="button"
                onClick={() => setBlogModalOpen(false)}
                aria-label="Close blog editor"
                className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveBlog} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Article title
                </span>
                <input
                  type="text"
                  required
                  value={blogForm.title}
                  onChange={(e) => setBlogForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Hardening Express APIs with Helmet, CORS, and Rate Limiting"
                  className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Summary</span>
                <textarea
                  rows={2}
                  required
                  value={blogForm.summary}
                  onChange={(e) => setBlogForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="One or two sentences shown on the portfolio card..."
                  className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Article content
                </span>
                <textarea
                  rows={6}
                  required
                  value={blogForm.content}
                  onChange={(e) => setBlogForm((f) => ({ ...f, content: e.target.value }))}
                  placeholder="Write the technical article body..."
                  className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Read time</span>
                  <input
                    type="text"
                    value={blogForm.readTime}
                    onChange={(e) => setBlogForm((f) => ({ ...f, readTime: e.target.value }))}
                    placeholder="5 min read"
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Status</span>
                  <select
                    value={blogForm.status}
                    onChange={(e) =>
                      setBlogForm((f) => ({
                        ...f,
                        status: e.target.value as PublishStatus,
                      }))
                    }
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  >
                    <option value="Published">Published</option>
                    <option value="Draft">Draft</option>
                  </select>
                </label>
              </div>

              <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={blogForm.featured}
                  onChange={(e) => setBlogForm((f) => ({ ...f, featured: e.target.checked }))}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
                <span className="font-body text-body-md text-light-on-surface">
                  Featured in Recent writing
                </span>
              </label>

              <div className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setBlogModalOpen(false)}
                  className="px-gutter-lg py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-body text-label-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
                >
                  {busyAction ? 'Saving...' : editingBlog ? 'Save changes' : 'Publish post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Technical Stack Editor Modal */}
      {techModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tech-editor-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md"
          onClick={() => setTechModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
              <h2
                id="tech-editor-title"
                className="font-headline text-headline-md text-light-on-surface"
              >
                {editingTech ? 'Edit technical stack category' : 'New technical stack category'}
              </h2>
              <button
                type="button"
                onClick={() => setTechModalOpen(false)}
                aria-label="Close technical stack editor"
                className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveTechStack} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Category title
                  </span>
                  <input
                    type="text"
                    required
                    value={techForm.title}
                    onChange={(e) => setTechForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Frontend"
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Icon</span>
                  <select
                    value={techForm.icon}
                    onChange={(e) =>
                      setTechForm((f) => ({ ...f, icon: e.target.value as TechIconName }))
                    }
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  >
                    {TECH_ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} ({opt.value})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Description</span>
                <textarea
                  rows={2}
                  required
                  value={techForm.description}
                  onChange={(e) => setTechForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe what this technical area covers..."
                  className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Skills (comma-separated)
                  </span>
                  <input
                    type="text"
                    required
                    value={techSkillsInput}
                    onChange={(e) => setTechSkillsInput(e.target.value)}
                    placeholder="React, TypeScript, Tailwind CSS"
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>
                {parseSkillTags(techSkillsInput).length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {parseSkillTags(techSkillsInput).map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Display order
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={techForm.order}
                    onChange={(e) =>
                      setTechForm((f) => ({ ...f, order: Math.max(1, Number(e.target.value) || 1) }))
                    }
                    className="w-full rounded border border-light-outline-variant px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Status</span>
                  <select
                    value={techForm.status}
                    onChange={(e) =>
                      setTechForm((f) => ({ ...f, status: e.target.value as PublishStatus }))
                    }
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  >
                    <option value="Published">Published</option>
                    <option value="Draft">Draft</option>
                  </select>
                </label>
              </div>

              <div className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setTechModalOpen(false)}
                  className="px-gutter-lg py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-body text-label-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
                >
                  {busyAction ? 'Saving...' : editingTech ? 'Save changes' : 'Create category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation Modal */}
      {deleteTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="delete-confirm-title"
              className="font-headline text-title-lg text-light-on-surface"
            >
              Confirm deletion
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-light-on-surface">{deleteTarget.label}</span>?
              This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-gutter-lg py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-body text-label-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleConfirmDelete}
                className="px-gutter-lg py-2 rounded bg-light-error text-light-on-error hover:opacity-90 disabled:opacity-60 font-body text-label-lg cursor-pointer"
              >
                {busyAction ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
