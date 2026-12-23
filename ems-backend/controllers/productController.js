import Product from '../models/Product.js';
import StoveManifest from '../models/StoveManifest.js';
import SystemSetting from '../models/SystemSetting.js';
import Category from '../models/Category.js';
import mongoose from 'mongoose';
import {
  fetchSriTechProducts,
  syncSriTechProductsToDb
} from '../services/sritechSyncService.js';
import { recalculateProductStock, pushStockLog } from '../utils/stockLedgerHelper.js';

/**
 * @desc Get all products & stoves
 * @route GET /api/products
 */
export const getProducts = async (req, res) => {
  try {
    const { category, search, page, limit, isStove } = req.query;
    const andConditions = [
      {
        $or: [
          { source: 'sritech' },
          {
            isAutoCreated: { $ne: true },
            source: { $ne: 'billing' },
            barcode: { $not: /^PRD/i }
          }
        ]
      }
    ];

    if (category && mongoose.Types.ObjectId.isValid(category)) {
      andConditions.push({ category });
    }

    if (isStove === 'true') {
      andConditions.push({
        $or: [
          { modelCode: { $exists: true, $ne: '' } },
          { name: { $regex: /stove|turbo|eco|rocket/i } }
        ]
      });
    }

    if (search && search.trim()) {
      const s = search.trim();
      const regex = new RegExp(s, 'i');
      andConditions.push({
        $or: [
          { name: regex },
          { barcode: regex },
          { modelCode: regex },
          { categoryName: regex }
        ]
      });
    }

    const query = { $and: andConditions };

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 350;
    const skip = (pageNum - 1) * limitNum;

    const [rawProducts, total] = await Promise.all([
      Product.find(query)
        .populate('category', 'name')
        .sort({ updatedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Product.countDocuments(query)
    ]);

    const products = rawProducts.map((p) => recalculateProductStock({ ...p }));

    res.json({
      products,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching products', error: error.message });
  }
};

/**
 * @desc Get single product by ID
 * @route GET /api/products/:id
 */
export const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).populate('category', 'name').lean();
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json(recalculateProductStock({ ...product }));
  } catch (error) {
    res.status(500).json({ message: 'Error fetching product', error: error.message });
  }
};

/**
 * @desc Update multichannel demand & warehouse stock
 * @route PUT /api/products/:id/flipkart-demand
 */
export const updateMultichannelDemand = async (req, res) => {
  try {
    const {
      warehouseStock,
      stock,
      flipkartDemand,
      amazonDemand,
      marketingDemand,
      multichannelDemand
    } = req.body;

    const update = {};
    if (warehouseStock !== undefined) update.warehouseStock = Number(warehouseStock) || 0;
    if (stock !== undefined) update.stock = Number(stock) || 0;
    if (flipkartDemand !== undefined) update.flipkartDemand = Number(flipkartDemand) || 0;
    if (amazonDemand !== undefined) update.amazonDemand = Number(amazonDemand) || 0;
    if (marketingDemand !== undefined) update.marketingDemand = Number(marketingDemand) || 0;
    if (multichannelDemand && typeof multichannelDemand === 'object') {
      update.multichannelDemand = multichannelDemand;
    }

    const updated = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true }
    ).populate('category', 'name');

    if (!updated) return res.status(404).json({ message: 'Product not found' });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Error updating product demand', error: error.message });
  }
};

/**
 * @desc Create a new product
 * @route POST /api/products
 */
