import mongoose from 'mongoose';
import ChannelOrder from '../models/ChannelOrder.js';
import Product from '../models/Product.js';
import Lead from '../models/Lead.js';
import {
  recalculateProductStock,
  applyOrderConfirmedToStock,
  applyOrderTransitToStock,
  applyOrderDeliveredToStock
} from '../utils/stockLedgerHelper.js';
import { syncRequirementStatusToBilling } from '../services/billingService.js';

const PLATFORMS = ['Amazon', 'Flipkart', 'JioMart', 'IndiaMART', 'Toolsvilla', 'Other'];

const hasProofUploaded = (order) => {
  if (!order) return false;
  if (order.proofStockPhoto && String(order.proofStockPhoto).trim()) return true;
  if (Array.isArray(order.proofMedia) && order.proofMedia.some((m) => m && String(m).trim())) return true;
  return false;
};

const hasCourierUploaded = (order, override = {}) => {
  if (!order) return false;
  const labelUrl = override.shippingLabelUrl !== undefined ? override.shippingLabelUrl : order.shippingLabelUrl;
  const courierPartner = override.courierPartner !== undefined
    ? override.courierPartner
    : order.packingDetails?.courierPartner;
  return Boolean(labelUrl && String(labelUrl).trim() && courierPartner && String(courierPartner).trim());
};

const computeOrderFinancials = (orderLike) => {
  const items = Array.isArray(orderLike.items) ? orderLike.items : [];
  const itemsGross = items.reduce((s, it) => s + (Number(it.unitPrice || 0) * Number(it.qty || 1)), 0);
  const itemsCost = items.reduce((s, it) => s + (Number(it.costPrice || 0) * Number(it.qty || 1)), 0);

  const grossAmount = orderLike.grossAmount !== undefined && orderLike.grossAmount !== ''
    ? Number(orderLike.grossAmount)
    : itemsGross;
  const costAmount = orderLike.costAmount !== undefined && orderLike.costAmount !== '' && Number(orderLike.costAmount) > 0
    ? Number(orderLike.costAmount)
    : itemsCost;
  const platformFee = Number(orderLike.platformFee || 0);
  const shippingCost = Number(orderLike.shippingCost || 0);
  const otherCost = Number(orderLike.otherCost || 0);
  const netProfit = grossAmount - costAmount - platformFee - shippingCost - otherCost;

  return { grossAmount, costAmount, platformFee, shippingCost, otherCost, netProfit };
};

const deductOrderStockOnce = async (order, actorName) => {
  if (!order || order.stockDeducted || !Array.isArray(order.items)) return;

  for (const item of order.items) {
    const qty = Math.max(0, Number(item.qty || 0));
    if (qty <= 0) continue;

    let prod = null;
    if (item.productId && mongoose.Types.ObjectId.isValid(item.productId)) {
      prod = await Product.findById(item.productId);
    } else if (item.sku) {
      prod = await Product.findOne({ $or: [{ sku: item.sku }, { barcode: item.sku }, { modelCode: item.sku }] });
    }

    if (prod) {
      if ((prod.openingStock || 0) === 0 && (prod.stockIn || 0) === 0 && (prod.stockOut || 0) === 0 && (prod.stock || 0) > 0) {
        prod.openingStock = prod.stock;
      }
      prod.stockOut = (prod.stockOut || 0) + qty;
      const live = Math.max(0, (prod.openingStock || 0) + (prod.stockIn || 0) - (prod.stockOut || 0));
      prod.stock = live;
      prod.warehouseStock = live;
      if (!Array.isArray(prod.stockLogs)) prod.stockLogs = [];
      prod.stockLogs.unshift({
        action: 'out',
        quantity: qty,
        note: `${order.platform} Order ${order.orderNumber} (${order.customerName})`,
        performedBy: actorName || 'Operations Hub',
        date: new Date()
      });
      if (prod.stockLogs.length > 100) prod.stockLogs = prod.stockLogs.slice(0, 100);
      await prod.save();
    }
  }

  order.stockDeducted = true;
};

