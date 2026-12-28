import FlipkartOrder from '../models/FlipkartOrder.js';

export const FLIPKART_ACCOUNTS = [
  {
    key: 'sritech',
    label: 'THESRITECH',
    appName: 'SriTech EMS Sync',
    envId: 'FLIPKART_SRITECH_APP_ID',
    envSecret: 'FLIPKART_SRITECH_APP_SECRET'
  },
  {
    key: 'tsmg',
    label: 'TSMGSERVICES',
    appName: 'TSMG EMS Sync',
    envId: 'FLIPKART_TSMG_APP_ID',
    envSecret: 'FLIPKART_TSMG_APP_SECRET'
  },
  {
    key: 'sm',
    label: 'THESMGROUPS',
    appName: 'SM Groups EMS Sync',
    envId: 'FLIPKART_SM_APP_ID',
    envSecret: 'FLIPKART_SM_APP_SECRET'
  }
];

const tokenCache = new Map();

export const getAccountConfig = (accountKey) => {
  const def = FLIPKART_ACCOUNTS.find((a) => a.key === accountKey);
  if (!def) return null;
  const appId = (process.env[def.envId] || '').trim();
  const appSecret = (process.env[def.envSecret] || '').trim();
  return {
    ...def,
    configured: Boolean(appId && appSecret),
    maskedAppId: appId ? `${appId.slice(0, 6)}...${appId.slice(-4)}` : '',
    appId,
    appSecret
  };
};

export const getFlipkartAccessToken = async (accountKey, forceRefresh = false) => {
  const cfg = getAccountConfig(accountKey);
  if (!cfg || !cfg.configured) {
    throw new Error(`Flipkart credentials not configured for ${accountKey}`);
  }

  const cached = tokenCache.get(accountKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const basic = Buffer.from(`${cfg.appId}:${cfg.appSecret}`).toString('base64');
  const url = 'https://api.flipkart.net/oauth-service/oauth/token?grant_type=client_credentials&scope=Seller_Api';

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: 'application/json'
    }
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    const msg = data?.error_description || data?.error || data?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }

  const expiresInSec = Number(data.expires_in || 3600);
  tokenCache.set(accountKey, {
    token: data.access_token,
    expiresAt: Date.now() + expiresInSec * 1000
  });
  return data.access_token;
};

const normalizeStatus = (s) => String(s || 'PENDING').toUpperCase().trim();

/**
 * Fetches shipments from Flipkart Seller API v3 for one account and upserts them into MongoDB.
 */
