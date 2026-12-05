import { useEffect, useState, type FormEvent } from 'react';
import { ResilientImage } from '../components/ResilientImage';
import { RevealCard } from '../components/RevealCard';
import {
  fetchPublicDirectory,
  fetchPublicPortfolio,
  getStoredSession,
  recordBlogRead,
  submitContactMessage,
  type BlogPost,
  type Project,
  type PublicPortfolioUser,
  type SiteProfile,
  type TechStackCategory,
} from '../lib/api';
import {
  DEFAULT_SITE_PROFILE,
  resolveLocalFallbackImage,
  validateContactForm,
} from '../../../shared/portfolioUtils';

const PORTRAIT_URL = '/src/assets/images/developer_portrait_1796043857192.jpg';

interface PublicPortfolioProps {
  onNavigate: (path: string) => void;
  userSlug?: string;
}

export function PublicPortfolio({ onNavigate, userSlug }: PublicPortfolioProps) {
  const [profile, setProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [projects, setProjects] = useState<Project[]>([]);
  const [techStacks, setTechStacks] = useState<TechStackCategory[]>([]);
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [portraitUrl, setPortraitUrl] = useState<string>(PORTRAIT_URL);
  const [directory, setDirectory] = useState<PublicPortfolioUser[]>([]);
  const [activeUser, setActiveUser] = useState<PublicPortfolioUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [showAllBlogs, setShowAllBlogs] = useState(false);

  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedBlog, setSelectedBlog] = useState<BlogPost | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [contactStatus, setContactStatus] = useState<{
    type: 'idle' | 'success' | 'error';
    text: string;
  }>({
    type: 'idle',
    text: 'Protected by rate limiting and CORS validation.',
  });

  const session = getStoredSession();
  const hasSession = Boolean(session);
  const isAdmin = session?.role === 'admin';

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchPublicPortfolio(userSlug), fetchPublicDirectory().catch(() => ({ users: [] }))])
      .then(([data, dir]) => {
        if (!active) return;
        if (data.profile) setProfile(data.profile);
        setProjects(data.projects);
        setTechStacks(data.techStacks ?? []);
        setBlogs(data.blogs);
        setDirectory(dir.users || []);
        setActiveUser(data.user ?? null);
        const resolvedPortrait = data.profile?.portraitUrl || data.portraitUrl;
        if (resolvedPortrait) setPortraitUrl(resolvedPortrait);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load portfolio content.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userSlug]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedProject(null);
        setSelectedBlog(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const featuredProjects = projects.filter((p) => p.featured);
  const visibleProjects =
    showAllProjects || featuredProjects.length === 0 ? projects : featuredProjects;

  const featuredBlogs = blogs.filter((b) => b.featured);
  const visibleBlogs = showAllBlogs || featuredBlogs.length === 0 ? blogs : featuredBlogs;

  async function handleOpenBlog(post: BlogPost) {
    setSelectedBlog(post);
    try {
      const result = await recordBlogRead(post.id, activeUser?.slug || userSlug);
      setBlogs((prev) => prev.map((item) => (item.id === post.id ? { ...item, reads: result.reads } : item)));
      setSelectedBlog((prev) => (prev && prev.id === post.id ? { ...prev, reads: result.reads } : prev));
    } catch {
      // Non-blocking telemetry increment
    }
  }

  async function handleContactSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const validation = validateContactForm({ name, email, message });
    if (!validation.valid) {
      setContactStatus({
        type: 'error',
        text: validation.error || 'Please check your contact form entries.',
      });
      return;
    }
    setSubmitting(true);
    setContactStatus({ type: 'idle', text: 'Sending message to admin inbox...' });
    try {
      await submitContactMessage({ name, email, message }, activeUser?.slug || userSlug);
      setName('');
      setEmail('');
      setMessage('');
      setContactStatus({
        type: 'success',
        text: 'Message sent. Thank you for reaching out!',
      });
    } catch (err) {
      setContactStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not send message. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleAdminClick() {
    onNavigate(isAdmin ? '/admin' : '/admin/login');
  }

  function handleAccountClick() {
    onNavigate(hasSession ? '/account' : '/login');
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      {/* Top Site Navigation */}
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-6xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-lg">
          <a
            href="#top"
            className="flex items-center gap-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-mono text-label-md">
              {profile.brandInitial}
            </span>
            <span className="font-headline text-title-md text-light-on-surface">
              {profile.brandName}
            </span>
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-xl">
            <a
              href="#projects"
              className="font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0"
            >
              Projects
            </a>
            <a
              href="#skills"
              className="font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0"
            >
              Skills
            </a>
            <a
              href="#blog"
              className="font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0"
            >
              Blog
            </a>
            <a
              href="#contact"
              className="font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={handleAccountClick}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md sm:px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                account_circle
              </span>
              <span className="font-body text-label-lg">
                {hasSession ? 'My account' : 'Sign in'}
              </span>
            </button>
            {/* Admin access is intentionally hidden from public UI. Use /admin/login directly. */}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="bg-light-surface-container-low border-b border-light-outline-variant">
          <div className="max-w-6xl mx-auto px-gutter-lg py-section-gap-sm">

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-section-gap-sm items-center">
              <div className="lg:col-span-7 animate-fade-in-up" style={{ animationDelay: '100ms' }}>
                <p className="font-mono text-label-lg text-light-primary uppercase tracking-[0.14em] mb-gutter-md">{profile.availabilityText}</p>
                <h1 className="font-headline text-display-lg text-light-on-surface leading-none mb-gutter-xl">{profile.heroHeadline}</h1>
                <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">{profile.heroBio}</p>
                <div className="flex flex-wrap items-center gap-gutter-md">
                  <a href="#projects" className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors whitespace-nowrap shrink-0">
                    <span className="font-body text-label-lg">Explore projects</span>
                    <span className="material-symbols-outlined text-body-lg" aria-hidden="true">arrow_downward</span>
                  </a>
                  <a href="#contact" className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low transition-colors whitespace-nowrap shrink-0">
                    <span className="font-body text-label-lg">Get in touch</span>
                  </a>
                </div>
              </div>
              <div className="lg:col-span-5">
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md">
                  <ResilientImage src={portraitUrl} fallbackSrc={PORTRAIT_URL} alt={`Portrait of ${profile.portraitTitle}`} fallbackTitle={profile.portraitTitle} fallbackSubtitle={profile.portraitSubtitle} fallbackIcon="person" aspectClass="aspect-square" className="rounded-md" />
                  <div className="pt-gutter-md flex items-center justify-between gap-gutter-md">
                    <div>
                      <p className="font-headline text-title-md text-light-on-surface">{profile.portraitTitle}</p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant">{profile.portraitSubtitle}</p>
                    </div>
                    <span className="font-mono text-mono-sm text-light-secondary tabular-nums shrink-0">{profile.experienceLabel}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Projects Section */}
        <section
          id="projects"
          className="bg-light-surface-container-low border-y border-light-outline-variant py-section"
        >
          <div className="max-w-6xl mx-auto px-gutter-lg flex flex-col gap-gutter-xl">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                  {profile.projectsHeading}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {profile.projectsSubtitle}
                </p>
              </div>
              <div className="flex items-center gap-gutter-md">
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {visibleProjects.length} {showAllProjects ? 'published builds' : 'featured builds'}
                </span>
                {projects.length > featuredProjects.length && featuredProjects.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllProjects((v) => !v)}
                    className="font-body text-label-md text-light-primary hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {showAllProjects ? 'Show featured' : `View all (${projects.length})`}
                  </button>
                ) : null}
              </div>
            </div>

            {loadError ? (
              <div className="bg-light-error-container text-light-on-error-container border border-light-outline-variant rounded-md p-gutter-lg flex items-center justify-between gap-gutter-md">
                <span className="font-body text-body-md">{loadError}</span>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-gutter-md py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-body text-label-md cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
                {[1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="h-80 bg-light-surface-container-lowest border border-light-outline-variant rounded-md animate-pulse"
                  />
                ))}
              </div>
            ) : visibleProjects.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No published projects yet. Sign in to the Admin CMS to publish your first build.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
                {visibleProjects.map((project, index) => (
                  <RevealCard key={project.id} delayMs={(index % 3) * 75}>
                    <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden flex flex-col justify-between hover:border-light-primary/60 transition-colors duration-state-change ease-out">
                    <div>
                      <ResilientImage
                        src={project.imageUrl}
                        fallbackSrc={resolveLocalFallbackImage(project.imageUrl)}
                        alt={`${project.title} interface preview`}
                        fallbackTitle={project.title}
                        fallbackSubtitle={project.stack}
                        aspectClass="aspect-video"
                        className="border-b border-light-outline-variant"
                      />
                      <div className="p-gutter-lg flex flex-col gap-gutter-sm">
                        <header className="flex flex-col gap-gutter-xs">
                          <h3 className="font-headline text-title-lg text-light-on-surface">
                            {project.title}
                          </h3>
                          <p className="font-mono text-mono-sm text-light-secondary">
                            {project.stack}
                          </p>
                        </header>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          {project.description}
                        </p>
                      </div>
                    </div>
                    <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                      <button
                        type="button"
                        onClick={() => setSelectedProject(project)}
                        className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-light-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>View live demo</span>
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          open_in_new
                        </span>
                      </button>
                      <a
                        href={project.githubUrl || profile.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-gutter-xs font-body text-label-md text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap shrink-0"
                      >
                        <span>GitHub</span>
                      </a>
                    </footer>
                  </article>
                  </RevealCard>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Core Skills Section (Dynamic from CMS) */}
        <section
          id="skills"
          className="max-w-6xl mx-auto px-gutter-lg py-section flex flex-col gap-gutter-xl"
        >
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
              {profile.skillsHeading}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {profile.skillsSubtitle}
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {[1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="h-52 bg-light-surface-container-lowest border border-light-outline-variant rounded-md animate-pulse"
                />
              ))}
            </div>
          ) : techStacks.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                No technical stack categories published yet. Add categories in the Admin CMS.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {techStacks.map((category, index) => (
                <RevealCard key={category.id} delayMs={(index % 3) * 75}>
                  <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md hover:border-light-primary/60 transition-colors duration-state-change ease-out">
                    <div className="flex items-center gap-gutter-sm">
                      <span
                        className="material-symbols-outlined text-title-lg text-light-primary"
                        aria-hidden="true"
                      >
                        {category.icon}
                      </span>
                      <h3 className="font-headline text-title-lg text-light-on-surface">
                        {category.title}
                      </h3>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {category.description}
                    </p>
                    <div className="flex flex-wrap gap-gutter-xs pt-gutter-xs mt-auto">
                      {category.skills.map((item) => (
                        <span
                          key={item}
                          className="px-2.5 py-1 rounded-full bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </article>
                </RevealCard>
              ))}
            </div>
          )}
        </section>

        {/* Blog Posts Section */}
        <section
          id="blog"
          className="bg-light-surface-container-low border-y border-light-outline-variant py-section"
        >
          <div className="max-w-6xl mx-auto px-gutter-lg flex flex-col gap-gutter-xl">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                  {profile.blogHeading}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {profile.blogSubtitle}
                </p>
              </div>
              {blogs.length > featuredBlogs.length && featuredBlogs.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowAllBlogs((v) => !v)}
                  className="font-body text-label-md text-light-primary hover:underline cursor-pointer self-start md:self-auto whitespace-nowrap shrink-0"
                >
                  {showAllBlogs ? 'Show recent' : `View all ${blogs.length} articles`}
                </button>
              ) : null}
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
                {[1, 2].map((slot) => (
                  <div
                    key={slot}
                    className="h-44 bg-light-surface-container-lowest border border-light-outline-variant rounded-md animate-pulse"
                  />
                ))}
              </div>
            ) : visibleBlogs.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No published articles yet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
                {visibleBlogs.map((post, index) => (
                  <RevealCard key={post.id} delayMs={(index % 2) * 75}>
                    <button
                      type="button"
                      onClick={() => handleOpenBlog(post)}
                      className="w-full h-full text-left bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-light-primary transition-colors duration-state-change ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
                    >
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {post.publishedAt} · {post.readTime}
                      </p>
                      <h3 className="font-headline text-title-lg text-light-on-surface">
                        {post.title}
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        {post.summary}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-light-primary">
                      Read article
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        arrow_forward
                      </span>
                    </span>
                    </button>
                  </RevealCard>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Contact Section */}
        <section id="contact" className="max-w-6xl mx-auto px-gutter-lg py-section">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            <div className="lg:col-span-5 flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                {profile.contactHeading}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                {profile.contactSubtitle}
              </p>
              <div className="flex flex-col gap-gutter-sm pt-gutter-sm">
                <div className="flex items-center gap-gutter-sm text-light-on-surface-variant">
                  <span
                    className="material-symbols-outlined text-body-lg text-light-primary"
                    aria-hidden="true"
                  >
                    mail
                  </span>
                  <span className="font-mono text-mono-sm">{profile.contactEmail}</span>
                </div>
                <div className="flex items-center gap-gutter-sm text-light-on-surface-variant">
                  <span
                    className="material-symbols-outlined text-body-lg text-light-primary"
                    aria-hidden="true"
                  >
                    code
                  </span>
                  <a
                    href={profile.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-mono-sm hover:text-light-primary transition-colors duration-state-change ease-out"
                  >
                    {profile.githubHandle}
                  </a>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl">
              <form onSubmit={handleContactSubmit} className="flex flex-col gap-gutter-lg">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs w-full">
                    <span className="font-body text-label-md text-light-on-surface">Full name</span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Sara Ahmed"
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none transition-colors duration-state-change ease-out"
                    />
                  </label>

                  <label className="flex flex-col gap-gutter-xs w-full">
                    <span className="font-body text-label-md text-light-on-surface">
                      Email address
                    </span>
                    <div className="relative flex items-center">
                      <span
                        className="material-symbols-outlined text-body-lg text-light-outline absolute left-3 pointer-events-none"
                        aria-hidden="true"
                      >
                        mail
                      </span>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="sara@company.io"
                        inputMode="email"
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none transition-colors duration-state-change ease-out"
                      />
                    </div>
                  </label>
                </div>

                <label className="flex flex-col gap-gutter-xs w-full">
                  <span className="font-body text-label-md text-light-on-surface">Message</span>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell me about your project, timeline, or role..."
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none transition-colors duration-state-change ease-out"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                  <span
                    className={`font-body text-body-sm ${
                      contactStatus.type === 'success'
                        ? 'text-success font-medium'
                        : contactStatus.type === 'error'
                          ? 'text-light-error font-medium'
                          : 'text-light-on-surface-variant'
                    }`}
                  >
                    {contactStatus.text}
                  </span>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="font-body text-label-lg">
                      {submitting ? 'Sending...' : 'Send message'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-light-surface-container-low border-t border-light-outline-variant">
        <div className="max-w-6xl mx-auto px-gutter-lg py-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {profile.footerText}
          </p>
          <div className="flex items-center gap-gutter-lg">
            <a
              href="#projects"
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary"
            >
              Projects
            </a>
            <a
              href="#blog"
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary"
            >
              Blog
            </a>
            <button
              type="button"
              onClick={handleAccountClick}
              className="font-body text-body-sm text-light-primary hover:underline cursor-pointer"
            >
              {hasSession ? 'My account' : 'Sign in'}
            </button>
            <button
              type="button"
              onClick={handleAdminClick}
              className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer"
            >
              {isAdmin ? 'Admin CMS' : 'Admin login'}
            </button>
          </div>
        </div>
      </footer>

      {/* Project Live Demo & Architecture Modal */}
      {selectedProject ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md"
          onClick={() => setSelectedProject(null)}
        >
          <div
            className="w-full max-w-2xl bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <ResilientImage
              src={selectedProject.imageUrl}
              alt={`${selectedProject.title} preview`}
              fallbackTitle={selectedProject.title}
              fallbackSubtitle={selectedProject.stack}
              aspectClass="aspect-video"
              className="border-b border-light-outline-variant"
            />
            <div className="p-gutter-xl flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-md">
                <div>
                  <p className="font-mono text-mono-sm text-light-secondary">
                    {selectedProject.stack}
                  </p>
                  <h3
                    id="project-modal-title"
                    className="font-headline text-headline-md text-light-on-surface mt-1"
                  >
                    {selectedProject.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProject(null)}
                  aria-label="Close project preview"
                  className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-lg">close</span>
                </button>
              </div>

              <p className="font-body text-body-md text-light-on-surface-variant">
                {selectedProject.description}
              </p>

              <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  Last updated: {selectedProject.updatedAt}
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-md">
                  {selectedProject.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-xs">
                <a
                  href={selectedProject.githubUrl || profile.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-body text-label-lg"
                >
                  <span>Source on GitHub</span>
                </a>
                <a
                  href={selectedProject.liveUrl || '#projects'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-lg"
                >
                  <span>Open live endpoint</span>
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    open_in_new
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Article Reader Modal */}
      {selectedBlog ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="blog-modal-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md"
          onClick={() => setSelectedBlog(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {selectedBlog.publishedAt} · {selectedBlog.readTime} · {selectedBlog.reads} reads
                </p>
                <h3
                  id="blog-modal-title"
                  className="font-headline text-headline-md text-light-on-surface"
                >
                  {selectedBlog.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBlog(null)}
                aria-label="Close article"
                className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-body-lg">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-gutter-md font-body text-body-md text-light-on-surface leading-relaxed whitespace-pre-line">
              {selectedBlog.content}
            </div>

            <div className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-end">
              <button
                type="button"
                onClick={() => setSelectedBlog(null)}
                className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-lg cursor-pointer"
              >
                Done reading
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
