export const ISSUE_CATEGORIES = [
  { value: 'Roads', label: 'Roads' },
  { value: 'Sanitation', label: 'Sanitation' },
  { value: 'Street Lighting', label: 'Street Lighting' },
  { value: 'Drainage', label: 'Drainage' },
  { value: 'Water Supply', label: 'Water Supply' },
  { value: 'Other', label: 'Other' },
];

export const ISSUE_STATUSES = [
  { value: 'reported', label: 'Reported' },
  { value: 'verified', label: 'Verified' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

export const ISSUE_PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export const CATEGORY_LABELS = Object.fromEntries(
  ISSUE_CATEGORIES.map((item) => [item.value, item.label])
);

export const STATUS_LABELS = Object.fromEntries(
  ISSUE_STATUSES.map((item) => [item.value, item.label])
);

export const PRIORITY_LABELS = Object.fromEntries(
  ISSUE_PRIORITIES.map((item) => [item.value, item.label])
);

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
