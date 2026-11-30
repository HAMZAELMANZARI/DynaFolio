import { useCallback, useEffect, useState } from 'react';
import { getStoredSession, verifyAdminSession } from './lib/api';
import { AdminDashboard } from './pages/AdminDashboard';
import { AdminLogin } from './pages/AdminLogin';
import { PublicPortfolio } from './pages/PublicPortfolio';

function normalizePath(pathname: string): string {
  if (pathname.startsWith('/admin/login')) return '/admin/login';
  if (pathname.startsWith('/admin')) return '/admin';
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
    if (route === '/admin/login') {
      document.title = 'Admin Login — Ehtshamul Portfolio';
    } else if (route === '/admin') {
      document.title = 'Admin Content Dashboard — Ehtshamul Portfolio';
    } else {
      document.title = 'Ehtshamul — Full Stack MERN Developer';
    }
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

  return <PublicPortfolio onNavigate={navigate} />;
}
