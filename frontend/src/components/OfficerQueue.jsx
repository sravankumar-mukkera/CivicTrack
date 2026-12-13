import { useCallback, useEffect, useMemo, useState } from 'react';
import { issuesApi } from '../api/api';
import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  STATUS_LABELS,
} from '../constants/issues';
import { useAuth } from '../context/useAuth';
import IssueCard from './IssueCard';

const QUEUE_TABS = [
  { value: '', label: 'Active Queue' },
  { value: 'reported', label: 'Reported' },
  { value: 'verified', label: 'Verified' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
];

function OfficerQueue({ onNavigate }) {
  const { user } = useAuth();
  const [queue, setQueue] = useState([]);
  const [queueFilter, setQueueFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyPriority, setVerifyPriority] = useState('medium');
  const [verifyDepartment, setVerifyDepartment] = useState(
    user?.department || 'Public Works'
  );
  const [verifyNote, setVerifyNote] = useState('');
  const [verifyFieldErrors, setVerifyFieldErrors] = useState({});
  const [modalError, setModalError] = useState('');

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectFieldError, setRejectFieldError] = useState('');

  const [submittingId, setSubmittingId] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const reloadQueue = useCallback(() => {
    setLoading(true);
    setError('');
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchQueue() {
      try {
        const queueData = await issuesApi.officerQueue(queueFilter);
        if (!active) return;
        setQueue(Array.isArray(queueData) ? queueData : []);
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Failed to load officer triage queue.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchQueue();
    return () => {
      active = false;
    };
  }, [queueFilter, reloadTick]);

  const filteredQueue = useMemo(() => {
    const query = search.trim().toLowerCase();
    return queue.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        (item.ward || '').toLowerCase().includes(query) ||
        (item.location || '').toLowerCase().includes(query) ||
        (item.created_by_username || '').toLowerCase().includes(query)
      );
    });
  }, [queue, categoryFilter, search]);

  const openVerifyModal = (issue) => {
    setVerifyTarget(issue);
    setVerifyPriority(issue.priority || 'medium');
    setVerifyDepartment(issue.department || user?.department || 'Public Works');
    setVerifyNote('');
    setVerifyFieldErrors({});
    setModalError('');
  };

  const handleVerifySubmit = async (event) => {
    event.preventDefault();
    if (!verifyTarget) return;

    setSubmittingId(verifyTarget.id);
    setError('');
    setNotice('');
    setModalError('');
    setVerifyFieldErrors({});
    try {
      await issuesApi.verifyIssue(verifyTarget.id, {
        priority: verifyPriority,
        department: verifyDepartment.trim(),
        message: verifyNote.trim(),
      });
      setNotice(`Issue #${verifyTarget.id} verified and routed to ${verifyDepartment.trim()}.`);
      setVerifyTarget(null);
      reloadQueue();
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setVerifyFieldErrors(err.fieldErrors);
      } else {
        setModalError(err.message || 'Failed to verify issue.');
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const handleForwardFromServerNext = async (issue) => {
    setSubmittingId(issue.id);
    setError('');
    setNotice('');
    try {
      await issuesApi.forwardIssue(issue.id);
      setNotice(
        `Issue #${issue.id} moved to ${
          STATUS_LABELS[issue.next_status] || issue.next_status
        }.`
      );
      reloadQueue();
    } catch (err) {
      setError(err.message || 'Failed to advance issue status.');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleRejectSubmit = async (event) => {
    event.preventDefault();
    if (!rejectTarget) return;

    setSubmittingId(rejectTarget.id);
    setError('');
    setNotice('');
    setModalError('');
    setRejectFieldError('');
    try {
      await issuesApi.rejectIssue(rejectTarget.id, rejectReason.trim());
      setNotice(`Issue #${rejectTarget.id} has been rejected.`);
      setRejectTarget(null);
      setRejectReason('');
      reloadQueue();
    } catch (err) {
      if (err.fieldErrors?.message) {
        setRejectFieldError(err.fieldErrors.message);
      } else {
        setModalError(err.message || 'Failed to reject issue.');
      }
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>Officer Triage Queue</h1>
          <p className="page-subtitle">
            Showing unassigned reports and issues matching{' '}
            <strong>{user?.department || 'your department'}</strong>
            {[user?.ward, user?.city, user?.state, user?.country].filter(Boolean).length > 0 && (
              <>
                {' '}in{' '}
                <strong>
                  {[user?.ward, user?.city, user?.state, user?.country]
                    .filter(Boolean)
                    .join(', ')}
                </strong>
              </>
            )}
            .
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline"
          onClick={() => onNavigate('/officer')}
        >
          &larr; Analytics Dashboard
        </button>
      </div>

      <section className="tab-row" aria-label="Queue status tabs">
        {QUEUE_TABS.map((tab) => (
          <button
            key={tab.value || 'active'}
            type="button"
            className={`tab-pill ${queueFilter === tab.value ? 'active' : ''}`}
            onClick={() => {
              if (tab.value !== queueFilter) {
                setLoading(true);
                setQueueFilter(tab.value);
              }
            }}
          >
            {tab.label}
          </button>
        ))}
      </section>

      <section className="filter-bar">
        <input
          type="search"
          className="filter-search"
          placeholder="Search queue by title, ward, or reporter..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search officer queue"
        />

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter queue by category"
        >
          <option value="">All Categories</option>
          {ISSUE_CATEGORIES.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </select>
      </section>

      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}

      {error && (
        <div className="alert alert-error alert-with-action" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={reloadQueue}>
            Retry
          </button>
        </div>
      )}

      {verifyTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Verify issue">
          <form onSubmit={handleVerifySubmit} className="modal-card stack-form" noValidate>
            <h2>Verify Issue #{verifyTarget.id}</h2>
            <p className="muted-text">{verifyTarget.title}</p>

            {modalError && (
              <div className="alert alert-error" role="alert">
                {modalError}
              </div>
            )}

            <div className="form-group">
              <label htmlFor="modal-verify-priority">Priority</label>
              <select
                id="modal-verify-priority"
                value={verifyPriority}
                onChange={(e) => {
                  setVerifyPriority(e.target.value);
                  setVerifyFieldErrors((prev) => ({ ...prev, priority: '' }));
                }}
              >
                {ISSUE_PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              {verifyFieldErrors.priority && (
                <span className="field-error" role="alert">{verifyFieldErrors.priority}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="modal-verify-dept">Department</label>
              <input
                id="modal-verify-dept"
                type="text"
                value={verifyDepartment}
                onChange={(e) => {
                  setVerifyDepartment(e.target.value);
                  setVerifyFieldErrors((prev) => ({ ...prev, department: '' }));
                }}
                required
              />
              {verifyFieldErrors.department && (
                <span className="field-error" role="alert">{verifyFieldErrors.department}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="modal-verify-note">Note (Optional)</label>
              <input
                id="modal-verify-note"
                type="text"
                placeholder="Optional note for timeline..."
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
              />
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setVerifyTarget(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submittingId === verifyTarget.id}
              >
                {submittingId === verifyTarget.id ? 'Verifying...' : 'Confirm Verify'}
              </button>
            </div>
          </form>
        </div>
      )}

      {rejectTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Reject issue">
          <form onSubmit={handleRejectSubmit} className="modal-card stack-form" noValidate>
            <h2>Reject Issue #{rejectTarget.id}</h2>
            <p className="muted-text">{rejectTarget.title}</p>

            {modalError && (
              <div className="alert alert-error" role="alert">
                {modalError}
              </div>
            )}

            <div className="form-group">
              <label htmlFor="modal-reject-reason">Rejection Reason</label>
              <textarea
                id="modal-reject-reason"
                rows={3}
                placeholder="Provide a clear reason for rejecting this report..."
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectFieldError('');
                }}
              />
              {rejectFieldError && (
                <span className="field-error" role="alert">{rejectFieldError}</span>
              )}
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason('');
                  setRejectFieldError('');
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                disabled={submittingId === rejectTarget.id}
              >
                {submittingId === rejectTarget.id ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="loading-state" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading officer triage queue...</p>
        </div>
      ) : filteredQueue.length === 0 ? (
        <div className="empty-state">
          <h3>No issues in this queue</h3>
          <p>No reports match the current status or filter selection.</p>
        </div>
      ) : (
        <div className="issues-grid">
          {filteredQueue.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              onOpen={(id) => onNavigate(`/issues/${id}`)}
              actions={
                <>
                  {issue.status === 'reported' && (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={submittingId === issue.id}
                        onClick={() => openVerifyModal(issue)}
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        disabled={submittingId === issue.id}
                        onClick={() => {
                          setRejectTarget(issue);
                          setRejectFieldError('');
                          setModalError('');
                        }}
                      >
                        Reject
                      </button>
                    </>
                  )}

                  {(issue.status === 'verified' || issue.status === 'in_progress') &&
                    issue.next_status && (
                      <>
                        <button
                          type="button"
                          className={
                            issue.next_status === 'resolved'
                              ? 'btn btn-success btn-sm'
                              : 'btn btn-primary btn-sm'
                          }
                          disabled={submittingId === issue.id}
                          onClick={() => handleForwardFromServerNext(issue)}
                        >
                          {submittingId === issue.id
                            ? 'Updating...'
                            : `Move to ${
                                STATUS_LABELS[issue.next_status] || issue.next_status
                              }`}
                        </button>
                        {issue.status === 'verified' && (
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            disabled={submittingId === issue.id}
                            onClick={() => {
                              setRejectTarget(issue);
                              setRejectFieldError('');
                              setModalError('');
                            }}
                          >
                            Reject
                          </button>
                        )}
                      </>
                    )}
                </>
              }
            />
          ))}
        </div>
      )}
    </main>
  );
}

export default OfficerQueue;
