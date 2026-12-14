import { useAuth } from '../context/useAuth';

function Footer({ onNavigate }) {
  const { isAuthenticated, isOfficer } = useAuth();

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <strong className="footer-brand">CivicTrack</strong>
          <p className="footer-tagline">
            Public Civic Issue Reporting &amp; Transparent Grievance Tracking Portal
          </p>
        </div>

        <div className="footer-links">
          <button type="button" onClick={() => onNavigate('/')}>
            Home
          </button>
          <button type="button" onClick={() => onNavigate('/issues')}>
            Public Issues
          </button>
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => onNavigate(isOfficer ? '/officer' : '/dashboard')}
            >
              {isOfficer ? 'Officer Queue' : 'Dashboard'}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onNavigate('/login')}>
                Resident Login
              </button>
              <button type="button" onClick={() => onNavigate('/officer-login')}>
                Officer Login
              </button>
              <button type="button" onClick={() => onNavigate('/register')}>
                Register
              </button>
            </>
          )}
        </div>
      </div>
    </footer>
  );
}

export default Footer;
