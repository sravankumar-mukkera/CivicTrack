import { useCallback, useEffect, useMemo, useState } from 'react';
import { issuesApi } from '../api/api';
import { ISSUE_STATUSES } from '../constants/issues';
import IssueCard from './IssueCard';

function MyReports({ onNavigate }) {
  const [reports, setReports] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmWithdrawId, setConfirmWithdrawId] = useState(null);
  const [withdrawingId, setWithdrawingId] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const loadReports = useCallback(() => {
    setLoading(true);
    setError('');
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchReports() {
      try {
        const data = await issuesApi.mine();
        if (!active) return;
        setReports(Array.isArray(data) ? data : []);
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Failed to load your reports.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchReports();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const filteredReports = useMemo(() => {
    if (!statusFilter) return reports;
    return reports.filter((item) => item.status === statusFilter);
  }, [reports, statusFilter]);

  const handleWithdraw = async (issueId) => {
    setWithdrawingId(issueId);
    setError('');
    setNotice('');
    try {
      await issuesApi.withdraw(issueId);
      setReports((prev) =>
        prev.map((item) =>
          item.id === issueId ? { ...item, status: 'withdrawn' } : item
        )
      );
      setConfirmWithdrawId(null);
      setNotice(`Issue #${issueId} has been withdrawn.`);
    } catch (err) {
      setError(err.message || 'Could not withdraw this report.');
    } finally {
      setWithdrawingId(null);
    }
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>My Reported Issues</h1>
          <p className="page-subtitle">
            Monitor status updates, edit pending reports, or withdraw reports before verification.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onNavigate('/report')}
        >
          + Report New Issue
        </button>
      </div>

      <section className="tab-row" aria-label="Filter my reports by status">
        <button
          type="button"
          className={`tab-pill ${statusFilter === '' ? 'active' : ''}`}
          onClick={() => setStatusFilter('')}
        >
          All ({reports.length})
        </button>
        {ISSUE_STATUSES.map((st) => {
          const count = reports.filter((r) => r.status === st.value).length;
          return (
            <button
              key={st.value}
              type="button"
              className={`tab-pill ${statusFilter === st.value ? 'active' : ''}`}
              onClick={() => setStatusFilter(st.value)}
            >
              {st.label} ({count})
            </button>
          );
        })}
      </section>

      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}

      {error && (
        <div className="alert alert-error alert-with-action" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadReports}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="loading-state" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading your reports...</p>
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="empty-state">
          <h3>No reports in this view</h3>
          <p>
            {reports.length === 0
              ? "You haven't submitted any civic issue reports yet."
              : 'No reports match the selected status filter.'}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('/report')}
          >
            Submit Your First Report
          </button>
        </div>
      ) : (
        <div className="issues-grid">
          {filteredReports.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              onOpen={(id) => onNavigate(`/issues/${id}`)}
              actions={
                issue.status === 'reported' ? (
                  confirmWithdrawId === issue.id ? (
                    <div className="inline-confirm">
                      <span>Withdraw?</span>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={withdrawingId === issue.id}
                        onClick={() => handleWithdraw(issue.id)}
                      >
                        {withdrawingId === issue.id ? 'Withdrawing...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={withdrawingId === issue.id}
                        onClick={() => setConfirmWithdrawId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => onNavigate(`/issues/${issue.id}?edit=1`)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setConfirmWithdrawId(issue.id)}
                      >
                        Withdraw
                      </button>
                    </>
                  )
                ) : null
              }
            />
          ))}
        </div>
      )}
    </main>
  );
}

export default MyReports;
