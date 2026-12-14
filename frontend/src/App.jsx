import { useCallback, useEffect, useState } from 'react';
import './App.css';
import Footer from './components/Footer';
import HomePage from './components/HomePage';
import IssueDetails from './components/IssueDetails';
import Login from './components/Login';
import MyReports from './components/MyReports';
import Navbar from './components/Navbar';
import OfficerDashboard from './components/OfficerDashboard';
import OfficerQueue from './components/OfficerQueue';
import Profile from './components/Profile';
import Register from './components/Register';
import ReportIssue from './components/ReportIssue';
import ResidentDashboard from './components/ResidentDashboard';
import { useAuth } from './context/useAuth';

function getCurrentLocation() {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

function App() {
  const { isAuthenticated, isOfficer, isUserLoaded, setAuthNotice } = useAuth();
  const [location, setLocation] = useState(getCurrentLocation);

  const navigate = useCallback((targetPath) => {
    const url = new URL(targetPath, window.location.origin);
    if (
      url.pathname !== window.location.pathname ||
      url.search !== window.location.search
    ) {
      window.history.pushState({}, '', `${url.pathname}${url.search}`);
    }
    setLocation({ pathname: url.pathname, search: url.search });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocation(getCurrentLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const { pathname, search } = location;

  const protectedPaths = [
    '/dashboard',
    '/report',
    '/my-reports',
    '/profile',
    '/officer',
    '/officer/queue',
  ];

  const effectivePath =
    isUserLoaded &&
    isAuthenticated &&
    (pathname === '/login' || pathname === '/officer-login' || pathname === '/register')
      ? isOfficer
        ? '/officer'
        : '/issues'
      : isUserLoaded && !isAuthenticated && protectedPaths.includes(pathname)
        ? '/login'
        : pathname;

  useEffect(() => {
    if (!isUserLoaded) return;
    if (effectivePath !== pathname) {
      window.history.replaceState({}, '', effectivePath);
      if (!isAuthenticated) {
        setAuthNotice('Please log in to continue.');
      }
    }
  }, [isUserLoaded, effectivePath, pathname, isAuthenticated, setAuthNotice]);

  if (!isUserLoaded) {
    return (
      <div className="app-shell">
        <div className="loading-state full-screen-loading" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading your CivicTrack profile...</p>
        </div>
      </div>
    );
  }

  const issueMatch = effectivePath.match(/^\/issues\/(\d+)\/?$/);
  const queryParams = new URLSearchParams(search);

  let content;

  if (effectivePath === '/' || effectivePath === '') {
    content = <HomePage onNavigate={navigate} />;
  } else if (effectivePath === '/login') {
    content = <Login onNavigate={navigate} />;
  } else if (effectivePath === '/officer-login') {
    content = <Login onNavigate={navigate} isOfficerPortal />;
  } else if (effectivePath === '/register') {
    content = <Register onNavigate={navigate} />;
  } else if (effectivePath === '/issues' || effectivePath === '/dashboard') {
    content = <ResidentDashboard onNavigate={navigate} isPublicView={!isAuthenticated} />;
  } else if (issueMatch) {
    content = (
      <IssueDetails
        issueId={Number(issueMatch[1])}
        initialEdit={queryParams.get('edit') === '1'}
        onNavigate={navigate}
      />
    );
  } else if (effectivePath === '/report') {
    content = <ReportIssue onNavigate={navigate} />;
  } else if (effectivePath === '/my-reports') {
    content = <MyReports onNavigate={navigate} />;
  } else if (effectivePath === '/profile') {
    content = <Profile onNavigate={navigate} />;
  } else if (effectivePath === '/officer' || effectivePath === '/officer/queue') {
    if (!isOfficer) {
      content = (
        <main className="page-container narrow-container">
          <section className="panel-card access-denied">
            <h1>Access Restricted</h1>
            <p>
              This area is restricted to municipal officers. Your current account
              has the Resident role.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/issues')}
            >
              Return to Issues
            </button>
          </section>
        </main>
      );
    } else if (effectivePath === '/officer/queue') {
      content = <OfficerQueue onNavigate={navigate} />;
    } else {
      content = <OfficerDashboard onNavigate={navigate} />;
    }
  } else {
    content = (
      <main className="page-container narrow-container">
        <section className="panel-card access-denied">
          <h1>404 — Page Not Found</h1>
          <p>The page you requested could not be found.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/issues')}
          >
            Browse Public Issues
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <Navbar currentPath={effectivePath} onNavigate={navigate} />
      <div className="app-main">{content}</div>
      <Footer onNavigate={navigate} />
    </div>
  );
}

export default App;