export const createProduct = async (req, res) => {
  try {
    const {
      name,
      barcode,
      category,
      categoryName,
      price,
      stock,
      unit,
      warehouseStock,
      modelCode,
      notes,
      image,
      images
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Product name is required' });
    }

    let resolvedCategoryName = categoryName || '';
    if (category && mongoose.Types.ObjectId.isValid(category) && !resolvedCategoryName) {
      const cat = await Category.findById(category).select('name').lean();
      if (cat) resolvedCategoryName = cat.name;
    }

    const initialStock = Math.max(0, Number(stock) || 0);
    const product = await Product.create({
      name: name.trim(),
      barcode: barcode ? barcode.trim() : undefined,
      category: category && mongoose.Types.ObjectId.isValid(category) ? category : undefined,
      categoryName: resolvedCategoryName,
      price: Number(price) || 0,
      openingStock: initialStock,
      stock: initialStock,
      unit: unit || 'pcs',
      warehouseStock: warehouseStock !== undefined ? Math.max(0, Number(warehouseStock) || 0) : initialStock,
      modelCode: modelCode || '',
      notes: notes || '',
      image: image || '',
      images: Array.isArray(images) ? images : [],
      createdBy: req.user?._id
    });

    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ message: 'Error creating product', error: error.message });
  }
};

/**
 * @desc Update product
 * @route PUT /api/products/:id
 */
export const updateProduct = async (req, res) => {
  try {
    const { _id, ...updateData } = req.body || {};
    if (!updateData.category || !mongoose.Types.ObjectId.isValid(updateData.category)) {
      delete updateData.category;
    }
    if (updateData.barcode !== undefined) {
      updateData.barcode = String(updateData.barcode).trim();
      if (!updateData.barcode) delete updateData.barcode;
    }
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    if (updateData.price !== undefined) product.price = Number(updateData.price) || 0;
    if (updateData.name !== undefined) product.name = String(updateData.name).trim();
    if (updateData.barcode !== undefined) product.barcode = updateData.barcode;
    if (updateData.category !== undefined) product.category = updateData.category;
    if (updateData.categoryName !== undefined) product.categoryName = updateData.categoryName;
    if (updateData.image !== undefined) product.image = updateData.image;
    if (updateData.modelCode !== undefined) product.modelCode = updateData.modelCode;
    if (updateData.notes !== undefined) product.notes = updateData.notes;

    if (updateData.openingStock !== undefined) {
      product.openingStock = Math.max(0, Number(updateData.openingStock) || 0);
    } else if (updateData.stock !== undefined) {
      product.openingStock = Math.max(0, Number(updateData.stock) || 0);
    }

    recalculateProductStock(product);
    await product.save();
    await product.populate('category', 'name');

    res.json(product);
  } catch (error) {
    res.status(500).json({ message: 'Error updating product', error: error.message });
  }
};

/**
 * @desc Delete product
 * @route DELETE /api/products/:id
 */
export const deleteProduct = async (req, res) => {
  try {
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Product not found' });
    res.json({ success: true, message: 'Product deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting product', error: error.message });
  }
};

/**
 * @desc Get manifest sequence number
 * @route GET /api/products/manifest-sequence
 */
export const getManifestSequence = async (req, res) => {
  try {
    let doc = await SystemSetting.findOne({ key: 'manifest_doc_sequence' }).lean();
    if (!doc) {
      doc = await SystemSetting.create({ key: 'manifest_doc_sequence', value: 1 });
    }
    res.json({ sequence: Number(doc.value) || 1 });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching manifest sequence', error: error.message });
  }
};

/**
 * @desc Increment manifest sequence number
 * @route POST /api/products/manifest-sequence/increment
 */
export const incrementManifestSequence = async (req, res) => {
  try {
    const doc = await SystemSetting.findOneAndUpdate(
      { key: 'manifest_doc_sequence' },
      { $inc: { value: 1 } },
      { upsert: true, new: true }
    );
    res.json({ sequence: Number(doc.value) || 1 });
  } catch (error) {
    res.status(500).json({ message: 'Error incrementing manifest sequence', error: error.message });
  }
};

/**
 * @desc Save stove manifest log
 * @route POST /api/products/manifests
 */
export const saveStoveManifest = async (req, res) => {
  try {
    const manifest = await StoveManifest.create({
      ...req.body,
      createdBy: req.user?._id
    });
    res.status(201).json(manifest);
  } catch (error) {
    res.status(500).json({ message: 'Error saving manifest', error: error.message });
  }
};

/**
 * @desc Get stove manifests
 * @route GET /api/products/manifests
 */
