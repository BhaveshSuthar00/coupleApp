import { clearTokens, getAccessToken, getRefreshToken, setTokens } from './storage.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

async function raw(path, options = {}, retry = true) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && options.body && typeof options.body === 'object') {
    headers['Content-Type'] = 'application/json';
  }
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers,
    body:
      options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body,
  });
  if (res.status === 401 && retry && getRefreshToken() && path !== '/auth/refresh') {
    const refreshed = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: getRefreshToken() }),
    });
    if (refreshed.ok) {
      const data = await refreshed.json();
      setTokens(data);
      return raw(path, options, false);
    }
    clearTokens();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || res.statusText);
    err.payload = data;
    err.status = res.status;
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
