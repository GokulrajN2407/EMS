import API from '../services/api';

const STORAGE_KEY = 'ems_sritech_catalog_v1';
let cachedProducts = null;
let lastFetchedAt = 0;
let pendingPromise = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

export const getCachedSriTechProducts = () => {
  if (Array.isArray(cachedProducts) && cachedProducts.length > 0) return cachedProducts;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.products) && parsed.products.length > 0) {
        cachedProducts = parsed.products;
        lastFetchedAt = parsed.fetchedAt || 0;
        return cachedProducts;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [];
};

export const fetchSriTechLiveCached = async (force = false) => {
  const existing = getCachedSriTechProducts();
  const now = Date.now();
  if (!force && existing.length > 0 && now - lastFetchedAt < CACHE_TTL_MS) {
    return existing;
  }
  if (!pendingPromise) {
    pendingPromise = API.get(`/products/sritech-live?t=${now}`)
      .then((res) => {
        if (Array.isArray(res.data?.products) && res.data.products.length > 0) {
          cachedProducts = res.data.products;
          lastFetchedAt = Date.now();
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ products: cachedProducts, fetchedAt: lastFetchedAt }));
          } catch {
            // Ignore quota errors
          }
        }
        return cachedProducts || [];
      })
      .catch(() => existing)
      .finally(() => {
        pendingPromise = null;
      });
  }
  return pendingPromise;
};
