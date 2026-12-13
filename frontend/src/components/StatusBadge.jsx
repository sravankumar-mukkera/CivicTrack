import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '../constants/issues';

export function StatusBadge({ status }) {
  return (
    <span className={`badge badge-status-${status || 'reported'}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  return (
    <span className={`badge badge-priority-${priority || 'medium'}`}>
      {PRIORITY_LABELS[priority] || priority} Priority
    </span>
  );
}

export function CategoryBadge({ category }) {
  return (
    <span className="badge badge-category">
      {CATEGORY_LABELS[category] || category}
    </span>
  );
}