export const getStoveManifests = async (req, res) => {
  try {
    const manifests = await StoveManifest.find({}).sort({ createdAt: -1 }).limit(200).lean();
    res.json(manifests);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching manifests', error: error.message });
  }
};

/**
 * @desc Update manifest sequence explicitly
 * @route PUT /api/products/manifest-sequence
 */
export const updateManifestSequence = async (req, res) => {
  try {
    const seq = Number(req.body?.sequence) || 1;
    const doc = await SystemSetting.findOneAndUpdate(
      { key: 'manifest_doc_sequence' },
      { $set: { value: seq } },
      { upsert: true, new: true }
    );
    res.json({ sequence: Number(doc.value) || 1 });
  } catch (error) {
    res.status(500).json({ message: 'Error updating manifest sequence', error: error.message });
  }
};

/**
 * @desc Delete single stove manifest
 * @route DELETE /api/products/manifests/:id
 */
export const deleteStoveManifest = async (req, res) => {
  try {
    await StoveManifest.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Manifest deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting manifest', error: error.message });
  }
};

/**
 * @desc Reset all manifests and reset sequence to 1
 * @route DELETE /api/products/manifests-reset
 */
export const resetStoveManifests = async (req, res) => {
  try {
    await StoveManifest.deleteMany({});
    await SystemSetting.findOneAndUpdate(
      { key: 'manifest_doc_sequence' },
      { $set: { value: 1 } },
      { upsert: true }
    );
    res.json({ success: true, message: 'Manifests reset to 1' });
  } catch (error) {
    res.status(500).json({ message: 'Error resetting manifests', error: error.message });
  }
};

/**
 * @desc Fetch live SriTech products with Cache-Control: no-store
 * @route GET /api/products/sritech-live
 */
export const getSriTechLiveProducts = async (req, res) => {
  try {
    // 1. Serve stored SriTech products from EMS MongoDB immediately (fast, 2ms)
    const stored = await Product.find({ source: 'sritech' }).sort({ name: 1 }).lean();
    if (stored.length > 0) {
      // Background refresh from SriTech API only if > 5 minutes since last sync
      const latestSync = stored.reduce((max, p) => Math.max(max, p.lastSyncedAt ? new Date(p.lastSyncedAt).getTime() : 0), 0);
      if (Date.now() - latestSync > 5 * 60 * 1000) {
        syncSriTechProductsToDb().catch(() => {});
      }
      return res.json({
        success: true,
        count: stored.length,
        fetchedAt: new Date(latestSync || Date.now()).toISOString(),
        products: stored.map((p) => ({
          externalId: p.externalId || String(p._id),
          sku: p.sku || p.modelCode || '',
          slug: p.slug || '',
          name: p.name,
          sellingPrice: Number(p.price || 0),
          mrp: Number(p.mrp || 0),
          discountPercent: Number(p.discountPercent || 0),
          gstPercent: Number(p.gstPercent || 0),
          stock: Number(p.stock || 0),
          category: p.categoryName || 'stoves',
          weight: (p.notes || '').match(/Weight:\s*([^|]+)/i)?.[1]?.trim() || '',
          dimensions: (p.notes || '').match(/Dim:\s*([^|]+)/i)?.[1]?.trim() || ''
        }))
      });
    }

    // 2. First-time seed: fetch from SriTech API and store in MongoDB
    const result = await syncSriTechProductsToDb();
    res.json({
      success: true,
      count: result.products.length,
      fetchedAt: result.syncedAt,
      products: result.products
    });
  } catch (error) {
    res.status(502).json({
      message: 'Failed to fetch SriTech products',
      error: error.message
    });
  }
};

/**
 * @desc Sync & upsert SriTech live catalog into EMS Products
 * @route POST /api/products/sync-sritech
 */
export const syncSriTechProducts = async (req, res) => {
  try {
    const result = await syncSriTechProductsToDb();
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      message: `Synced ${result.syncedCount} SriTech products (${result.createdCount} new, ${result.updatedCount} updated).`,
      ...result
    });
  } catch (error) {
    res.status(502).json({
      message: 'Failed to sync SriTech products',
      error: error.message
    });
  }
};

