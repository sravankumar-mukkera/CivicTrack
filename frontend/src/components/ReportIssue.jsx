import { useEffect, useState } from 'react';
import { issuesApi } from '../api/api';
import { ISSUE_CATEGORIES } from '../constants/issues';
import { useAuth } from '../context/useAuth';
import AreaFields from './AreaFields';

function ReportIssue({ onNavigate }) {
  const { user } = useAuth();
  const [locations, setLocations] = useState({
    countries: [],
    states: [],
    cities: [],
    wards: [],
  });
  const [formData, setFormData] = useState({
    title: '',
    category: 'Roads',
    country: user?.country || '',
    state: user?.state || '',
    city: user?.city || '',
    ward: user?.ward || '',
    description: '',
    imageUrl: '',
    distance_km: '1.00',
    severity: '3.0',
    is_sensitive: false,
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

    setLoading(true);
    try {
      const payload = {
        title: formData.title.trim(),
        category: formData.category,
        country: formData.country.trim(),
        state: formData.state.trim(),
        city: formData.city.trim(),
        ward: formData.ward.trim(),
        location: formData.ward.trim() || formData.city.trim(),
        description: formData.description.trim(),
        severity: Number(formData.severity) || 3.0,
        distance_km: Number(formData.distance_km || 0).toFixed(2),
        is_sensitive: formData.is_sensitive,
      };
      if (formData.imageUrl.trim()) {
        payload.imageUrl = formData.imageUrl.trim();
      }

      const created = await issuesApi.create(payload);
      onNavigate(`/issues/${created.id}`);
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors);
      } else {
        setError(err.message || 'Failed to submit issue report.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="page-container narrow-container">
      <div className="page-header">
        <div>
          <h1>Report a Civic Issue</h1>
          <p className="page-subtitle">
            Reports are routed automatically to the local officers assigned to the selected area.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => onNavigate('/issues')}
        >
          Back to Issues
        </button>
      </div>

      <section className="panel-card">
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack-form" noValidate>
          <div className="form-group">
            <label htmlFor="issue-title">Issue Title</label>
            <input
              id="issue-title"
              type="text"
              maxLength={200}
              placeholder="e.g., Deep pothole near bus stop"
              value={formData.title}
              onChange={handleChange('title')}
              disabled={loading}
              required
            />
            {fieldErrors.title && (
              <span className="field-error" role="alert">{fieldErrors.title}</span>
            )}
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label htmlFor="issue-category">Category</label>
              <select
                id="issue-category"
                value={formData.category}
                onChange={handleChange('category')}
                disabled={loading}
              >
                {ISSUE_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <span className="field-error" role="alert">{fieldErrors.category}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="issue-severity">Severity (1.0 - 5.0)</label>
              <input
                id="issue-severity"
                type="number"
                min="1"
                max="5"
                step="0.1"
                value={formData.severity}
                onChange={handleChange('severity')}
                disabled={loading}
              />
              {fieldErrors.severity && (
                <span className="field-error" role="alert">{fieldErrors.severity}</span>
              )}
            </div>
          </div>

          <AreaFields
            idPrefix="issue"
            locations={locations}
            values={formData}
            onFieldChange={handleAreaChange}
            disabled={loading}
            required
            fieldErrors={fieldErrors}
          />

          <div className="form-row-2">
            <div className="form-group">
              <label htmlFor="issue-distance">Distance (km)</label>
              <input
                id="issue-distance"
                type="number"
                min="0"
                max="500"
                step="0.1"
                value={formData.distance_km}
                onChange={handleChange('distance_km')}
                disabled={loading}
              />
              {fieldErrors.distance_km && (
                <span className="field-error" role="alert">{fieldErrors.distance_km}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="issue-image-url">Photo URL (Optional)</label>
              <input
                id="issue-image-url"
                type="url"
                placeholder="https://example.com/issue-photo.jpg"
                value={formData.imageUrl}
                onChange={handleChange('imageUrl')}
                disabled={loading}
              />
              {(fieldErrors.imageUrl || fieldErrors.image_url) && (
                <span className="field-error" role="alert">
                  {fieldErrors.imageUrl || fieldErrors.image_url}
                </span>
              )}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="issue-description">Description (Optional)</label>
            <textarea
              id="issue-description"
              rows={4}
              placeholder="Describe the issue and any safety hazards..."
              value={formData.description}
              onChange={handleChange('description')}
              disabled={loading}
            />
            {fieldErrors.description && (
              <span className="field-error" role="alert">{fieldErrors.description}</span>
            )}
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={formData.is_sensitive}
              onChange={handleChange('is_sensitive')}
              disabled={loading}
            />
            <span>
              Flag as sensitive (hidden from unauthenticated visitors)
            </span>
          </label>

          <div className="form-actions">
            <button
              type="button"
              className="btn btn-outline"
              disabled={loading}
              onClick={() => onNavigate('/issues')}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Submitting Report...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

export default ReportIssue;
