import { getToken } from './auth';

const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
const API_BASE_PATH = new URL(API_BASE || '/', 'http://localhost').pathname.replace(/\/+$/, '');

export default {
  async get(path, options = {}) {
    return this.request(path, { ...options, method: 'GET' });
  },
  async post(path, body, options = {}) {
    return this.request(path, { ...options, method: 'POST', body });
  },
  async put(path, body, options = {}) {
    return this.request(path, { ...options, method: 'PUT', body });
  },
  async patch(path, body, options = {}) {
    return this.request(path, { ...options, method: 'PATCH', body });
  },
  async del(path, options = {}) {
    return this.request(path, { ...options, method: 'DELETE' });
  },
  async request(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...opts.headers };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const requestPath = API_BASE_PATH && path.startsWith(`${API_BASE_PATH}/`)
      ? path.slice(API_BASE_PATH.length)
      : path;
    const fetchOpts = { ...opts };
    if (fetchOpts.cache === false) {
      fetchOpts.cache = 'no-store';
    } else if (typeof fetchOpts.cache === 'boolean') {
      delete fetchOpts.cache;
    }
    const res = await fetch(`${API_BASE}${requestPath}`, {
      ...fetchOpts,
      headers,
      body: fetchOpts.body ? JSON.stringify(fetchOpts.body) : undefined,
    });

    let data;
    try {
      data = await res.json();
    } catch {
      data = {};
    }

    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  },
};
