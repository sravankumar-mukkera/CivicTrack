import { useEffect, useState } from 'react';
import { issuesApi } from '../api/api';
import { CATEGORY_LABELS, ISSUE_CATEGORIES } from '../constants/issues';
import { useAuth } from '../context/useAuth';
import { StatusBadge } from './StatusBadge';

const CATEGORY_HINTS = {
  Roads: 'Road damage, potholes & uneven surfaces',
  Sanitation: 'Overflowing bins & waste collection delays',
  'Street Lighting': 'Dark streets & broken civic lighting',
  Drainage: 'Blocked drains & waterlogging hazards',
  'Water Supply': 'Pipeline leaks & water supply disruption',
  Other: 'Parks, signage & other municipal concerns',
};

function HomePage({ onNavigate }) {
  const { isAuthenticated, isOfficer } = useAuth();
  const [recentIssues, setRecentIssues] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    resolved: 0,
  });

  useEffect(() => {
    let active = true;
    async function loadPublicPulse() {
      try {
        const data = await issuesApi.list({ page_size: 20 });
        if (!active) return;
        const list = Array.isArray(data) ? data : data?.results || [];
        const totalCount = Array.isArray(data) ? data.length : data?.count ?? list.length;
        const visible = list.filter((item) => item.status !== 'withdrawn');
        setSummary({
          total: totalCount,
          active: visible.filter((item) =>
            ['reported', 'verified', 'in_progress'].includes(item.status)
          ).length,
          resolved: visible.filter((item) => item.status === 'resolved').length,
        });
        setRecentIssues(visible.slice(0, 3));
      } catch {
        // Keep graceful fallback when backend is unreachable on initial load
      }
    }
    loadPublicPulse();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main>
      <section className="hero">
        <div className="hero-layout">
          <div className="hero-content">
            <span className="hero-badge">
              <span>Digital Public Civic Portal · Citizen &amp; Municipal Connect</span>
            </span>

            <h1>Empowering Citizens. Building Better Cities Together.</h1>

            <p className="hero-lead">
              Report local infrastructure issues in seconds, follow verified officer
              updates in real time, and bring transparent accountability to every ward
              and neighborhood.
            </p>

            <div className="hero-buttons">
              {isAuthenticated ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={() => onNavigate(isOfficer ? '/officer' : '/dashboard')}
                  >
                    {isOfficer ? 'Open Officer Dashboard' : 'Open Resident Dashboard'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-lg"
                    onClick={() => onNavigate('/report')}
                  >
                    + Report an Issue
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={() => onNavigate('/register')}
                  >
                    Get Started — Report an Issue
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-lg"
                    onClick={() => onNavigate('/issues')}
                  >
                    Browse Public Issues
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-lg"
                    onClick={() => onNavigate('/officer-login')}
                  >
                    Officer Login
                  </button>
                </>
              )}
            </div>

            <div className="hero-trust-row">
              <span>100% Transparent Tracking</span>
              <span>Community Upvoting</span>
              <span>Department Accountability</span>
            </div>
          </div>

          <aside className="hero-pulse-card" aria-label="Live civic transparency summary">
            <div className="pulse-header">
              <span className="pulse-dot" aria-hidden="true" />
              <strong>Live Civic Pulse</strong>
            </div>

            <div className="pulse-metrics">
              <div className="pulse-metric metric-saffron">
                <span>Public Reports</span>
                <strong>{summary.total}</strong>
              </div>
              <div className="pulse-metric metric-navy">
                <span>In Action</span>
                <strong>{summary.active}</strong>
              </div>
              <div className="pulse-metric metric-green">
                <span>Resolved</span>
                <strong>{summary.resolved}</strong>
              </div>
            </div>

            <div className="pulse-workflow">
              <span className="workflow-step">Reported</span>
              <span aria-hidden="true">&rarr;</span>
              <span className="workflow-step">Verified</span>
              <span aria-hidden="true">&rarr;</span>
              <span className="workflow-step">In Progress</span>
              <span aria-hidden="true">&rarr;</span>
              <span className="workflow-step step-done">Resolved</span>
            </div>

            <div className="pulse-recent">
              <div className="pulse-recent-title">Latest Public Reports</div>
              {recentIssues.length === 0 ? (
                <p className="muted-text">
                  Public reports appear here as citizens submit civic issues.
                </p>
              ) : (
                <ul className="pulse-list">
                  {recentIssues.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="pulse-item-btn"
                        onClick={() => onNavigate(`/issues/${item.id}`)}
                      >
                        <div>
                          <strong>{item.title}</strong>
                          <span>
                            {CATEGORY_LABELS[item.category] || item.category} · {item.location}
                          </span>
                        </div>
                        <StatusBadge status={item.status} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </section>

      <section className="about" id="about">
        <div className="page-container">
          <div className="section-heading">
            <span className="section-eyebrow">Simple 3-Step Process</span>
            <h2>How CivicTrack Works</h2>
            <p className="about-lead">
              A clear, verifiable journey from citizen complaint to municipal resolution.
            </p>
          </div>

          <div className="feature-grid">
            <div className="feature-card">
              <span className="step-num step-saffron">01</span>
              <h3>Report Civic Issues</h3>
              <p>
                Submit potholes, garbage, streetlight, drainage, or water supply
                complaints with exact location details and optional photo links.
              </p>
            </div>
            <div className="feature-card">
              <span className="step-num step-navy">02</span>
              <h3>Track &amp; Upvote Together</h3>
              <p>
                Residents monitor status updates and upvote urgent neighborhood
                problems so high-impact issues rise to the top.
              </p>
            </div>
            <div className="feature-card">
              <span className="step-num step-green">03</span>
              <h3>Verified Officer Action</h3>
              <p>
                Municipal officers verify reports, set priority and department,
                dispatch crews, and publish transparent resolution notes.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="categories-section">
        <div className="page-container">
          <div className="section-heading">
            <span className="section-eyebrow">Public Services Covered</span>
            <h2>What Citizens Can Report</h2>
          </div>

          <div className="category-showcase-grid">
            {ISSUE_CATEGORIES.map((cat) => (
              <div key={cat.value} className="category-tile">
                <strong>{cat.label}</strong>
                <p>{CATEGORY_HINTS[cat.value]}</p>
              </div>
            ))}
          </div>

          <div className="cta-banner">
            <div>
              <h2>Notice an issue in your neighborhood?</h2>
              <p>
                Join citizens helping local authorities respond faster and keep public spaces safe.
              </p>
            </div>
            <div className="cta-banner-actions">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => onNavigate(isAuthenticated ? '/report' : '/register')}
              >
                {isAuthenticated ? 'Report Issue Now' : 'Create Citizen Account'}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-lg"
                onClick={() => onNavigate('/issues')}
              >
                View Public Feed
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default HomePage;
