import { useCallback, useEffect, useState } from 'react';
import { issuesApi } from '../api/api';
import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
} from '../constants/issues';
import { useAuth } from '../context/useAuth';
import IssueCard from './IssueCard';
import { StatusBadge } from './StatusBadge';

function ResidentDashboard({ onNavigate, isPublicView = false }) {
  const { user, isAuthenticated } = useAuth();
  const [issues, setIssues] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);

  const [wards, setWards] = useState([]);
  const [cities, setCities] = useState([]);
  const [states, setStates] = useState([]);
  const [countries, setCountries] = useState([]);
  const [flaggedIssues, setFlaggedIssues] = useState([]);
  const [flaggedAuthRequired, setFlaggedAuthRequired] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [ordering, setOrdering] = useState('-created_at');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [upvotingId, setUpvotingId] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setError('');
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    issuesApi
      .getLocations()
      .then((data) => {
        if (!active || !data) return;
        setCountries(Array.isArray(data.countries) ? data.countries : []);
        setStates(Array.isArray(data.states) ? data.states : []);
        setCities(Array.isArray(data.cities) ? data.cities : []);
        setWards(Array.isArray(data.wards) ? data.wards : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchFlaggedStrip() {
      try {
        const res = await issuesApi.list({ is_sensitive: 'true', page_size: 6 });
        if (!active) return;
        const rows = Array.isArray(res) ? res : res?.results || [];
        setFlaggedIssues(rows);
        setFlaggedAuthRequired(false);
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          setFlaggedIssues([]);
          setFlaggedAuthRequired(true);
        }
      }
    }

    fetchFlaggedStrip();
    return () => {
      active = false;
    };
  }, [isAuthenticated, reloadTick]);

  useEffect(() => {
    let active = true;

    async function fetchIssues() {
      try {
        const data = await issuesApi.list({
          page,
          category: categoryFilter,
          country: countryFilter,
          state: stateFilter,
          city: cityFilter,
          ward: wardFilter,
          status: statusFilter,
          priority: priorityFilter,
          severity: severityFilter,
          search: search.trim(),
          ordering,
        });
        if (!active) return;

        if (Array.isArray(data)) {
          setIssues(data);
          setTotalCount(data.length);
          setTotalPages(1);
        } else {
          setIssues(data?.results || []);
          setTotalCount(data?.count ?? 0);
          setTotalPages(Math.max(1, data?.total_pages ?? 1));
        }
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Failed to load issues.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchIssues();
    return () => {
      active = false;
    };
  }, [
    page,
    categoryFilter,
    countryFilter,
    stateFilter,
    cityFilter,
    wardFilter,
    statusFilter,
    priorityFilter,
    severityFilter,
    search,
    ordering,
    reloadTick,
  ]);

  const updateFilter = (setter) => (value) => {
    setLoading(true);
    setPage(1);
    setter(value);
  };

  const handleToggleUpvote = async (issue) => {
    if (!isAuthenticated) {
      onNavigate('/login');
      return;
    }

    setUpvotingId(issue.id);
    setError('');
    try {
      if (issue.has_upvoted) {
        await issuesApi.removeUpvote(issue.id);
      } else {
        await issuesApi.upvote(issue.id);
      }
      setIssues((prev) =>
        prev.map((item) =>
          item.id === issue.id
            ? {
                ...item,
                has_upvoted: !issue.has_upvoted,
                upvotes: Math.max(
                  0,
                  (item.upvotes ?? item.upvote_count ?? 0) + (issue.has_upvoted ? -1 : 1)
                ),
                upvote_count: Math.max(
                  0,
                  (item.upvotes ?? item.upvote_count ?? 0) + (issue.has_upvoted ? -1 : 1)
                ),
              }
            : item
        )
      );
    } catch (err) {
      setError(err.message || 'Could not update upvote.');
    } finally {
      setUpvotingId(null);
    }
  };

  const clearAllFilters = () => {
    setLoading(true);
    setPage(1);
    setSearch('');
    setCategoryFilter('');
    setCountryFilter('');
    setStateFilter('');
    setCityFilter('');
    setWardFilter('');
    setStatusFilter('');
    setPriorityFilter('');
    setSeverityFilter('');
    setOrdering('-created_at');
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <h1>
            {isPublicView || !isAuthenticated
              ? 'Public Civic Issues'
              : `Welcome, ${user?.first_name || user?.username || 'Resident'}`}
          </h1>
          <p className="page-subtitle">
            Browse city reports ({totalCount} matching), filter by ward or severity, and track status timelines.
          </p>
        </div>

        <div className="page-header-actions">
          {isAuthenticated ? (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => onNavigate('/my-reports')}
              >
                My Reports
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate('/report')}
              >
                + File a Report
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('/login')}
            >
              Login to Report Issue
            </button>
          )}
        </div>
      </div>

      {/* Flagged / Sensitive Reports Strip */}
      <section className="flagged-strip" aria-label="Flagged reports">
        <div className="flagged-strip-header">
          <strong>Flagged Sensitive Reports</strong>
          <span>
            {flaggedAuthRequired
              ? 'Restricted to signed-in members'
              : `${flaggedIssues.length} flagged reports visible`}
          </span>
        </div>

        {flaggedAuthRequired ? (
          <div className="flagged-banner">
            <span>
              Flagged reports are hidden from guests for citizen privacy. Sign in to view sensitive reports.
            </span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onNavigate('/login')}
            >
              Sign In
            </button>
          </div>
        ) : (
          <div className="flagged-cards-row">
            {flaggedIssues.map((item) => (
              <button
                key={item.id}
                type="button"
                className="flagged-mini-card"
                onClick={() => onNavigate(`/issues/${item.id}`)}
              >
                <div className="flagged-mini-top">
                  <span className="issue-id">#{item.id}</span>
                  <StatusBadge status={item.status} />
                </div>
                <strong>{item.title}</strong>
                <span>{item.ward || item.category}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Filter & Sort Panel */}
      <section className="filter-bar" aria-label="Filter and sort issues">
        <input
          type="search"
          className="filter-search"
          placeholder="Search by title or ward (e.g., Kondapur)..."
          value={search}
          onChange={(e) => updateFilter(setSearch)(e.target.value)}
          aria-label="Search issues"
        />

        <select
          value={categoryFilter}
          onChange={(e) => updateFilter(setCategoryFilter)(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="">All Categories</option>
          {ISSUE_CATEGORIES.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </select>

        <select
          value={countryFilter}
          onChange={(e) => updateFilter(setCountryFilter)(e.target.value)}
          aria-label="Filter by country"
        >
          <option value="">All Countries</option>
          {countries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={stateFilter}
          onChange={(e) => updateFilter(setStateFilter)(e.target.value)}
          aria-label="Filter by state"
        >
          <option value="">All States</option>
          {states.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={cityFilter}
          onChange={(e) => updateFilter(setCityFilter)(e.target.value)}
          aria-label="Filter by city"
        >
          <option value="">All Cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={wardFilter}
          onChange={(e) => updateFilter(setWardFilter)(e.target.value)}
          aria-label="Filter by ward"
        >
          <option value="">All Wards</option>
          {wards.map((ward) => (
            <option key={ward} value={ward}>
              {ward}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => updateFilter(setStatusFilter)(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All Statuses</option>
          {ISSUE_STATUSES.map((st) => (
            <option key={st.value} value={st.value}>
              {st.label}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => updateFilter(setPriorityFilter)(e.target.value)}
          aria-label="Filter by priority"
        >
          <option value="">All Priorities</option>
          {ISSUE_PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>

        <select
          value={severityFilter}
          onChange={(e) => updateFilter(setSeverityFilter)(e.target.value)}
          aria-label="Filter by minimum severity"
        >
          <option value="">Any Severity</option>
          <option value="3">Severity 3 &amp; above</option>
          <option value="4">Severity 4 &amp; above</option>
        </select>

        <select
          value={ordering}
          onChange={(e) => updateFilter(setOrdering)(e.target.value)}
          aria-label="Sort issues"
        >
          <option value="-created_at">Newest First</option>
          <option value="-upvotes">Most Upvoted</option>
          <option value="-severity">Highest Severity</option>
          <option value="distance_km">Nearest Distance</option>
        </select>

        {(search ||
          categoryFilter ||
          countryFilter ||
          stateFilter ||
          cityFilter ||
          wardFilter ||
          statusFilter ||
          priorityFilter ||
          severityFilter ||
          ordering !== '-created_at') && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={clearAllFilters}
          >
            Reset
          </button>
        )}
      </section>

      {error && (
        <div className="alert alert-error alert-with-action" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={triggerReload}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="loading-state" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading civic issues...</p>
        </div>
      ) : error ? null : issues.length === 0 ? (
        <div className="empty-state">
          <h3>No matching issues found</h3>
          <p>
            There are currently no issues matching this filter combination.
          </p>
          <button type="button" className="btn btn-outline" onClick={clearAllFilters}>
            Show All Issues
          </button>
        </div>
      ) : (
        <>
          <div className="issues-grid">
            {issues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                canUpvote={isAuthenticated}
                upvotingId={upvotingId}
                onToggleUpvote={handleToggleUpvote}
                onOpen={(id) => onNavigate(`/issues/${id}`)}
              />
            ))}
          </div>

          <nav className="pager-bar" aria-label="Pagination">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={page <= 1}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(1, p - 1));
              }}
            >
              &larr; Previous
            </button>

            <span className="pager-info">
              Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} total)
            </span>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={page >= totalPages}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.min(totalPages, p + 1));
              }}
            >
              Next &rarr;
            </button>
          </nav>
        </>
      )}
    </main>
  );
}

export default ResidentDashboard;