/**
 * @desc Record stock movement (opening, in/come, out/go, requirement) for a product
 * @route POST /api/products/:id/stock-movement
 */
export const recordStockMovement = async (req, res) => {
  try {
    const { action, quantity, note = '', unitNames } = req.body;
    const qty = Number(quantity);
    if (!['opening', 'in', 'out', 'requirement'].includes(action) || Number.isNaN(qty) || qty < 0) {
      return res.status(400).json({ message: 'Valid action (opening, in, out, requirement) and non-negative quantity required.' });
    }

    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const actor = req.user?.name || req.user?.employeeId || 'Admin';
    let logNote = String(note || '').trim();

    if (action === 'opening') {
      product.openingStock = qty;
    } else if (action === 'in') {
      if (Array.isArray(unitNames) && unitNames.length > 0) {
        const cleaned = unitNames.map((n) => String(n || '').trim()).filter(Boolean);
        if (cleaned.length !== qty) {
          return res.status(400).json({ message: `Please enter a unique name for all ${qty} stove unit(s).` });
        }
        const existingLower = new Set((product.stoveUnits || []).map((u) => String(u.unitName || '').trim().toLowerCase()));
        const batchLower = new Set();
        for (const uName of cleaned) {
          const lower = uName.toLowerCase();
          if (batchLower.has(lower)) {
            return res.status(400).json({ message: `Duplicate stove unit name in batch: "${uName}".` });
          }
          if (existingLower.has(lower)) {
            return res.status(400).json({ message: `Stove unit name already exists: "${uName}". Please use a unique name.` });
          }
          batchLower.add(lower);
        }
        if (!Array.isArray(product.stoveUnits)) product.stoveUnits = [];
        for (const uName of cleaned) {
          product.stoveUnits.push({
            unitName: uName,
            status: 'In Stock',
            addedBy: actor,
            addedAt: new Date(),
            note: logNote
          });
        }
        logNote = logNote ? `${logNote} | Units: ${cleaned.join(', ')}` : `Units: ${cleaned.join(', ')}`;
      }
      product.openingStock = (product.openingStock || 0) + qty;
      product.stockIn = (product.stockIn || 0) + qty;
    } else if (action === 'out') {
      product.salesCount = (product.salesCount || 0) + qty;
      product.stockOut = (product.stockOut || 0) + qty;
    } else if (action === 'requirement') {
      product.requirements = qty;
    }

    recalculateProductStock(product);
    pushStockLog(product, action, qty, logNote, actor);

    await product.save();
    res.json({ success: true, product });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update stock movement', error: error.message });
  }
};

/**
 * @desc Reset EMS stock counters (opening, sales, transit, requirements, live) to 0 across products
 * @route POST /api/products/reset-stock
 */
export const resetAllStock = async (req, res) => {
  try {
    const result = await Product.updateMany(
      {},
      {
        $set: {
          stock: 0,
          openingStock: 0,
          stockIn: 0,
          stockOut: 0,
          salesCount: 0,
          transitCount: 0,
          deliveredCount: 0,
          warehouseStock: 0,
          requirements: 0,
          stockLogs: [],
          stoveUnits: []
        }
      }
    );
    const ChannelOrder = (await import('../models/ChannelOrder.js')).default;
    const Lead = (await import('../models/Lead.js')).default;
    const orderReset = await ChannelOrder.deleteMany({});
    await Lead.updateMany(
      { $or: [{ fulfillmentStatus: { $ne: 'None' } }, { linkedOrderId: { $ne: null } }] },
      { $set: { fulfillmentStatus: 'None', linkedOrderId: null, proofStockPhoto: '', proofMedia: [], shippingLabelUrl: '' } }
    );
    res.json({
      success: true,
      message: `Reset stock to 0 (${result.modifiedCount} products) and cleared ${orderReset.deletedCount} order requests.`,
      modifiedCount: result.modifiedCount,
      clearedOrders: orderReset.deletedCount
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to reset stock', error: error.message });
  }
};
