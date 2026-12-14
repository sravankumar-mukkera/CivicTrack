const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/';

export const BASE_URL = RAW_BASE_URL.endsWith('/')
  ? RAW_BASE_URL
  : `${RAW_BASE_URL}/`;

export const apiUrl = (path) => `${BASE_URL}${String(path).replace(/^\/+/, '')}`;

const ACCESS_TOKEN_KEY = 'jwt_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function getCookie(name) {
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie ? document.cookie.split('; ') : [];
  for (const part of parts) {
    if (part.startsWith(prefix)) {
      const raw = decodeURIComponent(part.slice(prefix.length));
      if (raw && raw !== 'undefined' && raw !== 'null') {
        return raw;
      }
    }
  }
  return undefined;
}

function setCookie(name, value, maxAge = COOKIE_MAX_AGE_SECONDS) {
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(
    value
  )}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

function removeCookie(name) {
  document.cookie = `${encodeURIComponent(name)}=; path=/; max-age=0; SameSite=Lax`;
}

export function getAccessToken() {
  return getCookie(ACCESS_TOKEN_KEY);
}

export function getRefreshToken() {
  return getCookie(REFRESH_TOKEN_KEY);
}

export function setTokens(access, refresh) {
  if (access) {
    setCookie(ACCESS_TOKEN_KEY, access);
  }
  if (refresh) {
    setCookie(REFRESH_TOKEN_KEY, refresh);
  }
}

export function clearAuthStorage() {
  removeCookie(ACCESS_TOKEN_KEY);
  removeCookie(REFRESH_TOKEN_KEY);
}

export function extractFieldErrors(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {};
  }
  const fields = {};
  Object.entries(data).forEach(([key, value]) => {
    if (key === 'detail' || key === 'message' || key === 'non_field_errors') {
      return;
    }
    fields[key] = Array.isArray(value) ? value.join(' ') : String(value);
  });
  return fields;
}

export function extractErrorMessage(data, statusCode) {
  if (!data) {
    return `Request failed with status ${statusCode}.`;
  }
  if (typeof data === 'string') {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map((item) => extractErrorMessage(item, statusCode)).join(' ');
  }
  if (typeof data.detail === 'string') {
    return data.detail;
  }
  if (typeof data.message === 'string') {
    return data.message;
  }
  if (data.non_field_errors) {
    return extractErrorMessage(data.non_field_errors, statusCode);
  }

  const fieldErrors = Object.entries(data)
    .map(([field, messages]) => {
      const msg = Array.isArray(messages) ? messages.join(', ') : String(messages);
      const label = field.replace(/_/g, ' ');
      return `${label}: ${msg}`;
    })
    .filter(Boolean);

  if (fieldErrors.length > 0) {
    return fieldErrors.join(' | ');
  }

  return `Request failed with status ${statusCode}.`;
}

let refreshPromise = null;

async function refreshAccessToken() {
  const refresh = getRefreshToken();
  if (!refresh) {
    return null;
  }

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch(apiUrl('users/token/refresh/'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh }),
        });

        if (!response.ok) {
          clearAuthStorage();
          window.dispatchEvent(new CustomEvent('civictrack:auth-expired'));
          return null;
        }

        const data = await response.json();
        setTokens(data.access, data.refresh || refresh);
        return data.access;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function apiRequest(endpoint, options = {}) {
  const { auth = true, _retried = false, headers = {}, ...rest } = options;
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  const token = auth ? getAccessToken() : undefined;

  const isFormData = rest.body instanceof FormData;
  const requestHeaders = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...headers,
  };

  if (token !== undefined) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(apiUrl(cleanEndpoint), {
      ...rest,
      headers: requestHeaders,
    });
  } catch {
    throw new Error(
      'Unable to reach the server. Please check that the Django backend is running.'
    );
  }

  if (response.status === 401 && auth && !_retried && getRefreshToken()) {
    const newAccessToken = await refreshAccessToken();
    if (newAccessToken) {
      return apiRequest(cleanEndpoint, {
        ...options,
        _retried: true,
      });
    }
  }

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const error = new Error(extractErrorMessage(data, response.status));
    error.status = response.status;
    error.data = data;
    error.fieldErrors = extractFieldErrors(data);
    throw error;
  }

  return data;
}

export const authApi = {
  register(payload) {
    return apiRequest('users/register/', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload),
    });
  },
  login(payload) {
    return apiRequest('users/login/', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload),
    });
  },
  logout(refresh) {
    return apiRequest('users/logout/', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ refresh }),
    });
  },
  getProfile() {
    return apiRequest('users/profile/');
  },
};

export const issuesApi = {
  getWards() {
    return apiRequest('wards/');
  },
  getLocations() {
    return apiRequest('locations/');
  },
  list(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.set(key, value);
      }
    });
    const qs = query.toString();
    return apiRequest(`issues/${qs ? `?${qs}` : ''}`);
  },
  get(id) {
    return apiRequest(`issues/${id}/`);
  },
  create(payload) {
    return apiRequest('issues/', {
      method: 'POST',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    });
  },
  mine() {
    return apiRequest('issues/mine/');
  },
  update(id, payload) {
    return apiRequest(`issues/${id}/edit/`, {
      method: 'PATCH',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    });
  },
  withdraw(id) {
    return apiRequest(`issues/${id}/withdraw/`, {
      method: 'DELETE',
    });
  },
  getUpdates(id) {
    return apiRequest(`issues/${id}/updates/`);
  },
  addUpdate(id, message) {
    return apiRequest(`issues/${id}/updates/`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },
  upvote(id) {
    return apiRequest(`issues/${id}/upvote/`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  removeUpvote(id) {
    return apiRequest(`issues/${id}/upvote/remove/`, {
      method: 'DELETE',
    });
  },
  officerQueue(statusFilter) {
    const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    return apiRequest(`issues/officer/queue/${qs}`);
  },
  officerDashboard() {
    return apiRequest('issues/officer/dashboard/');
  },
  verifyIssue(id, payload) {
    return apiRequest(`issues/${id}/verify/`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  forwardIssue(id, message = '') {
    return apiRequest(`issues/${id}/forward/`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },
  resolveIssue(id, message = '') {
    return apiRequest(`issues/${id}/resolve/`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },
  rejectIssue(id, message) {
    return apiRequest(`issues/${id}/reject/`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },
};
