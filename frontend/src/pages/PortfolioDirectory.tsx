import { useEffect, useMemo, useState } from 'react';
import { fetchPublicDirectory, getStoredSession, type PublicPortfolioUser } from '../lib/api';

interface PortfolioDirectoryProps {
  onNavigate: (path: string) => void;
}

export function PortfolioDirectory({ onNavigate }: PortfolioDirectoryProps) {
  const [users, setUsers] = useState<PublicPortfolioUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const session = getStoredSession();

  useEffect(() => {
    let active = true;
    fetchPublicDirectory()
      .then((d) => { if (active) setUsers(d.users); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return users;
    return users.filter((u) => u.name.toLowerCase().includes(s) || u.headline.toLowerCase().includes(s) || u.slug.includes(s));
  }, [users, q]);

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest/95 backdrop-blur border-b border-light-outline-variant">
        <div className="max-w-6xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-lg">
          <button type="button" onClick={() => onNavigate('/')} className="flex items-center gap-gutter-sm cursor-pointer">
            <img src="/favicon.svg" alt="logo of DynaFolio" aria-hidden="true" className="w-9 h-9 rounded-lg" />
            <div className="text-left">
              <p className="font-headline text-title-md leading-none">Portfolio Platform</p>
              <p className="font-mono text-[11px] text-light-on-surface-variant tracking-[0.08em] uppercase mt-1">Directory</p>
            </div>
          </button>
          <div className="flex items-center gap-gutter-sm">
            <button type="button" onClick={() => onNavigate('/')} className="hidden sm:inline-flex px-gutter-md py-2.5 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors font-body text-label-lg cursor-pointer">Home</button>
            <button type="button" onClick={() => onNavigate(session ? '/account' : '/signup')} className="px-gutter-md py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors font-body text-label-lg cursor-pointer">
              {session ? 'My account' : 'Create portfolio'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-light-outline-variant bg-light-surface-container-low">
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <div className="absolute -top-20 right-0 w-80 h-80 rounded-full bg-light-primary/5 blur-3xl" />
          </div>
          <div className="relative max-w-6xl mx-auto px-gutter-lg py-14 md:py-20">
            <p className="font-mono text-label-md text-light-primary uppercase tracking-[0.12em] mb-gutter-sm">Community</p>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-end">
              <div className="lg:col-span-7">
                <h1 className="font-headline text-display-lg text-light-on-surface leading-[0.95] mb-gutter-md">Explore portfolios.</h1>
                <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose">Discover how community members present their projects, skills, and stories. Each profile has its own dedicated public page.</p>
              </div>
              <div className="lg:col-span-5">
                <label className="block">
                  <span className="sr-only">Search portfolios</span>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-light-on-surface-variant">search</span>
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, headline, or slug..." className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary/30" />
                  </div>
                </label>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-sm">{loading ? 'Loading portfolios...' : `${filtered.length} portfolio${filtered.length === 1 ? '' : 's'} found`}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="py-12 md:py-16">
          <div className="max-w-6xl mx-auto px-gutter-lg">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                {[1,2,3,4,5,6].map((i) => <div key={i} className="h-52 rounded-xl border border-light-outline-variant bg-light-surface-container-low animate-pulse" />)}
              </div>
            ) : filtered.length === 0 ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center max-w-2xl mx-auto">
                <span className="material-symbols-outlined text-4xl text-light-on-surface-variant mb-gutter-md">search_off</span>
                <h2 className="font-headline text-title-lg text-light-on-surface">No portfolios found</h2>
                <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-sm mb-gutter-lg">
                  {q ? 'Try a different search term, or clear your search to see all portfolios.' : 'Be the first to create and publish a portfolio in the community.'}
                </p>
                {q ? (
                  <button type="button" onClick={() => setQ('')} className="px-gutter-lg py-2.5 rounded border border-light-outline-variant font-body text-label-lg cursor-pointer hover:bg-light-surface-container-low">Clear search</button>
                ) : (
                  <button type="button" onClick={() => onNavigate('/signup')} className="px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer">Create portfolio</button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                {filtered.map((u) => (
                  <article key={u.slug} className="group bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col hover:border-light-primary/50 hover:shadow-sm transition-all">
                    <div className="flex items-start gap-gutter-md mb-gutter-md">
                      <div className="w-12 h-12 rounded-full bg-light-primary/10 text-light-primary flex items-center justify-center font-headline text-title-md shrink-0">
                        {(u.name || 'U').slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-headline text-title-lg text-light-on-surface truncate">{u.name}</h2>
                        <p className="font-mono text-[11px] text-light-on-surface-variant truncate">/u/{u.slug}</p>
                      </div>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant line-clamp-3 min-h-[4.5rem] flex-1">
                      {u.headline || 'This member has created a portfolio space. Open it to see their published work and profile.'}
                    </p>
                    <div className="mt-gutter-lg pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Public portfolio</span>
                      <button type="button" onClick={() => onNavigate(`/u/${u.slug}`)} className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer hover:bg-light-primary-container transition-colors">
                        View <span className="material-symbols-outlined text-body-md group-hover:translate-x-0.5 transition-transform">arrow_forward</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-light-outline-variant bg-light-surface-container-lowest">
        <div className="max-w-6xl mx-auto px-gutter-lg py-gutter-xl flex flex-col md:flex-row items-center justify-between gap-gutter-md">
          <p className="font-body text-body-sm text-light-on-surface-variant">Discover and share community portfolios.</p>
          <div className="flex items-center gap-gutter-lg">
            <button type="button" onClick={() => onNavigate('/')} className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer">Home</button>
            <button type="button" onClick={() => onNavigate(session ? '/account' : '/signup')} className="font-body text-body-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer">{session ? 'My account' : 'Create portfolio'}</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
