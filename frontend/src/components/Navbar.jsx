import { useState } from 'react';
import { useAuth } from '../context/useAuth';

function Navbar({ currentPath, onNavigate }) {
  const { user, isAuthenticated, isOfficer, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const navigateTo = (path) => {
    setMenuOpen(false);
    onNavigate(path);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout('You have been logged out.');
    onNavigate('/login');
  };

  const navClass = (path) =>
    `nav-link-btn ${currentPath === path ? 'active' : ''}`;

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <button
          type="button"
          className="brand-btn"
          onClick={() => navigateTo('/')}
        >
          <span className="brand-mark" aria-hidden="true">CT</span>
          <span className="brand-text">CivicTrack</span>
        </button>

        <button
          type="button"
          className="nav-toggle"
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav className={`nav-links ${menuOpen ? 'open' : ''}`} aria-label="Main navigation">
          {!isAuthenticated ? (
            <>
              <button
                type="button"
                className={navClass('/')}
                onClick={() => navigateTo('/')}
              >
                Home
              </button>
              <button
                type="button"
                className={navClass('/issues')}
                onClick={() => navigateTo('/issues')}
              >
                All Issues
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => navigateTo('/login')}
              >
                Resident Login
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigateTo('/officer-login')}
              >
                Officer Login
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigateTo('/register')}
              >
                Register
              </button>
            </>
          ) : (
            <>
              {isOfficer ? (
                <>
                  <button
                    type="button"
                    className={navClass('/officer')}
                    onClick={() => navigateTo('/officer')}
                  >
                    Officer Dashboard
                  </button>
                  <button
                    type="button"
                    className={navClass('/officer/queue')}
                    onClick={() => navigateTo('/officer/queue')}
                  >
                    Triage Queue
                  </button>
                  <button
                    type="button"
                    className={navClass('/issues')}
                    onClick={() => navigateTo('/issues')}
                  >
                    All Issues
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={navClass('/issues')}
                    onClick={() => navigateTo('/issues')}
                  >
                    All Issues
                  </button>
                  <button
                    type="button"
                    className={navClass('/report')}
                    onClick={() => navigateTo('/report')}
                  >
                    Report Issue
                  </button>
                  <button
                    type="button"
                    className={navClass('/my-reports')}
                    onClick={() => navigateTo('/my-reports')}
                  >
                    My Reports
                  </button>
                </>
              )}

              <div className="nav-user-group">
                <button
                  type="button"
                  className={`user-pill user-pill-btn ${currentPath === '/profile' ? 'active' : ''}`}
                  onClick={() => navigateTo('/profile')}
                  title="Open My Account"
                >
                  <strong>{user?.username}</strong>
                  <span className={`role-tag role-${user?.role}`}>
                    {isOfficer
                      ? `Officer${user?.department ? ` · ${user.department}` : ''}`
                      : 'Resident'}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </div>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export default Navbar;
