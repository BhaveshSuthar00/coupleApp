import { clearTokens, getAccessToken, getRefreshToken, setTokens } from './storage.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

let refreshInFlight = null;

async function refreshTokens() {
  if (refreshInFlight) return refreshInFlight;
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  refreshInFlight = (async () => {
    const refreshed = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!refreshed.ok) {
      clearTokens();
      return false;
    }
    const data = await refreshed.json();
    setTokens(data);
    return true;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

async function raw(path, options = {}, retry = true) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && options.body && typeof options.body === 'object') {
    headers['Content-Type'] = 'application/json';
  }
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      ...options,
      headers,
      body:
        options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
          ? JSON.stringify(options.body)
          : options.body,
    });
  } catch (e) {
    const err = new Error('api_unreachable');
    err.cause = e;
    throw err;
  }
  if (res.status === 401 && retry && getRefreshToken() && path !== '/auth/refresh') {
    const ok = await refreshTokens();
    if (ok) return raw(path, options, false);
  }
  const data = await res.json().catch(() => ({}));
  if (path.startsWith('/chat')) {
    console.log('[chat] api response', { path, status: res.status, ok: res.ok, error: data.error, message: data.message });
  }
  if (!res.ok) {
    const err = new Error(data.error || data.code || res.statusText);
    err.payload = data;
    err.status = res.status;
    if (path.startsWith('/chat')) {
      console.error('[chat] api fail', { path, status: res.status, payload: data });
    }
    throw err;
  }
  return data;
}

export const api = {
  get: (path) => raw(path),
  post: (path, body) => raw(path, { method: 'POST', body }),
  put: (path, body) => raw(path, { method: 'PUT', body }),
  del: (path) => raw(path, { method: 'DELETE' }),
};
