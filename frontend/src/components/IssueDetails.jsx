import { useCallback, useEffect, useState } from 'react';
import { issuesApi } from '../api/api';
import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  STATUS_LABELS,
  formatDate,
} from '../constants/issues';
import { useAuth } from '../context/useAuth';
import PhotoUploadField from './PhotoUploadField';
import { CategoryBadge, PriorityBadge, StatusBadge } from './StatusBadge';

function IssueDetails({ issueId, initialEdit = false, onNavigate }) {
  const { user, isAuthenticated, isOfficer } = useAuth();
  const userDepartment = user?.department || 'Public Works';
  const [issue, setIssue] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isNotFound, setIsNotFound] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const [isEditing, setIsEditing] = useState(initialEdit);
  const [editForm, setEditForm] = useState({
    title: '',
    category: 'Roads',
    ward: '',
    description: '',
    imageUrl: '',
    is_sensitive: false,
  });
  const [editImageFile, setEditImageFile] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editFieldErrors, setEditFieldErrors] = useState({});

  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [upvoting, setUpvoting] = useState(false);

  const [comment, setComment] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [verifyPriority, setVerifyPriority] = useState('medium');
  const [verifyDepartment, setVerifyDepartment] = useState(userDepartment);
  const [officerNote, setOfficerNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [rejectFieldError, setRejectFieldError] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [officerLoading, setOfficerLoading] = useState(false);

  const syncEditForm = useCallback((data) => {
    setEditForm({
      title: data.title || '',
      category: data.category || 'Roads',
      ward: data.ward || data.location || '',
      description: data.description || '',
      imageUrl: data.imageUrl || data.image_url || '',
      is_sensitive: Boolean(data.is_sensitive),
    });
    setEditImageFile(null);
  }, []);

  const refreshIssueData = useCallback(async () => {
    const [issueData, timelineData] = await Promise.all([
      issuesApi.get(issueId),
      issuesApi.getUpdates(issueId),
    ]);
    setIssue(issueData);
    syncEditForm(issueData);
    setUpdates(Array.isArray(timelineData) ? timelineData : []);
    setVerifyDepartment(issueData.department || userDepartment);
  }, [issueId, syncEditForm, userDepartment]);

  useEffect(() => {
    let active = true;

    async function fetchIssue() {
      try {
        const [issueData, timelineData] = await Promise.all([
          issuesApi.get(issueId),
          issuesApi.getUpdates(issueId),
        ]);
        if (!active) return;
        setIssue(issueData);
        syncEditForm(issueData);
        setUpdates(Array.isArray(timelineData) ? timelineData : []);
        setVerifyDepartment(issueData.department || userDepartment);
        setError('');
        setIsNotFound(false);
      } catch (err) {
        if (!active) return;
        setIsNotFound(err.status === 404);
        setError(err.message || 'Unable to load issue details.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchIssue();
    return () => {
      active = false;
    };
  }, [issueId, syncEditForm, userDepartment]);

  const isOwner = Boolean(user && issue && user.id === issue.created_by);
  const canOwnerModify = isOwner && issue?.status === 'reported';
  const showEditForm = isEditing && canOwnerModify;

  const handleToggleUpvote = async () => {
    if (!isAuthenticated) {
      onNavigate('/login');
      return;
    }
    if (!issue) return;

    setUpvoting(true);
    setActionError('');
    try {
      if (issue.has_upvoted) {
        await issuesApi.removeUpvote(issue.id);
      } else {
        await issuesApi.upvote(issue.id);
      }
      setIssue((prev) => {
        const current = prev.upvotes ?? prev.upvote_count ?? 0;
        const nextCount = Math.max(0, current + (prev.has_upvoted ? -1 : 1));
        return {
          ...prev,
          has_upvoted: !prev.has_upvoted,
          upvotes: nextCount,
          upvote_count: nextCount,
        };
      });
    } catch (err) {
      setActionError(err.message || 'Could not update upvote.');
    } finally {
      setUpvoting(false);
    }
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    setActionError('');
    setActionNotice('');
    setEditFieldErrors({});
    setSavingEdit(true);

    try {
      let payload;
      if (editImageFile) {
        payload = new FormData();
        payload.append('title', editForm.title.trim());
        payload.append('category', editForm.category);
        payload.append('ward', editForm.ward.trim());
        payload.append('location', editForm.ward.trim());
        payload.append('description', editForm.description.trim());
        payload.append('is_sensitive', editForm.is_sensitive ? 'true' : 'false');
        payload.append('image', editImageFile);
      } else {
        payload = {
          title: editForm.title.trim(),
          category: editForm.category,
          ward: editForm.ward.trim(),
          location: editForm.ward.trim(),
          description: editForm.description.trim(),
          is_sensitive: editForm.is_sensitive,
        };
      }
      const updated = await issuesApi.update(issue.id, payload);
      setIssue(updated);
      syncEditForm(updated);
      setIsEditing(false);
      setActionNotice('Report updated successfully.');
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setEditFieldErrors(err.fieldErrors);
      } else {
        setActionError(err.message || 'Failed to update report.');
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleWithdraw = async () => {
    setActionError('');
    setActionNotice('');
    setWithdrawing(true);
    try {
      await issuesApi.withdraw(issue.id);
      setConfirmWithdraw(false);
      setIsEditing(false);
      setActionNotice('Report has been withdrawn.');
      await refreshIssueData();
    } catch (err) {
      setActionError(err.message || 'Failed to withdraw report.');
    } finally {
      setWithdrawing(false);
    }
  };

  const handlePostComment = async (event) => {
    event.preventDefault();
    if (!comment.trim()) return;

    setPostingComment(true);
    setActionError('');
    try {
      const newUpdate = await issuesApi.addUpdate(issue.id, comment.trim());
      setUpdates((prev) => [...prev, newUpdate]);
      setComment('');
    } catch (err) {
      setActionError(err.message || 'Failed to post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const runOfficerAction = async (fn, successMsg) => {
    setOfficerLoading(true);
    setActionError('');
    setActionNotice('');
    setRejectFieldError('');
    try {
      await fn();
      setOfficerNote('');
      setRejectReason('');
      setShowRejectBox(false);
      setActionNotice(successMsg);
      await refreshIssueData();
    } catch (err) {
      if (err.fieldErrors?.message) {
        setRejectFieldError(err.fieldErrors.message);
      } else {
        setActionError(err.message || 'Officer action failed.');
      }
    } finally {
      setOfficerLoading(false);
    }
  };

  if (loading) {
    return (
      <main className="page-container narrow-container">
        <div className="loading-state" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading issue details...</p>
        </div>
      </main>
    );
  }

  if (error || !issue) {
    return (
      <main className="page-container narrow-container">
        <section className="panel-card access-denied">
          <h1>{isNotFound ? '404 — Issue Not Found' : 'Unable to Load Issue'}</h1>
          <p>
            {isNotFound
              ? 'This issue does not exist or requires member authentication to view.'
              : error}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate(isAuthenticated ? (isOfficer ? '/officer/queue' : '/issues') : '/issues')}
          >
            Back to Issues
          </button>
        </section>
      </main>
    );
  }

  const photoUrl = issue.imageUrl || issue.image_url;
  const upvotes = issue.upvotes ?? issue.upvote_count ?? 0;
  const distanceKm = Number(issue.distance_km ?? 0);

  return (
    <main className="page-container narrow-container">
      <div className="page-header">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => onNavigate(isOfficer ? '/officer/queue' : '/issues')}
        >
          &larr; Back
        </button>

        <div className="page-header-actions">
          {isAuthenticated ? (
            <button
              type="button"
              className={`btn btn-sm ${
                issue.has_upvoted ? 'btn-primary' : 'btn-outline'
              }`}
              disabled={upvoting}
              onClick={handleToggleUpvote}
            >
              {upvoting
                ? 'Updating...'
                : `${issue.has_upvoted ? 'Upvoted' : 'Upvote'} (${upvotes})`}
            </button>
          ) : (
            <span className="upvote-pill">Upvotes: {upvotes}</span>
          )}
        </div>
      </div>

      {actionNotice && (
        <div className="alert alert-success" role="status">
          {actionNotice}
        </div>
      )}

      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}

      <section className="panel-card detail-card">
        <div className="badge-row">
          <StatusBadge status={issue.status} />
          <CategoryBadge category={issue.category} />
          <PriorityBadge priority={issue.priority} />
          {issue.is_sensitive && (
            <span className="badge badge-sensitive">Flagged</span>
          )}
        </div>

        {showEditForm ? (
          <form onSubmit={handleSaveEdit} className="stack-form edit-form-box" noValidate>
            <h2>Edit Report #{issue.id}</h2>

            <div className="form-group">
              <label htmlFor="edit-title">Title</label>
              <input
                id="edit-title"
                type="text"
                value={editForm.title}
                onChange={(e) => {
                  setEditForm((prev) => ({ ...prev, title: e.target.value }));
                  setEditFieldErrors((prev) => ({ ...prev, title: '' }));
                }}
                disabled={savingEdit}
                required
              />
              {editFieldErrors.title && (
                <span className="field-error" role="alert">{editFieldErrors.title}</span>
              )}
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="edit-category">Category</label>
                <select
                  id="edit-category"
                  value={editForm.category}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, category: e.target.value }))
                  }
                  disabled={savingEdit}
                >
                  {ISSUE_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="edit-ward">Ward</label>
                <input
                  id="edit-ward"
                  type="text"
                  value={editForm.ward}
                  onChange={(e) => {
                    setEditForm((prev) => ({ ...prev, ward: e.target.value }));
                    setEditFieldErrors((prev) => ({ ...prev, ward: '', location: '' }));
                  }}
                  disabled={savingEdit}
                  required
                />
                {(editFieldErrors.ward || editFieldErrors.location) && (
                  <span className="field-error" role="alert">
                    {editFieldErrors.ward || editFieldErrors.location}
                  </span>
                )}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="edit-description">Description</label>
              <textarea
                id="edit-description"
                rows={4}
                value={editForm.description}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, description: e.target.value }))
                }
                disabled={savingEdit}
              />
            </div>

            <PhotoUploadField
              id="edit-image-upload"
              label="Replace Issue Photo (Optional)"
              required={!editForm.imageUrl}
              file={editImageFile}
              existingUrl={editForm.imageUrl}
              title={editForm.title}
              category={editForm.category}
              onChangeFile={setEditImageFile}
              error={editFieldErrors.image || editFieldErrors.imageUrl || editFieldErrors.image_url}
              onError={(msg) =>
                setEditFieldErrors((prev) => ({
                  ...prev,
                  image: msg,
                  imageUrl: '',
                  image_url: '',
                }))
              }
              disabled={savingEdit}
            />

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={editForm.is_sensitive}
                onChange={(e) =>
                  setEditForm((prev) => ({
                    ...prev,
                    is_sensitive: e.target.checked,
                  }))
                }
                disabled={savingEdit}
              />
              <span>Flag as sensitive</span>
            </label>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-outline"
                disabled={savingEdit}
                onClick={() => {
                  setIsEditing(false);
                  syncEditForm(issue);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                {savingEdit ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <h1 className="detail-title">
              #{issue.id} · {issue.title}
            </h1>

            <p className="detail-description">
              {issue.description || 'No additional description provided.'}
            </p>

            {photoUrl && (
              <div className="detail-image-wrap">
                <img
                  src={photoUrl}
                  alt={issue.title}
                  className="detail-image"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
            )}

            <dl className="detail-meta-grid">
              <div>
                <dt>Ward</dt>
                <dd>{issue.ward || issue.location || '—'}</dd>
              </div>
              <div>
                <dt>City / State / Country</dt>
                <dd>
                  {[issue.city, issue.state, issue.country].filter(Boolean).join(', ') || '—'}
                </dd>
              </div>
              <div>
                <dt>Severity</dt>
                <dd>{Number(issue.severity ?? 0).toFixed(1)} / 5.0</dd>
              </div>
              <div>
                <dt>Distance</dt>
                <dd>{Number.isFinite(distanceKm) ? `${distanceKm.toFixed(2)} km` : '—'}</dd>
              </div>
              <div>
                <dt>Reported By</dt>
                <dd>{issue.reported_by_username || issue.created_by_username || 'Citizen'}</dd>
              </div>
              <div>
                <dt>Department</dt>
                <dd>{issue.department || 'Unassigned'}</dd>
              </div>
              <div>
                <dt>Assigned Officer</dt>
                <dd>{issue.assigned_to_username || 'Not yet assigned'}</dd>
              </div>
              <div>
                <dt>Reported At</dt>
                <dd>{formatDate(issue.reported_at || issue.created_at)}</dd>
              </div>
              <div>
                <dt>Resolved At</dt>
                <dd>{issue.resolved_at ? formatDate(issue.resolved_at) : 'Pending'}</dd>
              </div>
              <div>
                <dt>Next Status</dt>
                <dd>{issue.next_status ? (STATUS_LABELS[issue.next_status] || issue.next_status) : 'Final'}</dd>
              </div>
            </dl>

            {canOwnerModify && (
              <div className="owner-actions-bar">
                {confirmWithdraw ? (
                  <div className="inline-confirm-box">
                    <span>
                      Are you sure you want to withdraw this report? Closed reports cannot be reopened.
                    </span>
                    <div className="inline-confirm-buttons">
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={withdrawing}
                        onClick={handleWithdraw}
                      >
                        {withdrawing ? 'Withdrawing...' : 'Confirm Withdraw'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={withdrawing}
                        onClick={() => setConfirmWithdraw(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => setIsEditing(true)}
                    >
                      Edit Report
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      onClick={() => setConfirmWithdraw(true)}
                    >
                      Withdraw Report
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {isOfficer && issue.next_status && (
        <section className="panel-card officer-action-panel">
          <h2>Officer Workflow Actions</h2>

          {issue.status === 'reported' && (
            <div className="stack-form">
              <div className="form-row-2">
                <div className="form-group">
                  <label htmlFor="verify-priority">Assign Priority</label>
                  <select
                    id="verify-priority"
                    value={verifyPriority}
                    onChange={(e) => setVerifyPriority(e.target.value)}
                    disabled={officerLoading}
                  >
                    {ISSUE_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="verify-department">Assign Department</label>
                  <input
                    id="verify-department"
                    type="text"
                    placeholder="e.g., Public Works, Roads, Sanitation"
                    value={verifyDepartment}
                    onChange={(e) => setVerifyDepartment(e.target.value)}
                    disabled={officerLoading}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="officer-note">Verification Note (Optional)</label>
                <input
                  id="officer-note"
                  type="text"
                  placeholder="Add a status note for the resident..."
                  value={officerNote}
                  onChange={(e) => setOfficerNote(e.target.value)}
                  disabled={officerLoading}
                />
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={officerLoading}
                  onClick={() =>
                    runOfficerAction(
                      () =>
                        issuesApi.verifyIssue(issue.id, {
                          priority: verifyPriority,
                          department: verifyDepartment,
                          message: officerNote,
                        }),
                      'Issue verified and assigned.'
                    )
                  }
                >
                  {officerLoading ? 'Updating...' : `Verify (${STATUS_LABELS[issue.next_status]})`}
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  disabled={officerLoading}
                  onClick={() => setShowRejectBox((prev) => !prev)}
                >
                  Reject Issue
                </button>
              </div>
            </div>
          )}

          {(issue.status === 'verified' || issue.status === 'in_progress') && (
            <div className="stack-form">
              <div className="form-group">
                <label htmlFor="officer-progress-note">Action Note (Optional)</label>
                <input
                  id="officer-progress-note"
                  type="text"
                  placeholder="Update note for timeline..."
                  value={officerNote}
                  onChange={(e) => setOfficerNote(e.target.value)}
                  disabled={officerLoading}
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className={issue.next_status === 'resolved' ? 'btn btn-success' : 'btn btn-primary'}
                  disabled={officerLoading}
                  onClick={() =>
                    runOfficerAction(
                      () => issuesApi.forwardIssue(issue.id, officerNote),
                      `Issue moved to ${STATUS_LABELS[issue.next_status] || issue.next_status}.`
                    )
                  }
                >
                  {officerLoading
                    ? 'Updating...'
                    : `Move to ${STATUS_LABELS[issue.next_status] || issue.next_status}`}
                </button>

                {issue.status === 'verified' && (
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    disabled={officerLoading}
                    onClick={() => setShowRejectBox((prev) => !prev)}
                  >
                    Reject Issue
                  </button>
                )}
              </div>
            </div>
          )}

          {showRejectBox && (
            <div className="reject-box">
              <label htmlFor="reject-reason">Rejection Reason (Required)</label>
              <textarea
                id="reject-reason"
                rows={2}
                placeholder="Explain why this issue is being rejected..."
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectFieldError('');
                }}
                disabled={officerLoading}
              />
              {rejectFieldError && (
                <span className="field-error" role="alert">{rejectFieldError}</span>
              )}
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowRejectBox(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={officerLoading}
                  onClick={() =>
                    runOfficerAction(
                      () => issuesApi.rejectIssue(issue.id, rejectReason.trim()),
                      'Issue rejected.'
                    )
                  }
                >
                  Confirm Reject
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="panel-card">
        <h2>Status Timeline &amp; Comments ({updates.length})</h2>

        {updates.length === 0 ? (
          <p className="muted-text">No timeline updates yet.</p>
        ) : (
          <ol className="timeline-list">
            {updates.map((item) => (
              <li key={item.id} className="timeline-item">
                <div className="timeline-header">
                  <span>
                    <strong>{item.author_name || item.updated_by_username || 'System'}</strong>
                    {item.author_role && (
                      <span className={`role-tag role-${item.author_role} timeline-role-tag`}>
                        {item.author_role}
                      </span>
                    )}
                  </span>
                  <span className="timeline-date">
                    Update #{item.id} (Issue #{item.issue}) · {formatDate(item.created_at)}
                  </span>
                </div>
                {(item.status_after || item.new_status) && (
                  <div className="timeline-transition">
                    {item.old_status
                      ? `${STATUS_LABELS[item.old_status] || item.old_status} -> ${
                          STATUS_LABELS[item.status_after || item.new_status] ||
                          item.status_after ||
                          item.new_status
                        }`
                      : `Status: ${
                          STATUS_LABELS[item.status_after || item.new_status] ||
                          item.status_after ||
                          item.new_status
                        }`}
                  </div>
                )}
                <p className="timeline-message">{item.message}</p>
              </li>
            ))}
          </ol>
        )}

        {isAuthenticated ? (
          <form onSubmit={handlePostComment} className="comment-form">
            <label htmlFor="timeline-comment">Add a comment (does not change status)</label>
            <textarea
              id="timeline-comment"
              rows={3}
              placeholder="Write a comment or follow-up note..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              disabled={postingComment}
              required
            />
            <div className="form-actions">
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={postingComment || !comment.trim()}
              >
                {postingComment ? 'Posting...' : 'Post Comment'}
              </button>
            </div>
          </form>
        ) : (
          <p className="muted-text">
            <button
              type="button"
              className="text-link-btn"
              onClick={() => onNavigate('/login')}
            >
              Login
            </button>{' '}
            to post comments or upvote this issue.
          </p>
        )}
      </section>
    </main>
  );
}

export default IssueDetails;
