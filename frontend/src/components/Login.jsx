import { useState } from 'react';
import { useAuth } from '../context/useAuth';
import RevealableInput from './RevealableInput';

function Login({ onNavigate, isOfficerPortal = false }) {
  const { login, logout, authNotice, clearAuthNotice } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    clearAuthNotice();

    if (!identifier.trim() || !password) {
      setError('Please enter both your username or email and password.');
      return;
    }

    setLoading(true);
    try {
      const profile = await login(identifier, password);
      const userIsOfficer = Boolean(
        profile?.is_officer || profile?.role === 'officer' || profile?.user_type === 'officer'
      );

      if (isOfficerPortal && !userIsOfficer) {
        await logout('');
        setError(
          'This account is a Resident account. Please sign in with an Officer account or use Resident Login.'
        );
        return;
      }

      onNavigate(userIsOfficer ? '/officer' : '/issues');
    } catch (err) {
      setError(err.message || 'Invalid credentials. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        {isOfficerPortal && (
          <div className="officer-portal-pill">Municipal Officer Portal</div>
        )}
        <h2>{isOfficerPortal ? 'Officer Login' : 'Welcome Back'}</h2>
        <p>
          {isOfficerPortal
            ? 'Sign in with your assigned municipal officer credentials'
            : 'Sign in to your CivicTrack account'}
        </p>

        {authNotice && (
          <div className="alert alert-info" role="status">
            {authNotice}
          </div>
        )}

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <RevealableInput
            id="login-identifier"
            label="Username or Email"
            fieldName="username or email"
            defaultVisible={true}
            placeholder={
              isOfficerPortal ? 'Enter officer username or email' : 'Enter your username or email'
            }
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            autoComplete="username"
            disabled={loading}
            required
          />

          <RevealableInput
            id="login-password"
            label="Password"
            fieldName="password"
            defaultVisible={false}
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            disabled={loading}
            required
          />

          <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
            {loading
              ? 'Signing in...'
              : isOfficerPortal
                ? 'Login as Officer'
                : 'Login'}
          </button>
        </form>

        <p className="auth-switch">
          {isOfficerPortal ? (
            <>
              Are you a citizen resident?
              <button
                type="button"
                className="text-link-btn"
                onClick={() => onNavigate('/login')}
              >
                Resident Login
              </button>
            </>
          ) : (
            <>
              Municipal officer?
              <button
                type="button"
                className="text-link-btn"
                onClick={() => onNavigate('/officer-login')}
              >
                Officer Login
              </button>
            </>
          )}
        </p>

        {!isOfficerPortal && (
          <p className="auth-switch">
            Don&apos;t have an account?
            <button
              type="button"
              className="text-link-btn"
              onClick={() => onNavigate('/register')}
            >
              Register
            </button>
          </p>
        )}

        <button
          type="button"
          className="back-home text-link-btn"
          onClick={() => onNavigate('/')}
        >
          Back to Home
        </button>
      </div>
    </div>
  );
}

export default Login;
