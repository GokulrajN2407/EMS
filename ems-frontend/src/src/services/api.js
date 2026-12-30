import axios from 'axios';

// Backend API Base URL
const PROD_BACKEND = 'https://api.thesmgroups.com/api';

const getApiBaseUrl = () => {
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
    if (isLocalhost) {
      if (import.meta.env.VITE_DEV_API_URL) {
        return import.meta.env.VITE_DEV_API_URL;
      }
      if (import.meta.env.VITE_API_URL && (import.meta.env.VITE_API_URL.includes('localhost') || import.meta.env.VITE_API_URL.includes('127.0.0.1'))) {
        return import.meta.env.VITE_API_URL;
      }
      return 'http://localhost:5006/api';
    }
  }
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  return PROD_BACKEND;
};

const baseURL = getApiBaseUrl();

// In-Memory Fast Cache Store for Instant Page Switching
const apiCache = new Map();
const CACHE_TTL = 3 * 60 * 1000; // 3 minutes cache validity

export const clearApiCache = (pattern) => {
  if (!pattern) {
    apiCache.clear();
  } else {
    for (const key of apiCache.keys()) {
      if (key.includes(pattern)) {
        apiCache.delete(key);
      }
    }
  }
};

const API = axios.create({
  baseURL,
  timeout: 90000,
});

// Cache key helper
const getCacheKey = (config) => {
  const method = (config.method || 'get').toLowerCase();
  const url = config.url || '';
  const params = config.params ? JSON.stringify(config.params) : '';
  return `${method}:${url}:${params}`;
};

// Add auth token to requests and check in-memory fast cache
API.interceptors.request.use((config) => {
  const user = JSON.parse(localStorage.getItem('userInfo'));
  if (user && user.token) {
    config.headers.Authorization = `Bearer ${user.token}`;
  }

  // Fast In-Memory Cache for GET requests
  const method = (config.method || 'get').toLowerCase();
  const reqUrl = String(config.url || '');
  const isRealtimeEndpoint = reqUrl.includes('/commerce/') || reqUrl.includes('/products');
  const isBinaryResponse = config.responseType === 'blob' || config.responseType === 'arraybuffer';
  const skipCache = isBinaryResponse || isRealtimeEndpoint || config.headers?.['x-skip-cache'] === 'true' || config.params?.skipCache;

  if (method === 'get' && !skipCache) {
    const key = getCacheKey(config);
    const cached = apiCache.get(key);
    if (cached && (Date.now() - cached.timestamp < CACHE_TTL)) {
      config.__fromCache = true;
      config.adapter = async () => ({
        data: JSON.parse(JSON.stringify(cached.data)),
        status: 200,
        statusText: 'OK',
        headers: { ...cached.headers },
        config,
        request: {}
      });
    }
  }

  return config;
}, (error) => {
  return Promise.reject(error);
});

// Interceptor to handle responses, caching, automatic retries, and session expiration safely
API.interceptors.response.use(
  (response) => {
    const config = response.config;
    const method = (config?.method || 'get').toLowerCase();

    // Cache successful JSON GET responses received over the network (never cache binary/blob downloads!)
    const isBinary =
      config?.responseType === 'blob' ||
      config?.responseType === 'arraybuffer' ||
      (typeof Blob !== 'undefined' && response.data instanceof Blob) ||
      (typeof ArrayBuffer !== 'undefined' && response.data instanceof ArrayBuffer);
    if (method === 'get' && config && !config.__fromCache && response.status === 200 && !isBinary) {
      const key = getCacheKey(config);
      apiCache.set(key, {
        data: response.data,
        headers: response.headers,
        timestamp: Date.now()
      });
    }

    // Any mutating action (POST, PUT, DELETE, PATCH) automatically clears the cache
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
      clearApiCache();
    }

    return response;
  },
  async (error) => {
    const config = error.config;

    const isNetworkError = !error.response && (error.message === 'Network Error' || error.code === 'ERR_NETWORK');

    // Automatic retry for timeouts or network errors
    const isTimeout = error.code === 'ECONNABORTED' || error.message?.includes('timeout');
    const isServerWaking = [502, 503, 504].includes(error.response?.status);

    if (config && (isTimeout || isServerWaking || isNetworkError)) {
      config.__retryCount = config.__retryCount || 0;
      if (config.__retryCount < 2) {
        config.__retryCount += 1;
        const delay = config.__retryCount * 2000;
        await new Promise((resolve) => setTimeout(resolve, delay));
        return API(config);
      }
    }

    if (error.response && !error.config?.url?.includes('/canva')) {
      if (error.response.status === 401) {
        clearApiCache();
        let storedUser = null;
        try {
          storedUser = JSON.parse(localStorage.getItem('userInfo'));
        } catch {
          storedUser = null;
        }
        const isKarthi =
          String(storedUser?.employeeId || storedUser?.staffId || '').trim().toUpperCase() === 'TSMG026' ||
          String(storedUser?.name || '').trim().toLowerCase() === 'karthi';
        const currentPath = window.location.pathname;
        if (
          !isKarthi &&
          currentPath !== '/login' &&
          !currentPath.startsWith('/verify') &&
          !currentPath.startsWith('/welder') &&
          !currentPath.startsWith('/scan')
        ) {
          localStorage.removeItem('userInfo');
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export default API;
