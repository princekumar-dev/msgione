import { getToken } from './auth';

const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
const API_BASE_PATH = new URL(API_BASE || '/', 'http://localhost').pathname.replace(/\/+$/, '');
const inFlightGetRequests = new Map();

if (typeof window !== 'undefined') {
  window.addEventListener('authStateChanged', () => {
    inFlightGetRequests.clear();
  });
}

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
  async delete(path, options = {}) {
    return this.del(path, options);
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
    const url = `${API_BASE}${requestPath}`;
    const method = (fetchOpts.method || 'GET').toUpperCase();
    const canDeduplicate = method === 'GET' && !fetchOpts.signal;
    const headerKey = Object.entries(headers)
      .map(([name, value]) => [name.toLowerCase(), String(value)])
      .sort(([left], [right]) => left.localeCompare(right));
    const requestKey = canDeduplicate
      ? JSON.stringify([url, headerKey, fetchOpts.credentials || '', fetchOpts.mode || ''])
      : null;

    if (requestKey && inFlightGetRequests.has(requestKey)) {
      return inFlightGetRequests.get(requestKey);
    }

    const requestPromise = (async () => {
      const res = await fetch(url, {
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
    })();

    if (!requestKey) return requestPromise;
    inFlightGetRequests.set(requestKey, requestPromise);
    try {
      return await requestPromise;
    } finally {
      if (inFlightGetRequests.get(requestKey) === requestPromise) {
        inFlightGetRequests.delete(requestKey);
      }
    }
  },
};
