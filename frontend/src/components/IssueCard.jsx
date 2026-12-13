import { CategoryBadge, PriorityBadge, StatusBadge } from './StatusBadge';

function IssueCard({
  issue,
  onOpen,
  onToggleUpvote,
  upvotingId,
  canUpvote = false,
  actions = null,
}) {
  const photoUrl = issue.imageUrl || issue.image_url;
  const upvotes = issue.upvotes ?? issue.upvote_count ?? 0;
  const distanceKm = Number(issue.distance_km ?? 0);
  const ageLabel =
    issue.age_days === 0
      ? 'Today'
      : `${issue.age_days ?? 0}d ago`;

  return (
    <article className="issue-card">
      {photoUrl && (
        <div className="issue-card-thumb-wrap">
          <img
            src={photoUrl}
            alt={issue.title}
            className="issue-card-thumb"
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        </div>
      )}

      <div className="issue-card-header">
        <div className="badge-row">
          <StatusBadge status={issue.status} />
          <CategoryBadge category={issue.category} />
          <PriorityBadge priority={issue.priority} />
          {issue.is_sensitive && (
            <span className="badge badge-sensitive">Flagged</span>
          )}
        </div>
        <span className="issue-id">#{issue.id} · {ageLabel}</span>
      </div>

      <h3 className="issue-card-title">
        <button
          type="button"
          className="link-heading"
          onClick={() => onOpen(issue.id)}
        >
          {issue.title}
        </button>
      </h3>

      {issue.description && (
        <p className="issue-card-desc">
          {issue.description.length > 130
            ? `${issue.description.slice(0, 130)}...`
            : issue.description}
        </p>
      )}

      <div className="issue-meta-grid">
        <span>
          <strong>Area:</strong>{' '}
          {[issue.ward || issue.location, issue.city, issue.state, issue.country]
            .filter(Boolean)
            .join(', ') || '—'}
        </span>
        <span>
          <strong>Severity:</strong> {Number(issue.severity ?? 0).toFixed(1)} / 5
        </span>
        <span>
          <strong>Distance:</strong> {Number.isFinite(distanceKm) ? `${distanceKm.toFixed(2)} km` : '—'}
        </span>
        <span>
          <strong>Department:</strong> {issue.department || 'Unassigned'}
        </span>
      </div>

      <div className="issue-card-footer">
        <div className="issue-card-left-actions">
          {canUpvote ? (
            <button
              type="button"
              className={`btn btn-sm ${
                issue.has_upvoted ? 'btn-primary' : 'btn-outline'
              }`}
              disabled={upvotingId === issue.id}
              onClick={() => onToggleUpvote(issue)}
            >
              {upvotingId === issue.id
                ? 'Updating...'
                : `${issue.has_upvoted ? 'Upvoted' : 'Upvote'} (${upvotes})`}
            </button>
          ) : (
            <span className="upvote-pill">Upvotes: {upvotes}</span>
          )}
        </div>

        <div className="issue-card-right-actions">
          {actions}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpen(issue.id)}
          >
            View Details
          </button>
        </div>
      </div>
    </article>
  );
}

export default IssueCard;
