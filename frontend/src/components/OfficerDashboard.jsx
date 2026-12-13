import { useCallback, useEffect, useState } from 'react';
import { issuesApi } from '../api/api';
import { useAuth } from '../context/useAuth';

function OfficerDashboard({ onNavigate }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setError('');
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchDashboard() {
      try {
        const res = await issuesApi.officerDashboard();
        if (!active) return;
        setData(res);
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Failed to load officer dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchDashboard();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const dailyTrend = data?.daily_trend || [];
  const maxDayCount = Math.max(1, ...dailyTrend.map((d) => d.count || 0));
  const statusBreakdown = data?.status_breakdown || [];
  const totalCount = Math.max(1, data?.total || 0);
  const topWards = data?.top_wards || [];
  const avgResolveDays = Number(data?.avg_days_to_resolve ?? 0);

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>Officer Analytics Dashboard</h1>
          <p className="page-subtitle">
            Server-computed metrics across all six statuses, seven-day activity, and top wards.
          </p>
        </div>

        <div className="page-header-actions">
          <div className="officer-dept-badge">
            <span>Scope:</span>
            <strong>
              {[
                user?.department || 'All Departments',
                [user?.ward, user?.city, user?.state, user?.country].filter(Boolean).join(', ') ||
                  'All Areas',
              ].join(' · ')}
            </strong>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('/officer/queue')}
          >
            Open Triage Queue
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error alert-with-action" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={reload}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="loading-state" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading officer dashboard...</p>
        </div>
      ) : data ? (
        <>
          <section className="stats-grid stats-grid-6" aria-label="Status counts">
            <div className="stat-card">
              <span className="stat-label">Reported</span>
              <strong className="stat-value stat-amber">{data.reported ?? 0}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Verified</span>
              <strong className="stat-value stat-blue">{data.verified ?? 0}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">In Progress</span>
              <strong className="stat-value stat-indigo">{data.in_progress ?? 0}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Resolved</span>
              <strong className="stat-value stat-green">{data.resolved ?? 0}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Rejected</span>
              <strong className="stat-value stat-red">{data.rejected ?? 0}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Withdrawn</span>
              <strong className="stat-value">{data.withdrawn ?? 0}</strong>
            </div>
          </section>

          <div className="dashboard-charts-grid">
            <section className="panel-card">
              <div className="chart-header">
                <h2>7-Day Report Volume</h2>
                <span className="avg-pill">
                  Avg Resolve: <strong>{avgResolveDays.toFixed(2)} days</strong>
                </span>
              </div>

              <div className="bar-chart" role="img" aria-label="Seven day report chart">
                {dailyTrend.map((day) => {
                  const pct = Math.round(((day.count || 0) / maxDayCount) * 100);
                  return (
                    <div key={day.date} className="bar-col">
                      <span className="bar-value">{day.count}</span>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{ height: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      <span className="bar-label">{day.label}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="panel-card">
              <h2>Status Breakdown ({data.total ?? 0} Total)</h2>
              <div className="breakdown-list">
                {statusBreakdown.map((row) => {
                  const pct = Math.round(((row.count || 0) / totalCount) * 100);
                  return (
                    <div key={row.status} className="breakdown-row">
                      <div className="breakdown-top">
                        <span>{row.label}</span>
                        <strong>{row.count}</strong>
                      </div>
                      <div className="breakdown-track">
                        <div
                          className={`breakdown-fill fill-${row.status}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <section className="panel-card">
            <h2>Top Wards by Issue Volume</h2>
            {topWards.length === 0 ? (
              <p className="muted-text">No ward breakdown available yet.</p>
            ) : (
              <div className="top-wards-grid">
                {topWards.map((item) => (
                  <div key={item.ward} className="ward-stat-tile">
                    <span>{item.ward}</span>
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}

export default OfficerDashboard;
