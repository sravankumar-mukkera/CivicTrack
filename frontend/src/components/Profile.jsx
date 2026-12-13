import { useAuth } from '../context/useAuth';

function Profile({ onNavigate }) {
  const { user, isOfficer, logout } = useAuth();

  if (!user) return null;

  const handleLogout = async () => {
    await logout('You have been logged out.');
    onNavigate('/login');
  };

  return (
    <main className="page-container narrow-container">
      <div className="page-header">
        <div>
          <h1>My Account</h1>
          <p className="page-subtitle">
            Verified profile details fetched directly from the CivicTrack server.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => onNavigate(isOfficer ? '/officer' : '/issues')}
        >
          {isOfficer ? 'Go to Officer Dashboard' : 'Browse Issues'}
        </button>
      </div>

      <section className="panel-card">
        <dl className="detail-meta-grid">
          <div>
            <dt>Username</dt>
            <dd>{user.username}</dd>
          </div>
          <div>
            <dt>Account Type</dt>
            <dd>{user.user_type || user.role}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{user.email || 'Not set'}</dd>
          </div>
          <div>
            <dt>Full Name</dt>
            <dd>
              {[user.first_name, user.last_name].filter(Boolean).join(' ') || 'Not set'}
            </dd>
          </div>
          <div>
            <dt>Ward</dt>
            <dd>{user.ward || 'Not specified'}</dd>
          </div>
          <div>
            <dt>City / State / Country</dt>
            <dd>
              {[user.city, user.state, user.country].filter(Boolean).join(', ') || 'Not specified'}
            </dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{user.department || 'N/A'}</dd>
          </div>
        </dl>

        <div className="owner-actions-bar">
          {!isOfficer && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => onNavigate('/my-reports')}
            >
              View My Reports
            </button>
          )}
          <button type="button" className="btn btn-danger-outline" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </section>
    </main>
  );
}

export default Profile;
