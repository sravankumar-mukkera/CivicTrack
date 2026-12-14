import { useEffect, useState } from 'react';
import { issuesApi } from '../api/api';
import { useAuth } from '../context/useAuth';
import AreaFields from './AreaFields';
import RevealableInput from './RevealableInput';
import WardField from './WardField';

const DEPARTMENT_OPTIONS = [
  'Public Works',
  'Roads',
  'Sanitation',
  'Street Lighting',
  'Drainage',
  'Water Supply',
];

function Register({ onNavigate }) {
  const { register, setAuthNotice } = useAuth();
  const [locations, setLocations] = useState({
    countries: [],
    states: [],
    cities: [],
    wards: [],
  });
  const [formData, setFormData] = useState({
    username: '',
    first_name: '',
    last_name: '',
    email: '',
    country: '',
    state: '',
    city: '',
    ward: '',
    register_as_officer: false,
    officer_code: '',
    department: '',
    password: '',
    confirmPassword: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    let active = true;
    issuesApi
      .getLocations()
      .then((data) => {
        if (active && data) {
          setLocations(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (field) => (event) => {
    const value =
      event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setFormData((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleAreaChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    if (formData.password.length < 8) {
      setFieldErrors({ password: 'Password must be at least 8 characters long.' });
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setFieldErrors({ confirmPassword: 'Passwords do not match.' });
      return;
    }

    if (formData.register_as_officer) {
      const clientErrs = {};
      if (!formData.officer_code.trim()) {
        clientErrs.officer_code = 'Officer secret code is required.';
      }
      if (!formData.department.trim()) {
        clientErrs.department = 'Department is required for officers.';
      }
      if (Object.keys(clientErrs).length > 0) {
        setFieldErrors(clientErrs);
        return;
      }
    }

    setLoading(true);
    try {
      const payload = {
        username: formData.username.trim(),
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        email: formData.email.trim(),
        country: formData.country.trim(),
        state: formData.state.trim(),
        city: formData.city.trim(),
        ward: formData.ward.trim(),
        password: formData.password,
      };

      if (formData.register_as_officer) {
        payload.register_as_officer = true;
        payload.officer_code = formData.officer_code.trim();
        payload.department = formData.department.trim();
      }

      await register(payload);
      if (formData.register_as_officer) {
        setAuthNotice('Officer account created! Please log in through the Officer Portal.');
        onNavigate('/officer-login');
      } else {
        setAuthNotice('Account created! Please log in with your credentials.');
        onNavigate('/login');
      }
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors);
      } else {
        setError(err.message || 'Unable to register. Please check your details.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Create Account</h2>
        <p>Join CivicTrack as a resident or authorized municipal officer</p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <RevealableInput
            id="reg-username"
            label="Username"
            fieldName="username"
            defaultVisible={true}
            placeholder="Choose a unique username"
            value={formData.username}
            onChange={handleChange('username')}
            error={fieldErrors.username}
            autoComplete="username"
            disabled={loading}
            required
          />

          <div className="form-row-2">
            <div className="form-group">
              <label htmlFor="reg-first-name">First Name</label>
              <input
                id="reg-first-name"
                type="text"
                placeholder="First name"
                value={formData.first_name}
                onChange={handleChange('first_name')}
                autoComplete="given-name"
                disabled={loading}
              />
              {fieldErrors.first_name && (
                <span className="field-error" role="alert">{fieldErrors.first_name}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="reg-last-name">Last Name</label>
              <input
                id="reg-last-name"
                type="text"
                placeholder="Last name"
                value={formData.last_name}
                onChange={handleChange('last_name')}
                autoComplete="family-name"
                disabled={loading}
              />
              {fieldErrors.last_name && (
                <span className="field-error" role="alert">{fieldErrors.last_name}</span>
              )}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-email">Email Address (Optional)</label>
            <input
              id="reg-email"
              type="email"
              placeholder="Enter your email"
              value={formData.email}
              onChange={handleChange('email')}
              autoComplete="email"
              disabled={loading}
            />
            {fieldErrors.email && (
              <span className="field-error" role="alert">{fieldErrors.email}</span>
            )}
          </div>

          <div className="officer-signup-box">
            <label className="checkbox-row officer-signup-toggle">
              <input
                type="checkbox"
                checked={formData.register_as_officer}
                onChange={handleChange('register_as_officer')}
                disabled={loading}
              />
              <span>Registering as a Municipal Officer? (Requires secret code)</span>
            </label>

            {formData.register_as_officer && (
              <div className="officer-signup-fields">
                <RevealableInput
                  id="reg-officer-code"
                  label="Officer Secret Code"
                  fieldName="officer secret code"
                  defaultVisible={false}
                  placeholder="Enter officer invite code"
                  value={formData.officer_code}
                  onChange={handleChange('officer_code')}
                  error={fieldErrors.officer_code}
                  disabled={loading}
                  required
                />

                <WardField
                  id="reg-department"
                  label="Department"
                  options={DEPARTMENT_OPTIONS}
                  value={formData.department}
                  onChange={(val) => handleAreaChange('department', val)}
                  disabled={loading}
                  required
                  emptyLabel="Select department"
                  manualPlaceholder="Type department name"
                  error={fieldErrors.department}
                />

                <p className="muted-text officer-area-hint">
                  Area fields below set which Ward / City / State / Country issues you manage.
                </p>
              </div>
            )}
          </div>

          <AreaFields
            idPrefix="reg"
            locations={locations}
            values={formData}
            onFieldChange={handleAreaChange}
            disabled={loading}
            optionalSuffix={formData.register_as_officer ? '' : ' (Optional)'}
            fieldErrors={fieldErrors}
          />

          <RevealableInput
            id="reg-password"
            label="Password"
            fieldName="password"
            defaultVisible={false}
            placeholder="At least 8 characters"
            value={formData.password}
            onChange={handleChange('password')}
            error={fieldErrors.password}
            autoComplete="new-password"
            disabled={loading}
            minLength={8}
            required
          />

          <RevealableInput
            id="reg-confirm-password"
            label="Confirm Password"
            fieldName="confirm password"
            defaultVisible={false}
            placeholder="Confirm your password"
            value={formData.confirmPassword}
            onChange={handleChange('confirmPassword')}
            error={fieldErrors.confirmPassword}
            autoComplete="new-password"
            disabled={loading}
            minLength={8}
            required
          />

          <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
            {loading
              ? 'Creating account...'
              : formData.register_as_officer
                ? 'Register as Officer'
                : 'Register'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account?
          <button
            type="button"
            className="text-link-btn"
            onClick={() => onNavigate(formData.register_as_officer ? '/officer-login' : '/login')}
          >
            Login
          </button>
        </p>

        <button
          type="button"
          className="back-home text-link-btn"
          onClick={() => onNavigate('/issues')}
        >
          Browse Public Issues
        </button>
      </div>
    </div>
  );
}

export default Register;
