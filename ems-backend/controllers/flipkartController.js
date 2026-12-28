import FlipkartOrder from '../models/FlipkartOrder.js';
import {
  FLIPKART_ACCOUNTS,
  getAccountConfig,
  getFlipkartAccessToken,
  syncAccountShipments
} from '../services/flipkartService.js';

// GET /api/flipkart/status
export const getFlipkartStatus = async (req, res) => {
  try {
    const accounts = await Promise.all(
      FLIPKART_ACCOUNTS.map(async (def) => {
        const cfg = getAccountConfig(def.key);
        const orderCount = await FlipkartOrder.countDocuments({ accountKey: def.key });
        const latest = await FlipkartOrder.findOne({ accountKey: def.key })
          .sort({ syncedAt: -1 })
          .select('syncedAt')
          .lean();
        return {
          key: cfg.key,
          label: cfg.label,
          appName: cfg.appName,
          configured: cfg.configured,
          maskedAppId: cfg.maskedAppId,
          orderCount,
          lastSyncedAt: latest?.syncedAt || null
        };
      })
    );

    res.json({ success: true, accounts });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load Flipkart status', error: err.message });
  }
};

// POST /api/flipkart/test/:accountKey
export const testFlipkartAccount = async (req, res) => {
  try {
    const { accountKey } = req.params;
    const cfg = getAccountConfig(accountKey);
    if (!cfg) return res.status(400).json({ success: false, message: 'Invalid account key' });
    if (!cfg.configured) {
      return res.json({
        success: false,
        state: 'not_configured',
        message: `${cfg.label}: Credentials missing in server .env`
      });
    }

    try {
      await getFlipkartAccessToken(accountKey, true);
      return res.json({
        success: true,
        state: 'connected',
        message: `${cfg.label}: Flipkart API is Approved & Connected!`
      });
    } catch (err) {
      return res.json({
        success: false,
        state: 'pending_approval',
        message: `${cfg.label}: Still waiting for Flipkart approval (${err.message})`
      });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/flipkart/sync  { accountKey?: 'sritech'|'tsmg'|'sm', daysBack?: 30 }
export const syncFlipkartOrders = async (req, res) => {
  try {
    const { accountKey, daysBack = 30 } = req.body || {};
    const targets = accountKey && FLIPKART_ACCOUNTS.some((a) => a.key === accountKey)
      ? [accountKey]
      : FLIPKART_ACCOUNTS.map((a) => a.key);

    const results = [];
    for (const key of targets) {
      const r = await syncAccountShipments(key, daysBack);
      results.push(r);
    }

    const totalSynced = results.reduce((sum, r) => sum + Number(r.syncedCount || 0), 0);
    res.json({ success: true, totalSynced, results });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Flipkart sync failed', error: err.message });
  }
};

// GET /api/flipkart/orders?account=all&status=all&search=&from=&to=
export const getFlipkartOrders = async (req, res) => {
  try {
    const { account = 'all', status = 'all', search = '', from = '', to = '' } = req.query;
    const query = {};

    if (account && account !== 'all') {
      query.accountKey = String(account).toLowerCase();
    }
    if (status && status !== 'all') {
      query.status = new RegExp(String(status).trim(), 'i');
    }
    if (from || to) {
      query.orderDate = {};
      if (from) query.orderDate.$gte = new Date(`${from}T00:00:00.000Z`);
      if (to) query.orderDate.$lte = new Date(`${to}T23:59:59.999Z`);
    }
    if (search && String(search).trim()) {
      const re = new RegExp(String(search).trim(), 'i');
      query.$or = [
        { orderId: re },
        { orderItemId: re },
        { sku: re },
        { title: re },
        { buyerName: re },
        { buyerCity: re },
        { trackingId: re }
      ];
    }

    const orders = await FlipkartOrder.find(query)
      .select('-raw')
      .sort({ orderDate: -1, createdAt: -1 })
      .limit(300)
      .lean();

    const summary = orders.reduce(
      (acc, o) => {
        acc.total += 1;
        acc.totalValue += Number(o.totalPrice || 0);
        const st = String(o.status || '').toUpperCase();
        if (st.includes('CANCEL') || st.includes('RETURN')) acc.cancelled += 1;
        else if (st.includes('DELIVERED')) acc.delivered += 1;
        else if (st.includes('DISPATCH') || st.includes('SHIPPED') || st.includes('IN_TRANSIT')) acc.dispatched += 1;
        else acc.pending += 1;
        return acc;
      },
      { total: 0, pending: 0, dispatched: 0, delivered: 0, cancelled: 0, totalValue: 0 }
    );

    res.json({ success: true, orders, summary });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load Flipkart orders', error: err.message });
  }
};
