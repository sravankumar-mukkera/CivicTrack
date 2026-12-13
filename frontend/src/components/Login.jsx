import { useState } from 'react';
import { useAuth } from '../context/useAuth';
import RevealableInput from './RevealableInput';

function Login({ onNavigate }) {
  const { login, authNotice, clearAuthNotice } = useAuth();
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
      onNavigate(profile?.role === 'officer' ? '/officer' : '/dashboard');
    } catch (err) {
      setError(err.message || 'Invalid credentials. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Welcome Back</h2>
        <p>Sign in to your CivicTrack account</p>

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
            placeholder="Enter your username or email"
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
            {loading ? 'Signing in...' : 'Login'}
          </button>
        </form>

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