export const syncAccountShipments = async (accountKey, daysBack = 30) => {
  const cfg = getAccountConfig(accountKey);
  if (!cfg) throw new Error('Invalid Flipkart account key');
  if (!cfg.configured) {
    return {
      accountKey,
      label: cfg.label,
      ok: false,
      state: 'not_configured',
      message: 'API credentials missing in server .env',
      syncedCount: 0
    };
  }

  let token;
  try {
    token = await getFlipkartAccessToken(accountKey);
  } catch (err) {
    const msg = String(err.message || err);
    const isPending = /invalid|unauthorized|401|403|not active|pending/i.test(msg);
    return {
      accountKey,
      label: cfg.label,
      ok: false,
      state: isPending ? 'pending_approval' : 'auth_error',
      message: isPending
        ? `Waiting for Flipkart approval (${msg})`
        : `Auth failed: ${msg}`,
      syncedCount: 0
    };
  }

  const toDate = new Date();
  const fromDate = new Date(Date.now() - Math.max(1, Number(daysBack) || 30) * 86_400_000);

  const filterPayload = {
    filter: {
      type: 'preDispatch',
      states: ['APPROVED', 'PACKING_IN_PROGRESS', 'FORM_FAILED', 'PACKED', 'READY_TO_DISPATCH'],
      orderDate: {
        from: fromDate.toISOString(),
        to: toDate.toISOString()
      }
    },
    pagination: {
      pageSize: 20
    }
  };

  let syncedCount = 0;
  let errors = [];

  for (const mode of ['preDispatch', 'postDispatch', 'cancelled']) {
    const body = {
      filter: {
        type: mode,
        orderDate: {
          from: fromDate.toISOString(),
          to: toDate.toISOString()
        }
      },
      pagination: { pageSize: 20 }
    };

    try {
      let nextPageUrl = null;
      let pageGuard = 0;

      do {
        const url = nextPageUrl
          ? `https://api.flipkart.net/sellers${nextPageUrl}`
          : 'https://api.flipkart.net/sellers/v3/shipments/filter/';

        const res = await fetch(url, {
          method: nextPageUrl ? 'GET' : 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: nextPageUrl ? undefined : JSON.stringify(body)
        });

        if (!res.ok) {
          const text = await res.text().catch(() => '');
          errors.push(`${mode}: HTTP ${res.status} ${text.slice(0, 120)}`);
          break;
        }

        const data = await res.json().catch(() => ({}));
        const shipments = Array.isArray(data?.shipments) ? data.shipments : [];

        for (const sh of shipments) {
          const items = Array.isArray(sh?.orderItems) ? sh.orderItems : [];
          for (const it of items) {
            const orderItemId = String(it?.orderItemId || `${sh?.shipmentId || 'SH'}_${it?.sku || syncedCount}`);
            const qty = Math.max(1, Number(it?.quantity || 1));
            const sellingPrice = Number(it?.priceComponents?.sellingPrice ?? it?.priceComponents?.customerPrice ?? 0);
            const totalPrice = Number(it?.priceComponents?.totalPrice ?? sellingPrice * qty);

            await FlipkartOrder.findOneAndUpdate(
              { orderItemId },
              {
                $set: {
                  accountKey: cfg.key,
                  accountLabel: cfg.label,
                  orderId: String(it?.orderId || sh?.orderId || ''),
                  orderItemId,
                  shipmentId: String(sh?.shipmentId || ''),
                  status: normalizeStatus(it?.status || sh?.status || mode),
                  sku: String(it?.sku || ''),
                  fsn: String(it?.fsn || ''),
                  title: String(it?.title || ''),
                  quantity: qty,
                  sellingPrice,
                  totalPrice,
                  paymentType: String(it?.paymentType || sh?.paymentType || ''),
                  buyerName: String(sh?.buyerDetails?.firstName ? `${sh.buyerDetails.firstName} ${sh.buyerDetails.lastName || ''}`.trim() : ''),
                  buyerCity: String(sh?.buyerDetails?.deliveryAddress?.city || ''),
                  buyerState: String(sh?.buyerDetails?.deliveryAddress?.state || ''),
                  trackingId: String(sh?.trackingId || ''),
                  courierName: String(sh?.courierName || ''),
                  orderDate: it?.orderDate ? new Date(it.orderDate) : (sh?.orderDate ? new Date(sh.orderDate) : null),
                  dispatchByDate: sh?.dispatchByDate ? new Date(sh.dispatchByDate) : null,
                  syncedAt: new Date(),
                  raw: { shipment: sh, item: it }
                }
              },
              { upsert: true, new: true }
            );
            syncedCount += 1;
          }
        }

        nextPageUrl = data?.hasMore && data?.nextPageUrl ? data.nextPageUrl : null;
        pageGuard += 1;
      } while (nextPageUrl && pageGuard < 10);
    } catch (err) {
      errors.push(`${mode}: ${err.message}`);
    }
  }

  return {
    accountKey,
    label: cfg.label,
    ok: errors.length === 0 || syncedCount > 0,
    state: 'connected',
    message: errors.length
      ? `Synced ${syncedCount} items (${errors.join('; ')})`
      : `Synced ${syncedCount} order item(s) successfully`,
    syncedCount
  };
};
