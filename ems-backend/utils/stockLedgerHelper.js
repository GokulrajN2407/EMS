import mongoose from 'mongoose';
import Product from '../models/Product.js';

export const recalculateProductStock = (prod) => {
  const open = Math.max(0, Number(prod.openingStock || 0));
  const sales = Math.max(0, Number(prod.salesCount || 0));
  const transit = Math.max(0, Number(prod.transitCount || 0));
  const delivered = Math.max(0, Number(prod.deliveredCount || 0));
  const live = Math.max(0, open - sales - transit);
  prod.openingStock = open;
  prod.salesCount = sales;
  prod.transitCount = transit;
  prod.deliveredCount = delivered;
  prod.stock = live;
  prod.warehouseStock = live;
  return prod;
};

export const pushStockLog = (prod, action, quantity, note, performedBy) => {
  if (!Array.isArray(prod.stockLogs)) prod.stockLogs = [];
  prod.stockLogs.unshift({
    action,
    quantity: Number(quantity || 0),
    note: String(note || '').trim(),
    performedBy: performedBy || 'System',
    date: new Date()
  });
  if (prod.stockLogs.length > 100) {
    prod.stockLogs = prod.stockLogs.slice(0, 100);
  }
};

export const resolveProductForItem = async (item) => {
  if (!item) return null;
  if (item.productId && mongoose.Types.ObjectId.isValid(item.productId)) {
    const byId = await Product.findById(item.productId);
    if (byId) return byId;
  }
  const code = String(item.sku || '').trim();
  if (code) {
    const byCode = await Product.findOne({ $or: [{ sku: code }, { barcode: code }, { modelCode: code }] });
    if (byCode) return byCode;
  }
  const rawName = String(item.productName || '').trim();
  if (rawName) {
    const modelMatch = rawName.match(/\b(M\d+|SRI-[A-Z0-9]+)\b/i)?.[0];
    if (modelMatch) {
      const byModel = await Product.findOne({
        $or: [
          { modelCode: new RegExp(`^${modelMatch}$`, 'i') },
          { sku: new RegExp(`^${modelMatch}$`, 'i') },
          { barcode: new RegExp(`^${modelMatch}$`, 'i') }
        ]
      });
      if (byModel) return byModel;
    }
    const firstPart = rawName.split(',')[0].trim();
    const byName = await Product.findOne({ name: new RegExp(firstPart.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') });
    if (byName) return byName;
  }
  return null;
};

export const applyOrderConfirmedToStock = async (items, note, actor) => {
  for (const it of items || []) {
    const qty = Math.max(1, Number(it.qty || 1));
    const prod = await resolveProductForItem(it);
    if (!prod) continue;
    prod.requirements = Math.max(0, Number(prod.requirements || 0)) + qty;
    recalculateProductStock(prod);
    pushStockLog(prod, 'requirement', qty, note, actor);
    await prod.save();
  }
};

export const applyOrderTransitToStock = async (items, fromRequirement, note, actor) => {
  for (const it of items || []) {
    const qty = Math.max(1, Number(it.qty || 1));
    const prod = await resolveProductForItem(it);
    if (!prod) continue;
    if (fromRequirement) {
      prod.requirements = Math.max(0, Number(prod.requirements || 0) - qty);
    }
    prod.transitCount = Math.max(0, Number(prod.transitCount || 0)) + qty;
    prod.stockOut = Math.max(0, Number(prod.stockOut || 0)) + qty;
    recalculateProductStock(prod);
    pushStockLog(prod, 'out', qty, `${note} [In Transit]`, actor);
    await prod.save();
  }
};

export const applyOrderDeliveredToStock = async (items, fromStage, note, actor) => {
  for (const it of items || []) {
    const qty = Math.max(1, Number(it.qty || 1));
    const prod = await resolveProductForItem(it);
    if (!prod) continue;
    if (fromStage === 'InTransit' || fromStage === 'Dispatched') {
      prod.transitCount = Math.max(0, Number(prod.transitCount || 0) - qty);
    } else {
      prod.requirements = Math.max(0, Number(prod.requirements || 0) - qty);
      prod.stockOut = Math.max(0, Number(prod.stockOut || 0)) + qty;
    }
    prod.salesCount = Math.max(0, Number(prod.salesCount || 0)) + qty;
    prod.deliveredCount = Math.max(0, Number(prod.deliveredCount || 0)) + qty;
    recalculateProductStock(prod);
    pushStockLog(prod, 'out', qty, `${note} [Delivered / Sold]`, actor);
    await prod.save();
  }
};
