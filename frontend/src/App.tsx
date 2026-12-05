import { useCallback, useEffect, useState } from 'react';
import { getStoredSession, verifyAdminSession } from './lib/api';
import { AdminDashboard } from './pages/AdminDashboard';
import { AdminLogin } from './pages/AdminLogin';
import { HomePage } from './pages/HomePage';
import { PortfolioDirectory } from './pages/PortfolioDirectory';
import { PublicPortfolio } from './pages/PublicPortfolio';
import { UserAccount } from './pages/UserAccount';

function normalizePath(pathname: string): string {
  if (pathname.startsWith('/admin/login')) return '/admin/login';
  if (pathname.startsWith('/admin')) return '/admin';
  if (pathname.startsWith('/signup')) return '/signup';
  if (pathname.startsWith('/login')) return '/login';
  if (pathname.startsWith('/account')) return '/account';
  if (pathname.startsWith('/portfolios')) return '/portfolios';
  if (pathname.startsWith('/u/')) return pathname.replace(/\/+$/, '') || '/';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<string>(() => normalizePath(window.location.pathname));
  const [checkingAuth, setCheckingAuth] = useState<boolean>(
    () => normalizePath(window.location.pathname) === '/admin',
  );

  const navigate = useCallback((targetPath: string) => {
    const normalized = normalizePath(targetPath);
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setRoute(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (route === '/admin/login') document.title = 'Admin Login — Portfolio Platform';
    else if (route === '/signup') document.title = 'Create Account — Portfolio Platform';
    else if (route === '/login' || route === '/account') document.title = 'My Account — Portfolio Platform';
    else if (route === '/admin') document.title = 'Admin Dashboard — Portfolio Platform';
    else if (route === '/portfolios') document.title = 'Portfolios — Portfolio Platform';
    else if (route.startsWith('/u/')) document.title = 'Portfolio — Portfolio Platform';
    else document.title = 'Portfolio Platform — Build, Publish, Share';
  }, [route]);

  useEffect(() => {
    if (route === '/admin') {
      const session = getStoredSession();
      if (!session) {
        navigate('/admin/login');
        return;
      }
      setCheckingAuth(true);
      verifyAdminSession()
        .then((valid) => {
          if (!valid) {
            navigate('/admin/login');
          }
        })
        .finally(() => {
          setCheckingAuth(false);
        });
    } else if (route === '/admin/login') {
      setCheckingAuth(false);
    }
  }, [route, navigate]);

  if (route === '/admin/login') {
    return <AdminLogin onNavigate={navigate} />;
  }

  if (route === '/login' || route === '/signup' || route === '/account') {
    return (
      <UserAccount
        onNavigate={navigate}
        initialMode={route === '/signup' ? 'signup' : 'login'}
      />
    );
  }

  if (route === '/admin') {
    if (checkingAuth) {
      return (
        <div className="min-h-screen bg-light-surface flex items-center justify-center font-body text-body-md text-light-on-surface-variant">
          Verifying admin session...
        </div>
      );
    }
    return <AdminDashboard onNavigate={navigate} />;
  }

  if (route === '/portfolios') {
    return <PortfolioDirectory onNavigate={navigate} />;
  }

  if (route.startsWith('/u/')) {
    const userSlug = route.slice(3).split('/')[0];
    return <PublicPortfolio onNavigate={navigate} userSlug={userSlug} />;
  }

  return <HomePage onNavigate={navigate} />;
}
