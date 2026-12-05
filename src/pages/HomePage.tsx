import { useEffect, useState } from 'react';
import { fetchPublicDirectory, getStoredSession, type PublicPortfolioUser } from '../lib/api';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

const FEATURES = [
  { icon: 'person_pin', title: 'Personal space', desc: 'Every member gets an isolated portfolio area for their work and profile.' },
  { icon: 'edit_note', title: 'Simple publishing', desc: 'Manage projects, skills, blog posts, and profile from your dashboard.' },
  { icon: 'share', title: 'Shareable link', desc: 'Send a clean public URL to clients, collaborators, or employers.' },
  { icon: 'forum', title: 'Direct messages', desc: 'Visitors can reach out through your portfolio contact form.' },
];

const STEPS = [
  { n: '01', title: 'Create your account', desc: 'Join the community and claim your own portfolio space.' },
  { n: '02', title: 'Publish what matters', desc: 'Add projects, technical stack, blog posts, and your profile story.' },
  { n: '03', title: 'Share and connect', desc: 'Use your public link to present your work and receive messages.' },
];

export function HomePage({ onNavigate }: HomePageProps) {
  const [users, setUsers] = useState<PublicPortfolioUser[]>([]);
  const session = getStoredSession();

  useEffect(() => {
    let active = true;
    fetchPublicDirectory()
      .then((d) => { if (active) setUsers(d.users.slice(0, 6)); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest/95 backdrop-blur border-b border-light-outline-variant">
        <div className="max-w-6xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-lg">
          <button type="button" onClick={() => onNavigate('/')} className="flex items-center gap-gutter-sm cursor-pointer">
            <img src="/favicon.svg" alt="" aria-hidden="true" className="w-9 h-9 rounded-lg" />
            <div className="text-left">
              <p className="font-headline text-title-md text-light-on-surface leading-none">Portfolio Platform</p>
              <p className="font-mono text-[11px] text-light-on-surface-variant tracking-[0.08em] uppercase mt-1">Community space</p>
            </div>
          </button>
          <nav className="hidden md:flex items-center gap-gutter-xl" aria-label="Primary">
            <button type="button" onClick={() => onNavigate('/portfolios')} className="font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer">Portfolios</button>
            <a href="#features" className="font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors">Features</a>
            <a href="#community" className="font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors">Community</a>
          </nav>
          <div className="flex items-center gap-gutter-sm">
            <button type="button" onClick={() => onNavigate(session ? '/account' : '/login')} className="hidden sm:inline-flex px-gutter-md py-2.5 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors font-body text-label-lg cursor-pointer">
              {session ? 'Dashboard' : 'Sign in'}
            </button>
            <button type="button" onClick={() => onNavigate(session ? '/account' : '/signup')} className="inline-flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors font-body text-label-lg cursor-pointer">
              <span>{session ? 'My account' : 'Get started'}</span>
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">arrow_forward</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-light-outline-variant bg-light-surface-container-low">
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-light-primary/5 blur-3xl" />
            <div className="absolute bottom-0 left-0 w-72 h-72 rounded-full bg-light-secondary/5 blur-3xl" />
          </div>
          <div className="relative max-w-6xl mx-auto px-gutter-lg py-16 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-gutter-sm px-gutter-md py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant mb-gutter-lg">
                <span className="w-2 h-2 rounded-full bg-light-secondary" />
                <span className="font-mono text-label-md text-light-on-surface-variant uppercase tracking-[0.12em]">Open community platform</span>
              </div>
              <h1 className="font-headline text-display-lg text-light-on-surface leading-[0.95] mb-gutter-xl max-w-[12ch]">
                A space to publish your work.
              </h1>
              <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose mb-gutter-xl leading-relaxed">
                Portfolio Platform gives every member a personal, isolated portfolio space. Publish projects, skills, and blog posts, then share one clean link with people interested in what you present.
              </p>
              <div className="flex flex-wrap gap-gutter-md mb-gutter-xl">
                <button type="button" onClick={() => onNavigate('/signup')} className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors font-body text-label-lg cursor-pointer">
                  Create your portfolio
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">add_circle</span>
                </button>
                <button type="button" onClick={() => onNavigate('/portfolios')} className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low transition-colors font-body text-label-lg cursor-pointer">
                  Browse portfolios
                </button>
              </div>
              <div className="flex flex-wrap gap-gutter-lg text-light-on-surface-variant">
                <div className="flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-light-primary text-body-lg">lock</span><span className="font-body text-body-sm">Isolated user spaces</span></div>
                <div className="flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-light-primary text-body-lg">link</span><span className="font-body text-body-sm">Shareable public links</span></div>
                <div className="flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-light-primary text-body-lg">groups</span><span className="font-body text-body-sm">Community discovery</span></div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-gutter-lg shadow-sm">
                <div className="flex items-center justify-between mb-gutter-lg">
                  <div>
                    <p className="font-mono text-label-md text-light-primary uppercase tracking-[0.12em]">Your space</p>
                    <p className="font-headline text-title-lg text-light-on-surface mt-gutter-xs">Portfolio dashboard</p>
                  </div>
                  <span className="px-gutter-sm py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[11px] text-light-on-surface-variant">Live</span>
                </div>
                <div className="space-y-gutter-sm">
                  {FEATURES.map((f) => (
                    <div key={f.title} className="flex items-start gap-gutter-md p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant/70">
                      <span className="material-symbols-outlined text-light-primary mt-0.5">{f.icon}</span>
                      <div>
                        <p className="font-body text-label-lg text-light-on-surface">{f.title}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">{f.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="py-16 md:py-20 border-b border-light-outline-variant">
          <div className="max-w-6xl mx-auto px-gutter-lg">
            <div className="max-w-2xl mb-12">
              <p className="font-mono text-label-md text-light-primary uppercase tracking-[0.12em] mb-gutter-sm">Why it exists</p>
              <h2 className="font-headline text-headline-lg text-light-on-surface mb-gutter-md">Built for presenting work, not managing complexity.</h2>
              <p className="font-body text-body-lg text-light-on-surface-variant">The platform focuses on the essentials: a clean public presence, simple content control, and community visibility.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
              {STEPS.map((s) => (
                <div key={s.n} className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl">
                  <p className="font-mono text-display-md text-light-primary/15 leading-none mb-gutter-md">{s.n}</p>
                  <h3 className="font-headline text-title-lg text-light-on-surface mb-gutter-sm">{s.title}</h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="community" className="py-16 md:py-20 bg-light-surface-container-low">
          <div className="max-w-6xl mx-auto px-gutter-lg">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg mb-12">
              <div className="max-w-2xl">
                <p className="font-mono text-label-md text-light-primary uppercase tracking-[0.12em] mb-gutter-sm">Community</p>
                <h2 className="font-headline text-headline-lg text-light-on-surface mb-gutter-sm">Discover member portfolios</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">See how people in the community present their projects and skills. Every card leads to a dedicated portfolio page.</p>
              </div>
              <button type="button" onClick={() => onNavigate('/portfolios')} className="inline-flex items-center gap-gutter-sm font-body text-label-lg text-light-primary hover:underline cursor-pointer shrink-0">
                View all portfolios <span className="material-symbols-outlined text-body-lg">arrow_forward</span>
              </button>
            </div>

            {users.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center">
                <span className="material-symbols-outlined text-4xl text-light-on-surface-variant mb-gutter-md">auto_awesome</span>
                <p className="font-headline text-title-lg text-light-on-surface">The community is just getting started</p>
                <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-sm mb-gutter-lg">Create an account and be among the first published portfolios.</p>
                <button type="button" onClick={() => onNavigate('/signup')} className="px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer">Create portfolio</button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                {users.map((u) => (
                  <button key={u.slug} type="button" onClick={() => onNavigate(`/u/${u.slug}`)} className="group text-left bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg hover:border-light-primary/50 hover:shadow-sm transition-all cursor-pointer">
                    <div className="flex items-center gap-gutter-md mb-gutter-md">
                      <div className="w-11 h-11 rounded-full bg-light-primary/10 text-light-primary flex items-center justify-center font-headline text-title-md">
                        {(u.name || 'U').slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-headline text-title-md text-light-on-surface truncate">{u.name}</p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant truncate">/u/{u.slug}</p>
                      </div>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant line-clamp-2 min-h-[3rem]">{u.headline || 'Community member portfolio'}</p>
                    <div className="mt-gutter-md flex items-center gap-gutter-xs text-light-primary font-body text-label-md">
                      <span>View portfolio</span>
                      <span className="material-symbols-outlined text-body-md group-hover:translate-x-0.5 transition-transform">arrow_forward</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="py-16 md:py-20">
          <div className="max-w-6xl mx-auto px-gutter-lg">
            <div className="bg-light-primary text-light-on-primary rounded-2xl p-gutter-xl md:p-12 flex flex-col md:flex-row md:items-center justify-between gap-gutter-xl">
              <div className="max-w-2xl">
                <p className="font-mono text-label-md uppercase tracking-[0.12em] opacity-80 mb-gutter-sm">Join the community</p>
                <h2 className="font-headline text-headline-lg mb-gutter-md">Make your work easy to find and share.</h2>
                <p className="font-body text-body-lg opacity-90">Create your account, publish your portfolio, and get a dedicated link you can share with anyone interested in what you present.</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-gutter-md shrink-0">
                <button type="button" onClick={() => onNavigate('/signup')} className="px-gutter-lg py-3 rounded bg-light-surface-container-lowest text-light-primary font-body text-label-lg hover:bg-light-surface-container-low transition-colors cursor-pointer">Create account</button>
                <button type="button" onClick={() => onNavigate('/portfolios')} className="px-gutter-lg py-3 rounded border border-light-on-primary/30 text-light-on-primary font-body text-label-lg hover:bg-light-on-primary/10 transition-colors cursor-pointer">Explore first</button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-light-outline-variant bg-light-surface-container-lowest">
        <div className="max-w-6xl mx-auto px-gutter-lg py-gutter-xl flex flex-col md:flex-row items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-7 h-7 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-mono text-[11px]">P</span>
            <p className="font-body text-body-sm text-light-on-surface-variant">Portfolio Platform — build, publish, share.</p>
          </div>
          <div className="flex items-center gap-gutter-lg">
            <button type="button" onClick={() => onNavigate('/portfolios')} className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer">Portfolios</button>
            <button type="button" onClick={() => onNavigate('/login')} className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer">Sign in</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