const generateOrderNumber = async () => {
  const count = await ChannelOrder.countDocuments();
  const yr = new Date().getFullYear();
  let seq = count + 1;
  let candidate = `SM-${yr}-${String(seq).padStart(4, '0')}`;
  while (await ChannelOrder.exists({ orderNumber: candidate })) {
    seq += 1;
    candidate = `SM-${yr}-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
};

export const getOrders = async (req, res) => {
  try {
    const { platform, orderStatus, settlementStatus, dispatchQueue, search, startDate, endDate } = req.query;
    const query = {};

    if (platform && platform !== 'all') {
      query.platform = platform;
    }
    if (orderStatus && orderStatus !== 'all') {
      query.orderStatus = orderStatus;
    }
    if (settlementStatus && settlementStatus !== 'all') {
      query['paymentDetails.settlementStatus'] = settlementStatus;
    }
    if (dispatchQueue === 'pending_pack') {
      query.orderStatus = { $in: ['New', 'Confirmed', 'Packing'] };
    } else if (dispatchQueue === 'dispatched') {
      query.orderStatus = { $in: ['Dispatched', 'Delivered'] };
    }

    if (startDate || endDate) {
      query.orderDate = {};
      if (startDate) query.orderDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.orderDate.$lte = end;
      }
    }

    if (search && search.trim()) {
      const rx = new RegExp(search.trim(), 'i');
      query.$or = [
        { orderNumber: rx },
        { platformOrderId: rx },
        { customerName: rx },
        { phone: rx },
        { city: rx },
        { 'packingDetails.awbNumber': rx },
        { 'items.productName': rx },
        { 'items.sku': rx }
      ];
    }

    const orders = await ChannelOrder.find(query).sort({ orderDate: -1, createdAt: -1 }).limit(500).lean();
    res.json({ success: true, orders });
  } catch (error) {
    console.error('Get Commerce Orders Error:', error);
    res.status(500).json({ message: 'Failed to load orders', error: error.message });
  }
};

export const getCommerceSummary = async (req, res) => {
  try {
    const { platform, startDate, endDate } = req.query;
    const orderFilter = {};
    if (platform && platform !== 'all') {
      orderFilter.platform = platform;
    }
    if (startDate || endDate) {
      orderFilter.orderDate = {};
      if (startDate) orderFilter.orderDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        orderFilter.orderDate.$lte = end;
      }
    }

    const allOrdersFilter = startDate || endDate ? { orderDate: orderFilter.orderDate } : {};
    const [allOrders, filteredOrders, products, leadCounts] = await Promise.all([
      ChannelOrder.find(allOrdersFilter).lean(),
      platform && platform !== 'all' ? ChannelOrder.find(orderFilter).lean() : null,
      Product.find({
        $or: [
          { source: 'sritech' },
          { isAutoCreated: { $ne: true }, source: { $ne: 'billing' }, barcode: { $not: /^PRD/i } }
        ]
      }).lean(),
      Promise.all([
        Lead.countDocuments(),
        Lead.countDocuments({ status: 'New Lead' }),
        Lead.countDocuments({ status: 'Direct Visit' }),
        Lead.countDocuments({ status: { $in: ['Converted', 'Order Confirmed', 'Delivered'] } }),
        Lead.countDocuments({
          nextFollowUpDate: { $lt: new Date(new Date().setHours(0, 0, 0, 0)), $ne: null },
          status: { $nin: ['Converted', 'Order Confirmed', 'Delivered', 'Not Interested'] }
        })
      ])
    ]);

    const ordersToReport = filteredOrders || allOrders;

    // Platform breakdown (always across all 6 channels so user can compare & click)
    const platformMap = {};
    for (const p of PLATFORMS) {
      platformMap[p] = {
        platform: p,
        orders: 0,
        unitsSold: 0,
        pendingDispatch: 0,
        dispatched: 0,
        delivered: 0,
        grossRevenue: 0,
        costAmount: 0,
        platformFee: 0,
        shippingCost: 0,
        netProfit: 0,
        amountReceived: 0,
        pendingSettlement: 0
      };
    }

    for (const ord of allOrders) {
      const pName = PLATFORMS.includes(ord.platform) ? ord.platform : 'Other';
      const entry = platformMap[pName];
      const isCancelled = ord.orderStatus === 'Cancelled' || ord.orderStatus === 'Returned';
      entry.orders += 1;
      if (['New', 'Confirmed', 'Packing'].includes(ord.orderStatus)) entry.pendingDispatch += 1;
      if (ord.orderStatus === 'Dispatched') entry.dispatched += 1;
      if (ord.orderStatus === 'Delivered') entry.delivered += 1;

      if (!isCancelled) {
        const units = (ord.items || []).reduce((s, it) => s + Number(it.qty || 1), 0);
        entry.unitsSold += units;
        entry.grossRevenue += Number(ord.grossAmount || 0);
        entry.costAmount += Number(ord.costAmount || 0);
        entry.platformFee += Number(ord.platformFee || 0);
        entry.shippingCost += Number(ord.shippingCost || 0);
        entry.netProfit += Number(ord.netProfit || 0);
        const rec = Number(ord.paymentDetails?.amountReceived || 0);
        entry.amountReceived += rec;
        entry.pendingSettlement += Math.max(0, Number(ord.grossAmount || 0) - rec - Number(ord.platformFee || 0));
      }
    }

    // Report totals & Product-wise breakdown (respects active platform filter)
    const financials = {
      totalOrders: 0,
      activeOrders: 0,
      packingQueue: 0,
      dispatchedCount: 0,
      deliveredCount: 0,
      returnedOrCancelled: 0,
      unitsSold: 0,
      grossRevenue: 0,
      costAmount: 0,
      platformFee: 0,
      shippingCost: 0,
      otherCost: 0,
      netProfit: 0,
      amountReceived: 0,
      pendingSettlement: 0
    };

    const productSalesMap = {};

    for (const ord of ordersToReport) {
      financials.totalOrders += 1;
      if (ord.orderStatus === 'Returned' || ord.orderStatus === 'Cancelled') {
        financials.returnedOrCancelled += 1;
        continue;
      }
      financials.activeOrders += 1;
      if (['New', 'Confirmed', 'Packing'].includes(ord.orderStatus)) financials.packingQueue += 1;
      if (ord.orderStatus === 'Dispatched') financials.dispatchedCount += 1;
      if (ord.orderStatus === 'Delivered') financials.deliveredCount += 1;

      financials.grossRevenue += Number(ord.grossAmount || 0);
      financials.costAmount += Number(ord.costAmount || 0);
      financials.platformFee += Number(ord.platformFee || 0);
      financials.shippingCost += Number(ord.shippingCost || 0);
      financials.otherCost += Number(ord.otherCost || 0);
      financials.netProfit += Number(ord.netProfit || 0);

      const rec = Number(ord.paymentDetails?.amountReceived || 0);
      financials.amountReceived += rec;
      financials.pendingSettlement += Math.max(0, Number(ord.grossAmount || 0) - rec - Number(ord.platformFee || 0));

      for (const it of ord.items || []) {
        const qty = Number(it.qty || 1);
        financials.unitsSold += qty;
        const key = it.sku || it.productName || 'Unknown';
        if (!productSalesMap[key]) {
          productSalesMap[key] = {
            sku: it.sku || '-',
            productName: it.productName || key,
            unitsSold: 0,
            revenue: 0,
            cost: 0,
            profit: 0
          };
        }
        const rev = Number(it.unitPrice || 0) * qty;
        const cst = Number(it.costPrice || 0) * qty;
        productSalesMap[key].unitsSold += qty;
        productSalesMap[key].revenue += rev;
        productSalesMap[key].cost += cst;
        productSalesMap[key].profit += rev - cst;
      }
    }

    const stockSummary = products.reduce(
      (acc, p) => {
        acc.totalProducts += 1;
        acc.opening += Number(p.openingStock || 0);
        acc.in += Number(p.stockIn || 0);
        acc.out += Number(p.stockOut || 0);
        acc.sales += Number(p.salesCount || 0);
        acc.transit += Number(p.transitCount || 0);
        acc.live += Number(p.stock || 0);
        acc.requirements += Number(p.requirements || 0);
        if (Number(p.stock || 0) < 10) acc.lowStockCount += 1;
        return acc;
      },
      { totalProducts: 0, opening: 0, in: 0, out: 0, sales: 0, transit: 0, live: 0, requirements: 0, lowStockCount: 0 }
    );

    const [totalLeads, newLeads, directVisits, convertedLeads, overdueFollowUps] = leadCounts;

    res.json({
      success: true,
      platforms: Object.values(platformMap),
      financials,
      productBreakdown: Object.values(productSalesMap).sort((a, b) => b.revenue - a.revenue),
      stockSummary,
      leadSummary: {
        totalLeads,
        newLeads,
        directVisits,
        convertedLeads,
        overdueFollowUps
      }
    });
  } catch (error) {
    console.error('Get Commerce Summary Error:', error);
    res.status(500).json({ message: 'Failed to load commerce summary', error: error.message });
  }
};

export const createOrder = async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.customerName || !String(body.customerName).trim()) {
      return res.status(400).json({ message: 'Customer name is required.' });
    }
    const items = Array.isArray(body.items) && body.items.length > 0 ? body.items : [];
    if (items.length === 0) {
      return res.status(400).json({ message: 'Please add at least one product item.' });
    }

    const orderNumber = body.orderNumber && String(body.orderNumber).trim()
      ? String(body.orderNumber).trim().toUpperCase()
      : await generateOrderNumber();

    const fin = computeOrderFinancials(body);
    const amountReceived = Number(body.paymentDetails?.amountReceived ?? (body.paymentDetails?.settlementStatus === 'Settled' ? fin.grossAmount : 0));
    const pendingAmount = Math.max(0, fin.grossAmount - amountReceived - fin.platformFee);

    const order = new ChannelOrder({
      orderNumber,
      platform: PLATFORMS.includes(body.platform) ? body.platform : 'Other',
      platformOrderId: body.platformOrderId || '',
      orderDate: body.orderDate ? new Date(body.orderDate) : new Date(),
      customerName: String(body.customerName).trim(),
      phone: body.phone || '',
      city: body.city || '',
      pincode: body.pincode || '',
      address: body.address || '',
      items: items.map((it) => ({
        productId: it.productId && mongoose.Types.ObjectId.isValid(it.productId) ? it.productId : null,
        sku: it.sku || '',
        productName: it.productName || 'Stove Item',
        qty: Math.max(1, Number(it.qty || 1)),
        unitPrice: Number(it.unitPrice || 0),
        costPrice: Number(it.costPrice || 0)
      })),
      ...fin,
      orderStatus: body.orderStatus || 'New',
      packingDetails: {
        courierPartner: body.packingDetails?.courierPartner || '',
        awbNumber: body.packingDetails?.awbNumber || '',
        boxCount: Number(body.packingDetails?.boxCount || 1),
        weightKg: Number(body.packingDetails?.weightKg || 0),
        packedAt: body.orderStatus === 'Packing' ? new Date() : null,
        dispatchedAt: ['Dispatched', 'Delivered'].includes(body.orderStatus) ? new Date() : null,
        remarks: body.packingDetails?.remarks || ''
      },
      paymentDetails: {
        paymentMode: body.paymentDetails?.paymentMode || 'Marketplace Payout',
        settlementStatus: body.paymentDetails?.settlementStatus || 'Pending',
        amountReceived,
        pendingAmount,
        settlementRef: body.paymentDetails?.settlementRef || '',
        settledAt: body.paymentDetails?.settlementStatus === 'Settled' ? new Date() : null
      },
      notes: body.notes || '',
      createdByName: req.user?.name || req.user?.employeeId || 'Admin'
    });

    if (['New', 'Confirmed', 'Packing'].includes(order.orderStatus)) {
      order.fulfillmentStage = 'Requirement';
      await applyOrderConfirmedToStock(order.items, `Order ${order.orderNumber} (${order.customerName})`, order.createdByName);
    } else if (order.orderStatus === 'Dispatched') {
      if (!hasProofUploaded(order) || !hasCourierUploaded(order)) {
        return res.status(400).json({
          message: 'Cannot move to Transit. Both proof document(s) and courier details with shipping label must be uploaded first.'
        });
      }
      order.fulfillmentStage = 'InTransit';
      await applyOrderTransitToStock(order.items, false, `Order ${order.orderNumber} (${order.customerName})`, order.createdByName);
      order.stockDeducted = true;
    } else if (order.orderStatus === 'Delivered') {
      order.fulfillmentStage = 'Delivered';
      await applyOrderDeliveredToStock(order.items, 'Direct', `Order ${order.orderNumber} (${order.customerName})`, order.createdByName);
      order.stockDeducted = true;
    }

    await order.save();
    res.status(201).json({ success: true, order });
  } catch (error) {
    console.error('Create Commerce Order Error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Order number already exists.' });
    }
    res.status(500).json({ message: 'Failed to create order', error: error.message });
  }
};

export const updateOrder = async (req, res) => {
  try {
    const order = await ChannelOrder.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const body = req.body || {};
    if (body.platform && PLATFORMS.includes(body.platform)) order.platform = body.platform;
    if (body.platformOrderId !== undefined) order.platformOrderId = body.platformOrderId;
    if (body.customerName !== undefined) order.customerName = body.customerName;
    if (body.phone !== undefined) order.phone = body.phone;
    if (body.city !== undefined) order.city = body.city;
    if (body.pincode !== undefined) order.pincode = body.pincode;
    if (body.address !== undefined) order.address = body.address;
    if (body.notes !== undefined) order.notes = body.notes;
    if (Array.isArray(body.items) && body.items.length > 0) {
      order.items = body.items;
    }

    if (
      body.grossAmount !== undefined ||
      body.costAmount !== undefined ||
      body.platformFee !== undefined ||
      body.shippingCost !== undefined ||
      body.otherCost !== undefined ||
      Array.isArray(body.items)
    ) {
      const merged = {
        items: order.items,
        grossAmount: body.grossAmount !== undefined ? body.grossAmount : order.grossAmount,
        costAmount: body.costAmount !== undefined ? body.costAmount : order.costAmount,
        platformFee: body.platformFee !== undefined ? body.platformFee : order.platformFee,
        shippingCost: body.shippingCost !== undefined ? body.shippingCost : order.shippingCost,
        otherCost: body.otherCost !== undefined ? body.otherCost : order.otherCost
      };
      const fin = computeOrderFinancials(merged);
      order.grossAmount = fin.grossAmount;
      order.costAmount = fin.costAmount;
      order.platformFee = fin.platformFee;
      order.shippingCost = fin.shippingCost;
      order.otherCost = fin.otherCost;
      order.netProfit = fin.netProfit;
    }

    if (body.packingDetails) {
      order.packingDetails = {
        ...(order.packingDetails?.toObject?.() || order.packingDetails || {}),
        ...body.packingDetails
      };
    }

    if (body.paymentDetails) {
      const existingPay = order.paymentDetails?.toObject?.() || order.paymentDetails || {};
      const nextPay = { ...existingPay, ...body.paymentDetails };
      if (nextPay.settlementStatus === 'Settled' && (body.paymentDetails.amountReceived === undefined || Number(nextPay.amountReceived) === 0)) {
        nextPay.amountReceived = Math.max(0, Number(order.grossAmount || 0) - Number(order.platformFee || 0));
      }
      nextPay.pendingAmount = Math.max(0, Number(order.grossAmount || 0) - Number(nextPay.amountReceived || 0) - Number(order.platformFee || 0));
      if (nextPay.settlementStatus === 'Settled' && !nextPay.settledAt) {
        nextPay.settledAt = new Date();
      }
      order.paymentDetails = nextPay;
    }

    if (body.orderStatus && body.orderStatus !== order.orderStatus) {
      const prevOrdStatus = order.orderStatus;
      const prevStage = order.fulfillmentStage || prevOrdStatus;
      if (body.orderStatus === 'Dispatched') {
        if (!hasProofUploaded(order)) {
          return res.status(400).json({
            message: 'Cannot move to Transit. Please upload proof document(s) first.'
          });
        }
        if (!hasCourierUploaded(order)) {
          return res.status(400).json({
            message: 'Cannot move to Transit. Please add courier details and upload the shipping label first.'
          });
        }
      }
      order.orderStatus = body.orderStatus;
      if (body.orderStatus === 'Packing' && !order.packingDetails?.packedAt) {
        order.packingDetails.packedAt = new Date();
      }
      if (body.orderStatus === 'Dispatched') {
        if (!order.packingDetails?.dispatchedAt) {
          order.packingDetails.dispatchedAt = new Date();
        }
        if (!order.stockDeducted) {
          const fromReq = prevStage === 'Requirement' || prevStage === 'ProofUploaded';
          await applyOrderTransitToStock(order.items, fromReq, `Order ${order.orderNumber} (${order.customerName})`, req.user?.name || req.user?.employeeId);
          order.stockDeducted = true;
        }
        order.fulfillmentStage = 'InTransit';
      } else if (body.orderStatus === 'Delivered') {
        await applyOrderDeliveredToStock(order.items, prevStage, `Order ${order.orderNumber} (${order.customerName})`, req.user?.name || req.user?.employeeId);
        order.stockDeducted = true;
        order.fulfillmentStage = 'Delivered';
      }
    }

    await order.save();
    res.json({ success: true, order });
  } catch (error) {
    console.error('Update Commerce Order Error:', error);
    res.status(500).json({ message: 'Failed to update order', error: error.message });
  }
};

export const deleteOrder = async (req, res) => {
  try {
    const order = await ChannelOrder.findByIdAndDelete(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    // Roll back pending requirement stock count if order had not yet moved to InTransit/Delivered
    const stage = order.fulfillmentStage || '';
    if ((stage === 'Requirement' || stage === 'ProofUploaded' || (!order.stockDeducted && order.orderStatus === 'Confirmed')) && Array.isArray(order.items)) {
      for (const item of order.items) {
        if (item.productId && mongoose.Types.ObjectId.isValid(item.productId)) {
          const prod = await Product.findById(item.productId);
          if (prod) {
            const qty = Math.max(1, Number(item.qty || 1));
            prod.requirements = Math.max(0, Number(prod.requirements || 0) - qty);
            recalculateProductStock(prod);
            await prod.save();
          }
        }
      }
    }

    // Unlink from any matching Lead so it can be re-raised cleanly
    await Lead.updateMany(
      { $or: [{ _id: order.leadId || null }, { linkedOrderId: order._id }] },
      { $set: { fulfillmentStatus: 'None', linkedOrderId: null } }
    );

    res.json({ success: true, message: 'Order requirement removed and stock count updated.' });
  } catch (error) {
    console.error('Delete Commerce Order Error:', error);
    res.status(500).json({ message: 'Failed to delete order', error: error.message });
  }
};

export const getOrderByLead = async (req, res) => {
  try {
    const order = await ChannelOrder.findOne({ leadId: req.params.leadId }).lean();
    res.json({ success: true, order: order || null });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch order for lead', error: error.message });
  }
};

// Step 2: Inventory team uploads Proof Stock Photo -> notifies Lead Follow-up Staff & moves to Ready to Add Courier
export const uploadProofStockPhoto = async (req, res) => {
  try {
    const order = await ChannelOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    const filesArr = [
      ...(req.files?.proofMedia || []),
      ...(req.files?.proofPhoto || []),
      ...(req.file ? [req.file] : [])
    ];
    const uploadedUrls = filesArr.map((f) => `/uploads/fulfillment/${f.filename}`);
    if (uploadedUrls.length === 0 && req.body.proofStockPhoto) {
      uploadedUrls.push(req.body.proofStockPhoto);
    }
    if (uploadedUrls.length === 0) {
      return res.status(400).json({ message: 'Please upload at least one proof image or video.' });
    }
    const photoUrl = uploadedUrls[0];

    const actorName = req.user?.name || req.user?.employeeId || 'Inventory Team';
    const nextOrderStatus = (order.orderStatus === 'New' || order.orderStatus === 'Confirmed')
      ? 'Packing'
      : order.orderStatus;

    const updatedOrder = await ChannelOrder.findByIdAndUpdate(
      order._id,
      {
        $set: {
          proofStockPhoto: photoUrl,
          proofMedia: uploadedUrls,
          proofUploadedAt: new Date(),
          proofUploadedBy: actorName,
          fulfillmentStage: 'ProofUploaded',
          orderStatus: nextOrderStatus,
          'packingDetails.packedAt': new Date()
        }
      },
      { new: true }
    );

    if (updatedOrder?.leadId) {
      await Lead.findByIdAndUpdate(updatedOrder.leadId, {
        $set: {
          fulfillmentStatus: 'ProofUploaded',
          proofStockPhoto: photoUrl,
          proofMedia: uploadedUrls,
          proofUploadedAt: updatedOrder.proofUploadedAt,
          proofUploadedBy: actorName
        }
      });
    }

    await syncRequirementStatusToBilling(updatedOrder?.invoiceNumber || updatedOrder?.orderNumber, 'ProofUploaded');

    res.json({
      success: true,
      message: 'Proof stock photo uploaded! Lead follow-up staff can now add courier & shipping label.',
      order: updatedOrder
    });
  } catch (error) {
    console.error('Upload Proof Photo Error:', error);
    res.status(500).json({ message: 'Failed to upload proof photo', error: error.message });
  }
};

// Step 3: Lead Follow-up Staff / Dispatch adds Courier + uploads Shipping Label -> moves to In Transit (Req -1, Transit +1, Live -1)
export const uploadShippingLabel = async (req, res) => {
  try {
    const order = await ChannelOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    const uploadedFiles = [
      ...(Array.isArray(req.files?.shippingLabels) ? req.files.shippingLabels : []),
      ...(Array.isArray(req.files?.shippingLabel) ? req.files.shippingLabel : []),
      ...(req.file ? [req.file] : [])
    ];
    const uploadedUrls = uploadedFiles.map((f) => `/uploads/fulfillment/${f.filename}`);
    if (uploadedUrls.length === 0 && req.body.shippingLabelUrl) {
      uploadedUrls.push(req.body.shippingLabelUrl);
    }
    const labelUrl = uploadedUrls[0] || '';
    if (!labelUrl) {
      return res.status(400).json({ message: 'Please upload at least one shipping / product label photo.' });
    }

    if (!hasProofUploaded(order)) {
      return res.status(400).json({
        message: 'Cannot move to Transit. Please upload proof document(s) first before adding courier & shipping label.'
      });
    }

    const { courierPartner = '', awbNumber = '', remarks = '' } = req.body;
    const prevStage = order.fulfillmentStage;
    const actorName = req.user?.name || req.user?.employeeId || 'Staff';

    const existingLabels = Array.isArray(order.shippingLabelUrls) && order.shippingLabelUrls.length > 0
      ? order.shippingLabelUrls
      : (order.shippingLabelUrl ? [order.shippingLabelUrl] : []);
    const mergedLabels = Array.from(new Set([...existingLabels, ...uploadedUrls]));
    order.shippingLabelUrl = mergedLabels[0] || labelUrl;
    order.shippingLabelUrls = mergedLabels;
    order.fulfillmentStage = 'InTransit';
    order.orderStatus = 'Dispatched';
    order.packingDetails = {
      ...(order.packingDetails?.toObject?.() || order.packingDetails || {}),
      courierPartner: courierPartner || order.packingDetails?.courierPartner || 'Courier',
      awbNumber: awbNumber || order.packingDetails?.awbNumber || '',
      dispatchedAt: new Date(),
      remarks: remarks || order.packingDetails?.remarks || ''
    };

    if (!order.stockDeducted) {
      const fromReq = prevStage === 'Requirement' || prevStage === 'ProofUploaded';
      await applyOrderTransitToStock(order.items, fromReq, `Order ${order.orderNumber} (${order.customerName})`, actorName);
      order.stockDeducted = true;
    }

    await order.save();

    if (order.leadId) {
      await Lead.findByIdAndUpdate(order.leadId, {
        $set: {
          fulfillmentStatus: 'InTransit',
          shippingLabelUrl: labelUrl,
          courierOrderPlacedAt: new Date(),
          'deliveryDetails.deliveryMethod': order.packingDetails.courierPartner,
          'deliveryDetails.trackingNumber': order.packingDetails.awbNumber,
          'deliveryDetails.dispatchedDate': new Date(),
          'deliveryDetails.deliveryNotes': order.packingDetails.remarks
        }
      });
    }

    await syncRequirementStatusToBilling(order.invoiceNumber || order.orderNumber, 'InTransit');

    res.json({ success: true, message: 'Shipping label uploaded! Order is now In Transit.', order });
  } catch (error) {
    console.error('Upload Shipping Label Error:', error);
    res.status(500).json({ message: 'Failed to upload shipping label', error: error.message });
  }
};

// Step 4: Customer receives order -> Mark Delivered (Transit -1, Sales +1, Live stays Opening - Sales - Transit)
export const markOrderDelivered = async (req, res) => {
  try {
    const order = await ChannelOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (order.fulfillmentStage === 'Delivered' || order.orderStatus === 'Delivered') {
      return res.json({ success: true, message: 'Order already marked as Delivered.', order });
    }

    const prevStage = order.fulfillmentStage || order.orderStatus;
    const actorName = req.user?.name || req.user?.employeeId || 'Staff';

    order.fulfillmentStage = 'Delivered';
    order.orderStatus = 'Delivered';
    await applyOrderDeliveredToStock(order.items, prevStage, `Order ${order.orderNumber} (${order.customerName})`, actorName);
    order.stockDeducted = true;
    await order.save();

    if (order.leadId) {
      await Lead.findByIdAndUpdate(order.leadId, {
        $set: {
          status: 'Delivered',
          fulfillmentStatus: 'Delivered',
          'deliveryDetails.deliveredDate': new Date()
        }
      });
    }

    await syncRequirementStatusToBilling(order.invoiceNumber || order.orderNumber, 'Delivered');

    res.json({ success: true, message: 'Order marked Delivered! Stock moved from Transit to Sales.', order });
  } catch (error) {
    console.error('Mark Delivered Error:', error);
    res.status(500).json({ message: 'Failed to mark order delivered', error: error.message });
  }
};

// Helper to filter orders by optional productId
const filterOrdersByProduct = (orders, product) => {
  if (!product) return orders;
  return orders.filter((ord) =>
    (ord.items || []).some(
      (it) =>
        (it.productId && String(it.productId) === String(product._id)) ||
        (it.sku && product.sku && it.sku.toLowerCase() === product.sku.toLowerCase()) ||
        (it.productName && product.name && it.productName.toLowerCase().includes(product.name.toLowerCase().slice(0, 12)))
    )
  );
};

// 1. Dedicated Endpoint: Open Stock (Overall Stock + Add Stock History)
export const getOpenStockSection = async (req, res) => {
  try {
    const { productId } = req.query;
    const prodFilter = {
      $or: [
        { source: 'sritech' },
        { isAutoCreated: { $ne: true }, source: { $ne: 'billing' }, barcode: { $not: /^PRD/i } }
      ]
    };
    if (productId && mongoose.Types.ObjectId.isValid(productId)) {
      prodFilter._id = productId;
    }
    const rawProducts = await Product.find(prodFilter).sort({ name: 1 }).lean();
    const products = rawProducts.map((p) => recalculateProductStock({ ...p }));
    const totals = products.reduce(
      (acc, p) => {
        acc.openStock += Number(p.openingStock || 0);
        acc.sales += Number(p.salesCount || 0);
        acc.liveStock += Number(p.stock || 0);
        acc.requirements += Number(p.requirements || 0);
        acc.transit += Number(p.transitCount || 0);
        return acc;
      },
      { openStock: 0, sales: 0, liveStock: 0, requirements: 0, transit: 0 }
    );
    res.json({ success: true, totals, products });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load open stock section', error: error.message });
  }
};

// 2. Dedicated Endpoint: Sales Details (Delivered Orders)
export const getSalesSection = async (req, res) => {
  try {
    const { productId } = req.query;
    const product = productId && mongoose.Types.ObjectId.isValid(productId)
      ? await Product.findById(productId).lean()
      : null;

    let orders = await ChannelOrder.find({
      $or: [{ orderStatus: 'Delivered' }, { fulfillmentStage: 'Delivered' }]
    }).sort({ updatedAt: -1 }).lean();
    orders = filterOrdersByProduct(orders, product);

    const summary = orders.reduce(
      (acc, o) => {
        acc.totalOrders += 1;
        acc.totalUnits += (o.items || []).reduce((s, i) => s + Number(i.qty || 1), 0);
        acc.totalRevenue += Number(o.grossAmount || 0);
        return acc;
      },
      { totalOrders: 0, totalUnits: 0, totalRevenue: 0 }
    );

    res.json({ success: true, product, summary, orders });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load sales section', error: error.message });
  }
};

// 3. Dedicated Endpoint: Current / Live Stock with Proof Images
export const getCurrentStockSection = async (req, res) => {
  try {
    const { productId } = req.query;
    const prodFilter = {
      $or: [
        { source: 'sritech' },
        { isAutoCreated: { $ne: true }, source: { $ne: 'billing' }, barcode: { $not: /^PRD/i } }
      ]
    };
    if (productId && mongoose.Types.ObjectId.isValid(productId)) {
      prodFilter._id = productId;
    }
    const rawProducts = await Product.find(prodFilter).sort({ name: 1 }).lean();
    const products = rawProducts.map((p) => recalculateProductStock({ ...p }));
    const product = productId && products.length === 1 ? products[0] : null;

    let proofOrders = await ChannelOrder.find({
      proofStockPhoto: { $exists: true, $ne: '' }
    }).sort({ proofUploadedAt: -1, updatedAt: -1 }).lean();
    proofOrders = filterOrdersByProduct(proofOrders, product);

    const totalLiveStock = products.reduce((s, p) => s + Number(p.stock || 0), 0);
    res.json({ success: true, totalLiveStock, products, proofOrders });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load current stock section', error: error.message });
  }
};

// 4. Dedicated Endpoint: Requirements with Invoice & Details
export const getRequirementsSection = async (req, res) => {
  try {
    const { productId } = req.query;
    const product = productId && mongoose.Types.ObjectId.isValid(productId)
      ? await Product.findById(productId).lean()
      : null;

    let orders = await ChannelOrder.find({
      $or: [
        { fulfillmentStage: { $in: ['Requirement', 'ProofUploaded'] } },
        { orderStatus: { $in: ['New', 'Confirmed', 'Packing'] } }
      ]
    }).sort({ requirementDate: 1, createdAt: -1 }).lean();
    orders = filterOrdersByProduct(orders, product);

    res.json({ success: true, product, orders });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load requirements section', error: error.message });
  }
};

// 5. Dedicated Endpoint: Transit Orders (Courier + Label + Mark Delivered)
export const getTransitSection = async (req, res) => {
  try {
    const { productId } = req.query;
    const product = productId && mongoose.Types.ObjectId.isValid(productId)
      ? await Product.findById(productId).lean()
      : null;

    let orders = await ChannelOrder.find({
      $or: [{ fulfillmentStage: 'InTransit' }, { orderStatus: 'Dispatched' }]
    }).sort({ 'packingDetails.dispatchedAt': -1, updatedAt: -1 }).lean();
    orders = filterOrdersByProduct(orders, product);

    res.json({ success: true, product, orders });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load transit section', error: error.message });
  }
};

// Raise Requirement directly from Invoices Portal (reflects immediately in Inventory)
export const raiseRequirement = async (req, res) => {
  try {
    const {
      customerName,
      phone = '',
      address = '',
      city = '',
      placeOfSupply = 'Tamil Nadu',
      pincode = '',
      invoiceNumber = '',
      productId = '',
      productName = '',
      sku = '',
      qty = 1,
      unitPrice = 0,
      requirementDate = ''
    } = req.body || {};

    if (!customerName || !String(customerName).trim() || !productName || !String(productName).trim()) {
      return res.status(400).json({ message: 'Customer Name and Stove / Product Name are required.' });
    }

    // 1. Smart-match Product in EMS catalog by productId, SKU, M-code, or name
    let matchedProduct = null;
    if (productId && mongoose.Types.ObjectId.isValid(productId)) {
      matchedProduct = await Product.findById(productId).lean();
    }
    if (!matchedProduct) {
      const allProducts = await Product.find({}).select('_id name sku barcode modelCode price').lean();
      const rawSku = String(sku || '').trim().toLowerCase();
      const rawName = String(productName || '').trim().toLowerCase();
      const modelMatch = rawName.match(/\bm\s*\d+\b/i)?.[0]?.replace(/\s+/g, '') || rawSku.match(/\bm\s*\d+\b/i)?.[0]?.replace(/\s+/g, '');

      matchedProduct = allProducts.find((p) => {
        const pSku = String(p.sku || p.barcode || p.modelCode || '').trim().toLowerCase();
        const pName = String(p.name || '').trim().toLowerCase();
        if (rawSku && pSku && pSku === rawSku) return true;
        if (rawName && pName && (pName === rawName || pName.includes(rawName) || rawName.includes(pName))) return true;
        if (modelMatch && (pSku === modelMatch || pName.includes(modelMatch))) return true;
        return false;
      });
    }

    // 2. Smart-match existing Lead by phone (last 10 digits) or customerName
    const cleanDigits = String(phone || '').replace(/\D/g, '');
    const last10 = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : cleanDigits;
    let matchedLead = null;
    if (last10.length >= 8) {
      matchedLead = await Lead.findOne({ phone: { $regex: last10 + '$' } }).sort({ updatedAt: -1 });
    }
    if (!matchedLead && customerName) {
      matchedLead = await Lead.findOne({ customerName: new RegExp(`^${String(customerName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }).sort({ updatedAt: -1 });
    }

    const quantity = Math.max(1, Number(qty || 1));
    const cleanInvoiceNo = String(invoiceNumber || '').trim();
    const invoiceProductName = String(productName || '').trim() || matchedProduct?.name || 'Stove Order';

    // Check if there is an existing active requirement by invoiceNumber OR by same lead/phone (in Requirement/ProofUploaded stage)
    let existingOrder = null;
    if (cleanInvoiceNo) {
      existingOrder = await ChannelOrder.findOne({ invoiceNumber: cleanInvoiceNo });
    }
    if (!existingOrder && (matchedLead?._id || last10.length >= 8)) {
      const dedupeQuery = {
        fulfillmentStage: { $in: ['Requirement', 'ProofUploaded'] },
        $or: []
      };
      if (matchedLead?._id) dedupeQuery.$or.push({ leadId: matchedLead._id });
      if (last10.length >= 8) dedupeQuery.$or.push({ phone: { $regex: last10 + '$' } });
      if (dedupeQuery.$or.length > 0) {
        existingOrder = await ChannelOrder.findOne(dedupeQuery).sort({ createdAt: -1 });
      }
    }

    if (existingOrder) {
      if (requirementDate) existingOrder.requirementDate = new Date(requirementDate);
      if (!existingOrder.leadId && matchedLead) existingOrder.leadId = matchedLead._id;
      if (cleanInvoiceNo) {
        existingOrder.invoiceNumber = cleanInvoiceNo;
        const orderNoTaken = await ChannelOrder.findOne({ orderNumber: cleanInvoiceNo, _id: { $ne: existingOrder._id } });
        if (!orderNoTaken) existingOrder.orderNumber = cleanInvoiceNo;
      }
      if (existingOrder.items?.length > 0) {
        existingOrder.items[0].productName = invoiceProductName;
        if (!existingOrder.items[0].productId && matchedProduct?._id) {
          existingOrder.items[0].productId = matchedProduct._id;
        }
      }
      await existingOrder.save();

      if (matchedLead) {
        await Lead.findByIdAndUpdate(matchedLead._id, {
          $set: {
            linkedOrderId: existingOrder._id,
            fulfillmentStatus: existingOrder.fulfillmentStage || 'Requirement',
            proofStockPhoto: existingOrder.proofStockPhoto || matchedLead.proofStockPhoto,
            shippingLabelUrl: existingOrder.shippingLabelUrl || matchedLead.shippingLabelUrl,
            status: matchedLead.status === 'Delivered' ? 'Delivered' : 'Converted'
          }
        });
      }
      await syncRequirementStatusToBilling(
        existingOrder.invoiceNumber || existingOrder.orderNumber,
        existingOrder.fulfillmentStage || 'Requirement'
      );
      return res.json({
        success: true,
        alreadyExists: true,
        message: `Requirement for ${cleanInvoiceNo || existingOrder.orderNumber} is already Pending (${existingOrder.fulfillmentStage || 'Requirement'}).`,
        order: existingOrder
      });
    }

    let orderNumber = await generateOrderNumber();
    if (cleanInvoiceNo) {
      const taken = await ChannelOrder.findOne({ orderNumber: cleanInvoiceNo });
      if (!taken) orderNumber = cleanInvoiceNo;
    }

    const orderItems = [{
      productId: matchedProduct?._id || (productId && mongoose.Types.ObjectId.isValid(productId) ? productId : null),
      sku: String(sku || matchedProduct?.sku || '').trim(),
      productName: invoiceProductName,
      qty: quantity,
      unitPrice: Number(unitPrice || matchedProduct?.price || 0),
      costPrice: 0
    }];

    const order = await ChannelOrder.create({
      orderNumber,
      leadId: matchedLead?._id || null,
      assignedStaffId: req.user?._id || null,
      assignedStaffName: req.user?.name ? `${req.user.name} (${req.user.employeeId || 'Staff'})` : 'Staff',
      platform: 'Other',
      orderDate: new Date(),
      requirementDate: requirementDate ? new Date(requirementDate) : new Date(),
      placeOfSupply: String(placeOfSupply || '').trim(),
      invoiceNumber: cleanInvoiceNo,
      customerName: String(customerName).trim(),
      phone: String(phone || '').trim(),
      city: String(city || '').trim(),
      pincode: String(pincode || '').trim(),
      address: String(address || '').trim(),
      items: orderItems,
      grossAmount: Number(unitPrice || 0) * quantity,
      orderStatus: 'Confirmed',
      fulfillmentStage: 'Requirement',
      createdByName: req.user?.name || req.user?.employeeId || 'Staff'
    });

    if (matchedLead) {
      await Lead.findByIdAndUpdate(matchedLead._id, {
        $set: {
          linkedOrderId: order._id,
          fulfillmentStatus: 'Requirement',
          status: matchedLead.status === 'Delivered' ? 'Delivered' : 'Converted',
          requirementDate: order.requirementDate
        }
      });
    }

    await applyOrderConfirmedToStock(
      orderItems,
      `Invoice Requirement ${cleanInvoiceNo || orderNumber} (${order.customerName})`,
      req.user?.name || req.user?.employeeId
    );

    await syncRequirementStatusToBilling(cleanInvoiceNo || orderNumber, 'Requirement');

    res.status(201).json({ success: true, message: 'Requirement raised to Inventory!', order });
  } catch (error) {
    console.error('Raise Requirement Error:', error);
    res.status(500).json({ message: 'Failed to raise requirement', error: error.message });
  }
};

// Employee-accessible Raised Requirements & Dispatch Tracking
export const getMyRequirements = async (req, res) => {
  try {
    const query = {
      $or: [
        { invoiceNumber: { $nin: ['', null] } },
        { fulfillmentStage: { $in: ['Requirement', 'ProofUploaded', 'InTransit', 'Delivered'] } },
        { assignedStaffId: req.user?._id }
      ]
    };

    const orders = await ChannelOrder.find(query)
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, orders });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load raised requirements', error: error.message });
  }
};

// Couriers & Shipments Page Data (Ready for Courier, In Transit, Delivered)
export const getCouriersQueue = async (req, res) => {
  try {
    const orders = await ChannelOrder.find({
      $or: [
        { fulfillmentStage: { $in: ['ProofUploaded', 'InTransit', 'Delivered'] } },
        { orderStatus: { $in: ['Dispatched', 'Delivered'] } }
      ]
    })
      .sort({ updatedAt: -1 })
      .limit(300)
      .lean();
    res.json({ success: true, orders });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load couriers queue', error: error.message });
  }
};
