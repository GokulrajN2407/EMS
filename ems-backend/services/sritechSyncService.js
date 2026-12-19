import Product from '../models/Product.js';

const SRITECH_API_BASE = process.env.SRITECH_API_URL || 'https://api.sritechengg.in';

const parsePrice = (val) => Number(String(val ?? 0).replace(/[^\d.]/g, '')) || 0;

export const mapSriTechProduct = (p = {}) => ({
  externalId: String(p._id || ''),
  sku: String(p.sku || '').trim(),
  slug: String(p.slug || '').trim(),
  name: String(p.name || '').trim(),
  sellingPrice: parsePrice(p.price),
  mrp: Number(p.mrp || p.originalPrice || 0) || 0,
  discountPercent: Number(p.discountPercent || 0) || 0,
  gstPercent: Number(p.gstPercent || 0) || 0,
  shippingCharge: Number(p.shippingCharge || 0) || 0,
  stock: Number(p.stock || 0) || 0,
  category: String(p.category || 'stoves').trim(),
  burnerSize: String(p.burnerSize || '').trim(),
  weight: String(p.stoveWeight || '').trim(),
  dimensions: String(p.dimensions || '').trim(),
  material: String(p.material || '').trim(),
  fuelType: String(p.fuelType || '').trim(),
  cookingCapacity: String(p.cookingCapacity || '').trim(),
  shortDescription: String(p.shortDescription || '').trim()
});

/**
 * Fetch live SriTech products from https://api.sritechengg.in/api/products with no-store cache bypass.
 */
export const fetchSriTechProducts = async () => {
  const response = await fetch(`${SRITECH_API_BASE}/api/products?t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'Cache-Control': 'no-store'
    }
  });

  if (!response.ok) {
    throw new Error(`SriTech API failed: ${response.status}`);
  }

  const raw = await response.json();
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.products) ? raw.products : [];
  return list.map(mapSriTechProduct).filter((item) => item.name);
};

/**
 * Fetch a single SriTech product by MongoDB _id or slug.
 */
export const fetchSriTechProductById = async (idOrSlug) => {
  const response = await fetch(
    `${SRITECH_API_BASE}/api/products/${encodeURIComponent(idOrSlug)}?t=${Date.now()}`,
    {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store'
      }
    }
  );

  if (!response.ok) {
    throw new Error(`SriTech product fetch failed: ${response.status}`);
  }

  const raw = await response.json();
  return mapSriTechProduct(raw?.product || raw);
};

/**
 * Upsert all SriTech products into EMS Product collection keyed by externalId or sku.
 */
export const syncSriTechProductsToDb = async () => {
  const mapped = await fetchSriTechProducts();
  let createdCount = 0;
  let updatedCount = 0;
  const now = new Date();

  for (const item of mapped) {
    const specsParts = [
      item.burnerSize ? `Burner: ${item.burnerSize}` : '',
      item.weight ? `Weight: ${item.weight}` : '',
      item.dimensions ? `Dim: ${item.dimensions}` : '',
      item.material ? `Material: ${item.material}` : '',
      item.cookingCapacity ? `Capacity: ${item.cookingCapacity}` : ''
    ].filter(Boolean);

    const orConditions = [];
    if (item.externalId) orConditions.push({ externalId: item.externalId });
    if (item.sku) orConditions.push({ sku: item.sku });

    const existing = orConditions.length > 0 ? await Product.findOne({ $or: orConditions }) : null;

    const modelCodeMatch = item.name.match(/\b(M\d+|SRI-[A-Z0-9]+)\b/i)?.[0] || item.sku;
    const fields = {
      externalId: item.externalId || undefined,
      sku: item.sku,
      barcode: item.sku || modelCodeMatch || '',
      slug: item.slug,
      name: item.name,
      categoryName: item.category || 'stoves',
      image: Array.isArray(item.images) && item.images[0] ? item.images[0] : undefined,
      price: item.sellingPrice,
      mrp: item.mrp,
      discountPercent: item.discountPercent,
      gstPercent: item.gstPercent,
      shippingCharge: item.shippingCharge,
      modelCode: modelCodeMatch || '',
      notes: specsParts.join(' | '),
      source: 'sritech',
      isAutoCreated: false,
      lastSyncedAt: now
    };

    if (existing) {
      // Only sync stove name/details/pricing — keep EMS warehouse stock completely separate
      await Product.updateOne({ _id: existing._id }, { $set: fields });
      updatedCount++;
    } else {
      await Product.create({
        ...fields,
        stock: 0,
        openingStock: 0,
        stockIn: 0,
        stockOut: 0,
        warehouseStock: 0,
        requirements: 0,
        isAutoCreated: false
      });
      createdCount++;
    }
  }

  return {
    syncedCount: mapped.length,
    createdCount,
    updatedCount,
    syncedAt: now.toISOString(),
    products: mapped
  };
};

const getSriTechAdminToken = async () => {
  const username = process.env.SRITECH_ADMIN_USERNAME;
  const password = process.env.SRITECH_ADMIN_PASSWORD;
  if (!username || !password) {
    throw new Error('SRITECH_ADMIN_USERNAME and SRITECH_ADMIN_PASSWORD are not configured in .env');
  }

  const res = await fetch(`${SRITECH_API_BASE}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  if (!res.ok) {
    throw new Error(`SriTech admin login failed: ${res.status}`);
  }
  const data = await res.json();
  if (!data?.token) {
    throw new Error('SriTech admin login did not return a token');
  }
  return data.token;
};

/**
 * Optional: Update SriTech product stock/details (requires SRITECH_ADMIN_USERNAME & SRITECH_ADMIN_PASSWORD in .env).
 */
export const updateSriTechStock = async (productId, payload) => {
  const token = await getSriTechAdminToken();
  const res = await fetch(`${SRITECH_API_BASE}/api/products/${encodeURIComponent(productId)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    throw new Error(`SriTech stock update failed: ${res.status}`);
  }
  return res.json();
};

/**
 * Optional: Restock (+N units) on SriTech.
 */
export const restockSriTechProduct = async (productId, quantityToAdd) => {
  const token = await getSriTechAdminToken();
  const res = await fetch(`${SRITECH_API_BASE}/api/products/${encodeURIComponent(productId)}/restock`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ quantityToAdd: Number(quantityToAdd) || 0 })
  });
  if (!res.ok) {
    throw new Error(`SriTech restock failed: ${res.status}`);
  }
  return res.json();
};
