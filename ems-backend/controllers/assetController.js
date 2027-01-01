import Asset, { ASSET_CATEGORIES, ASSET_STATUSES, ASSET_CONDITIONS } from '../models/Asset.js';

const DEFAULT_PREFIX = 'TSMG-AS-';

const sanitizePrefix = (rawPrefix) => {
  const cleaned = String(rawPrefix || DEFAULT_PREFIX)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return DEFAULT_PREFIX;
  return cleaned.endsWith('-') ? cleaned : `${cleaned}-`;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const computeNextAssetId = async (rawPrefix = DEFAULT_PREFIX) => {
  const prefix = sanitizePrefix(rawPrefix);
  const rx = new RegExp(`^${escapeRegex(prefix)}(\\d+)$`, 'i');
  const docs = await Asset.find({ assetId: rx }).select('assetId').lean();
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d.assetId || '').match(rx);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  let next = maxNum + 1;
  let candidate = `${prefix}${String(next).padStart(3, '0')}`;
  while (await Asset.exists({ assetId: candidate })) {
    next += 1;
    candidate = `${prefix}${String(next).padStart(3, '0')}`;
  }
  return candidate;
};

const safeDate = (val, fallback = null) => {
  if (!val) return fallback;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? fallback : d;
};

// GET /api/assets/next-id?prefix=TSMG-AS-
export const getNextAssetId = async (req, res) => {
  try {
    const prefix = sanitizePrefix(req.query.prefix || DEFAULT_PREFIX);
    const nextAssetId = await computeNextAssetId(prefix);
    res.json({ success: true, prefix, nextAssetId });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/assets/public/:assetId  (Public QR Scan Verification — read-only!)
export const getPublicAssetByCode = async (req, res) => {
  try {
    const code = String(req.params.assetId || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Invalid asset ID' });
    }
    const asset = await Asset.findOne({ assetId: code })
      .select('assetId name category brand model serialNumber purchaseDate warrantyUntil location assignedTo department condition status companyKey companyName companyLogo footerText updatedAt')
      .lean();
    if (!asset) {
      return res.status(404).json({ success: false, message: `Asset "${code}" not found.` });
    }
    res.json({ success: true, data: asset });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/assets
export const getAssets = async (req, res) => {
  try {
    const { search = '', category = '', status = '', condition = '' } = req.query;
    const filter = {};

    if (category && ASSET_CATEGORIES.includes(category)) filter.category = category;
    if (status && ASSET_STATUSES.includes(status)) filter.status = status;
    if (condition && ASSET_CONDITIONS.includes(condition)) filter.condition = condition;

    if (search && String(search).trim()) {
      const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { assetId: rx },
        { name: rx },
        { brand: rx },
        { model: rx },
        { serialNumber: rx },
        { location: rx },
        { assignedTo: rx },
        { department: rx },
        { vendor: rx }
      ];
    }

    const assets = await Asset.find(filter).sort({ createdAt: -1 }).lean();

    const [allAssets, nextAssetId] = await Promise.all([
      Asset.find({}, 'status purchaseValue').lean(),
      computeNextAssetId()
    ]);

    const stats = {
      total: allAssets.length,
      active: allAssets.filter((a) => ['Active', 'In Use'].includes(a.status)).length,
      maintenance: allAssets.filter((a) => a.status === 'Under Maintenance').length,
      spare: allAssets.filter((a) => a.status === 'Spare').length,
      totalValue: allAssets.reduce((sum, a) => sum + (Number(a.purchaseValue) || 0), 0)
    };

    res.json({ success: true, count: assets.length, stats, nextAssetId, data: assets });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/assets
export const createAsset = async (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      return res.status(400).json({ success: false, message: 'Asset name is required.' });
    }

    const manualId = String(body.assetId || '').trim().toUpperCase();
    let assetId = manualId || (await computeNextAssetId());

    let asset = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        asset = await Asset.create({
          assetId,
          name,
          category: ASSET_CATEGORIES.includes(body.category) ? body.category : 'Other',
          brand: String(body.brand || '').trim(),
          model: String(body.model || '').trim(),
          serialNumber: String(body.serialNumber || '').trim(),
          purchaseDate: safeDate(body.purchaseDate, new Date()),
          purchaseValue: Math.max(0, Number(body.purchaseValue) || 0),
          vendor: String(body.vendor || '').trim(),
          warrantyUntil: safeDate(body.warrantyUntil, null),
          location: String(body.location || 'Salem Office').trim(),
          assignedTo: String(body.assignedTo || '').trim(),
          department: String(body.department || '').trim(),
          condition: ASSET_CONDITIONS.includes(body.condition) ? body.condition : 'Good',
          status: ASSET_STATUSES.includes(body.status) ? body.status : 'Active',
          companyKey: String(body.companyKey || 'sm-groups').trim() || 'sm-groups',
          companyName: String(body.companyName || 'THE SM GROUPS®').trim() || 'THE SM GROUPS®',
          companyLogo: String(body.companyLogo || '/sm-groups-hd-logo.png').trim() || '/sm-groups-hd-logo.png',
          footerText: String(body.footerText || 'PROPERTY OF THE SM GROUPS®').trim() || 'PROPERTY OF THE SM GROUPS®',
          notes: String(body.notes || '').trim(),
          createdBy: req.user._id,
          createdByName: req.user.name || req.user.email || 'Admin'
        });
        break;
      } catch (err) {
        if (err?.code === 11000 && !manualId && attempt < 2) {
          assetId = await computeNextAssetId();
          continue;
        }
        if (err?.code === 11000) {
          return res.status(409).json({ success: false, message: `Asset ID "${assetId}" already exists.` });
        }
        throw err;
      }
    }

    res.status(201).json({
      success: true,
      message: `Asset ${asset.assetId} created with QR sticker!`,
      data: asset
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// PUT /api/assets/:id
export const updateAsset = async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id);
    if (!asset) {
      return res.status(404).json({ success: false, message: 'Asset not found.' });
    }

    const body = req.body || {};
    if (body.assetId !== undefined) {
      const nextCode = String(body.assetId || '').trim().toUpperCase();
      if (!nextCode) return res.status(400).json({ success: false, message: 'Asset ID cannot be empty.' });
      if (nextCode !== asset.assetId) {
        const conflict = await Asset.exists({ assetId: nextCode, _id: { $ne: asset._id } });
        if (conflict) {
          return res.status(409).json({ success: false, message: `Asset ID "${nextCode}" already exists.` });
        }
        asset.assetId = nextCode;
      }
    }
    if (body.name !== undefined) {
      const trimmed = String(body.name || '').trim();
      if (!trimmed) return res.status(400).json({ success: false, message: 'Asset name cannot be empty.' });
      asset.name = trimmed;
    }
    if (body.category && ASSET_CATEGORIES.includes(body.category)) asset.category = body.category;
    if (body.brand !== undefined) asset.brand = String(body.brand || '').trim();
    if (body.model !== undefined) asset.model = String(body.model || '').trim();
    if (body.serialNumber !== undefined) asset.serialNumber = String(body.serialNumber || '').trim();
    if (body.purchaseDate !== undefined) asset.purchaseDate = safeDate(body.purchaseDate, asset.purchaseDate);
    if (body.purchaseValue !== undefined) asset.purchaseValue = Math.max(0, Number(body.purchaseValue) || 0);
    if (body.vendor !== undefined) asset.vendor = String(body.vendor || '').trim();
    if (body.warrantyUntil !== undefined) asset.warrantyUntil = safeDate(body.warrantyUntil, null);
    if (body.location !== undefined) asset.location = String(body.location || '').trim();
    if (body.assignedTo !== undefined) asset.assignedTo = String(body.assignedTo || '').trim();
    if (body.department !== undefined) asset.department = String(body.department || '').trim();
    if (body.condition && ASSET_CONDITIONS.includes(body.condition)) asset.condition = body.condition;
    if (body.status && ASSET_STATUSES.includes(body.status)) asset.status = body.status;
    if (body.companyKey !== undefined) asset.companyKey = String(body.companyKey || 'sm-groups').trim() || 'sm-groups';
    if (body.companyName !== undefined) asset.companyName = String(body.companyName || 'THE SM GROUPS®').trim() || 'THE SM GROUPS®';
    if (body.companyLogo !== undefined) asset.companyLogo = String(body.companyLogo || '/sm-groups-hd-logo.png').trim() || '/sm-groups-hd-logo.png';
    if (body.footerText !== undefined) asset.footerText = String(body.footerText || 'PROPERTY OF THE SM GROUPS®').trim() || 'PROPERTY OF THE SM GROUPS®';
    if (body.notes !== undefined) asset.notes = String(body.notes || '').trim();

    await asset.save();
    res.json({ success: true, message: `Asset ${asset.assetId} updated.`, data: asset });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE /api/assets/:id
export const deleteAsset = async (req, res) => {
  try {
    const asset = await Asset.findByIdAndDelete(req.params.id);
    if (!asset) {
      return res.status(404).json({ success: false, message: 'Asset not found.' });
    }
    res.json({ success: true, message: `Asset ${asset.assetId} deleted.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
