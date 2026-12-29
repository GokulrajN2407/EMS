import React, { useState, useEffect, useCallback } from 'react';
import API from '../services/api';
import toast from 'react-hot-toast';
import sriTechLogo from '../assets/sri-tech-flipkart-logo.png';
import smGroupsLogo from '../assets/sm-groups-flipkart-logo.jpg';
import smMarkLogo from '../assets/sm_groups_logo.png';
import {
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  Truck,
  AlertCircle,
  Loader2,
  MapPin,
  Package,
  ShoppingBag,
  Play
} from 'lucide-react';

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s.includes('DELIVERED')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (s.includes('CANCEL') || s.includes('RETURN')) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (s.includes('DISPATCH') || s.includes('SHIPPED') || s.includes('TRANSIT')) {
    return 'bg-blue-50 text-blue-700 border-blue-200';
  }
  if (s.includes('PACK') || s.includes('READY')) {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
  return 'bg-amber-50 text-amber-800 border-amber-200';
};

const FlipkartOrdersPage = () => {
  const [accounts, setAccounts] = useState([]);
  const [accountStates, setAccountStates] = useState({});
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({ total: 0, pending: 0, dispatched: 0, delivered: 0, cancelled: 0, totalValue: 0 });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [testingKey, setTestingKey] = useState('');

  // Filters
  const [accountFilter, setAccountFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const fetchStatus = useCallback(async () => {
    try {
      const res = await API.get('/flipkart/status');
      setAccounts(Array.isArray(res.data?.accounts) ? res.data.accounts : []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load Flipkart account status');
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (accountFilter !== 'all') params.set('account', accountFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const res = await API.get(`/flipkart/orders?${params.toString()}`);
      setOrders(Array.isArray(res.data?.orders) ? res.data.orders : []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load Flipkart orders');
    } finally {
      setLoading(false);
    }
  }, [accountFilter, statusFilter, search, fromDate, toDate]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleTestAccount = async (key) => {
    setTestingKey(key);
    try {
      const res = await API.post(`/flipkart/test/${key}`);
      setAccountStates((prev) => ({ ...prev, [key]: res.data }));
      if (res.data?.success) {
        toast.success(res.data.message);
      } else {
        toast(res.data?.message || 'Still waiting for Flipkart approval', { icon: '⏳' });
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Connection test failed');
    } finally {
      setTestingKey('');
    }
  };

  const handleSyncAll = async (targetKey = '') => {
    setSyncing(true);
    try {
      const res = await API.post('/flipkart/sync', {
        accountKey: targetKey || undefined,
        daysBack: 30
      });
      const results = Array.isArray(res.data?.results) ? res.data.results : [];
      const nextStates = {};
      results.forEach((r) => {
        nextStates[r.accountKey] = {
          success: r.ok,
          state: r.state,
          message: r.message
        };
      });
      setAccountStates((prev) => ({ ...prev, ...nextStates }));

      const total = Number(res.data?.totalSynced || 0);
      if (total > 0) {
        toast.success(`Synced ${total} Flipkart order item(s)!`);
      } else {
        const pendingCount = results.filter((r) => r.state === 'pending_approval').length;
        if (pendingCount > 0) {
          toast(`Checked ${results.length} account(s) — ${pendingCount} still waiting for Flipkart approval.`, { icon: '⏳' });
        } else {
          toast.success('Sync completed — no new orders found.');
        }
      }
      await Promise.all([fetchStatus(), fetchOrders()]);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-blue-50/80 border border-blue-100 flex items-center justify-center shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#FFE500] shadow-xs flex items-center justify-center">
              <svg
                role="img"
                aria-label="Flipkart"
                viewBox="0 0 24 24"
                className="w-5 h-5 text-[#2874F0] fill-current"
                xmlns="http://www.w3.org/2000/svg"
              >
                <title>Flipkart</title>
                <path d="M3.833 1.333a.993.993 0 0 0-.333.061V1c0-.551.449-1 1-1h14.667c.551 0 1 .449 1 1v.333H3.833zm17.334 2.334H2.833c-.551 0-1 .449-1 1V23c0 .551.449 1 1 1h7.3l1.098-5.645h-2.24c-.051 0-5.158-.241-5.158-.241l4.639-.327-.078-.366-1.978-.285 1.882-.158-.124-.449-3.075-.467s3.341-.373 3.392-.373h3.232l.247-1.331c.289-1.616.945-2.807 1.973-3.693 1.033-.892 2.344-1.332 3.937-1.332.643 0 1.053.151 1.231.463.118.186.201.516.279.859.074.352.14.671.095.903-.057.345-.461.465-1.197.465h-.253c-1.327 0-2.134.763-2.405 2.31l-.243 1.355h1.54c.574 0 .781.402.622 1.306-.17.941-.539 1.36-1.111 1.36H14.9L13.804 24h7.362c.551 0 1-.449 1-1V4.667a1 1 0 0 0-.999-1zM20.5 2.333A.334.334 0 0 0 20.167 2H3.833a.334.334 0 0 0-.333.333V3h17v-.667z" />
              </svg>
            </div>
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight leading-tight">
              Flipkart Orders
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Live order sync across THESRITECH, TSMGSERVICES &amp; THESMGROUPS
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={syncing}
            onClick={() => handleSyncAll(accountFilter !== 'all' ? accountFilter : '')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2874F0] hover:bg-[#1E60D5] text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Orders Now'}
          </button>
        </div>
      </div>

      {/* Connected Seller Accounts Strip (Real Brand Logos) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {accounts.map((acc) => {
          const st = accountStates[acc.key];
          const isConnected = st?.state === 'connected' || acc.orderCount > 0;
          const isPending = st?.state === 'pending_approval';
          const isSelected = accountFilter === acc.key;

          return (
            <div
              key={acc.key}
              onClick={() => setAccountFilter(isSelected ? 'all' : acc.key)}
              className={`bg-white border rounded-2xl p-4 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-3 cursor-pointer ${
                isSelected
                  ? 'border-[#2874F0] ring-2 ring-blue-100'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              {/* Top Row: Official Logo + Status Badge */}
              <div className="flex items-start justify-between gap-3">
                <div className="h-12 flex items-center min-w-0">
                  {acc.key === 'sritech' ? (
                    <img
                      src={sriTechLogo}
                      alt="Sri Tech Engineering"
                      className="h-12 w-auto max-w-[155px] object-contain"
                    />
                  ) : acc.key === 'sm' ? (
                    <img
                      src={smGroupsLogo}
                      alt="The SM Groups"
                      className="h-11 w-auto max-w-[175px] object-contain"
                    />
                  ) : (
                    <div className="inline-flex items-center gap-2.5 min-w-0">
                      <img
                        src={smMarkLogo}
                        alt="TSMG Services"
                        className="h-10 w-10 object-contain shrink-0"
                      />
                      <div className="leading-tight min-w-0">
                        <div className="text-sm font-extrabold tracking-tight text-slate-900 truncate">
                          TSMG SERVICES
                        </div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 truncate">
                          The SM Groups
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                    isConnected
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isPending
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : acc.configured
                      ? 'bg-blue-50 text-[#2874F0] border-blue-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {isConnected ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" /> Connected
                    </>
                  ) : isPending ? (
                    <>
                      <Clock className="w-3 h-3" /> Pending Approval
                    </>
                  ) : acc.configured ? (
                    <>
                      <AlertCircle className="w-3 h-3" /> Keys Ready
                    </>
                  ) : (
                    'Not Set'
                  )}
                </span>
              </div>

              {/* Account ID / App Subtitle */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-bold text-slate-900">{acc.label}</span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="text-[11px] text-slate-500">{acc.appName}</span>
                </div>
                {acc.maskedAppId && (
                  <span className="text-[10px] font-mono font-semibold text-slate-500 shrink-0">
                    {acc.maskedAppId}
                  </span>
                )}
              </div>

              {st?.message && (
                <p
                  className={`text-[11px] font-medium px-2.5 py-1.5 rounded-lg border ${
                    st.success
                      ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50/70 text-amber-900 border-amber-200'
                  }`}
                >
                  {st.message}
                </p>
              )}

              {/* Footer: Orders Count + Test API */}
              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 tabular-nums">
                  <ShoppingBag className="w-3.5 h-3.5 text-slate-400" />
                  <span>{acc.orderCount} Orders</span>
                  {acc.lastSyncedAt && (
                    <span className="text-slate-400 font-normal">
                      · {formatDate(acc.lastSyncedAt)}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  disabled={testingKey === acc.key || !acc.configured}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTestAccount(acc.key);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-[11px] font-bold text-[#2874F0] cursor-pointer disabled:opacity-50 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-white whitespace-nowrap transition"
                >
                  <Play className="w-3 h-3" />
                  {testingKey === acc.key ? 'Testing...' : 'Test API'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* KPI Strip (Clean Subtle Hierarchy) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Orders', value: summary.total, card: 'bg-white border-slate-200', dot: 'bg-[#2874F0]', valCls: 'text-slate-900', lblCls: 'text-slate-600' },
          { label: 'Pending / Pack', value: summary.pending, card: 'bg-amber-50/45 border-amber-200', dot: 'bg-amber-500', valCls: 'text-amber-800', lblCls: 'text-amber-800' },
          { label: 'Dispatched', value: summary.dispatched, card: 'bg-blue-50/40 border-blue-200', dot: 'bg-blue-500', valCls: 'text-blue-700', lblCls: 'text-blue-800' },
          { label: 'Delivered', value: summary.delivered, card: 'bg-emerald-50/45 border-emerald-200', dot: 'bg-emerald-500', valCls: 'text-emerald-700', lblCls: 'text-emerald-800' },
          { label: 'Cancel / Return', value: summary.cancelled, card: 'bg-rose-50/40 border-rose-200', dot: 'bg-rose-500', valCls: 'text-rose-700', lblCls: 'text-rose-800' },
          { label: 'Order Value', value: formatINR(summary.totalValue), card: 'bg-white border-slate-200', dot: 'bg-emerald-600', valCls: 'text-slate-900', lblCls: 'text-slate-600' }
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`border rounded-2xl p-3.5 shadow-xs hover:shadow-sm transition ${kpi.card}`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className={`text-[11px] font-bold uppercase tracking-wide truncate ${kpi.lblCls}`}>
                {kpi.label}
              </p>
              <span className={`w-2 h-2 rounded-full shrink-0 ${kpi.dot}`} />
            </div>
            <p className={`text-2xl font-extrabold tabular-nums leading-none mt-1.5 truncate ${kpi.valCls}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Account Tabs */}
          <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-0.5 text-xs font-semibold flex-wrap self-start">
            {[
              { id: 'all', label: 'All Accounts' },
              { id: 'sritech', label: 'THESRITECH' },
              { id: 'tsmg', label: 'TSMGSERVICES' },
              { id: 'sm', label: 'THESMGROUPS' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setAccountFilter(t.id)}
                className={`px-3.5 py-1.5 rounded-lg cursor-pointer transition whitespace-nowrap ${
                  accountFilter === t.id
                    ? 'bg-[#2874F0] text-white shadow-xs font-bold'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Search & Dates */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Order ID, SKU, buyer, city..."
                className="pl-8 pr-3 py-1.5 w-52 sm:w-64 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2874F0]"
              />
            </div>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#2874F0]"
            />
            <span className="text-xs font-semibold text-slate-500">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#2874F0]"
            />
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-100">
          {[
            { id: 'all', label: 'All Statuses' },
            { id: 'APPROVED', label: 'Approved / New' },
            { id: 'PACKED', label: 'Packed / Ready' },
            { id: 'DISPATCH', label: 'Dispatched' },
            { id: 'DELIVERED', label: 'Delivered' },
            { id: 'CANCEL', label: 'Cancelled / Return' }
          ].map((sf) => (
            <button
              key={sf.id}
              type="button"
              onClick={() => setStatusFilter(sf.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition whitespace-nowrap ${
                statusFilter === sf.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {sf.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 flex items-center justify-center gap-2 text-slate-700 font-semibold shadow-xs">
          <Loader2 className="w-5 h-5 animate-spin text-[#2874F0]" /> Loading Flipkart orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-12 text-center space-y-3 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto">
            <Package className="w-7 h-7 text-[#2874F0]" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-bold text-slate-900">No Flipkart orders synced yet</p>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              Your 3 Self-Access API keys (<strong>THESRITECH</strong>, <strong>TSMGSERVICES</strong>, <strong>THESMGROUPS</strong>) are saved. Once Flipkart approves them, click{' '}
              <strong className="text-[#2874F0]">Test API</strong> or{' '}
              <strong className="text-[#2874F0]">Sync Orders Now</strong> to pull live orders automatically.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {orders.map((o) => (
            <div
              key={o._id}
              className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm hover:border-slate-300 transition flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[10px] font-bold">
                    {o.accountLabel || o.accountKey?.toUpperCase()}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-900">
                    {o.orderId || o.orderItemId}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${getStatusBadge(o.status)}`}>
                    {o.status}
                  </span>
                  {o.paymentType && (
                    <span className="text-[10px] font-semibold text-slate-500 uppercase">
                      {o.paymentType}
                    </span>
                  )}
                </div>

                <p className="text-sm font-bold text-slate-900 truncate" title={o.title}>
                  {o.title || o.sku || 'Flipkart Order Item'}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  {o.sku && (
                    <span>
                      SKU: <strong className="text-slate-800">{o.sku}</strong>
                    </span>
                  )}
                  <span>
                    Qty: <strong className="text-slate-800">{o.quantity}</strong>
                  </span>
                  {(o.buyerName || o.buyerCity) && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {[o.buyerName, o.buyerCity, o.buyerState].filter(Boolean).join(', ')}
                    </span>
                  )}
                  {o.trackingId && (
                    <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                      <Truck className="w-3 h-3" /> {o.trackingId}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0 border-t lg:border-t-0 pt-2 lg:pt-0 border-slate-100">
                <div className="text-left lg:text-right text-xs text-slate-500">
                  <div>Order: <strong className="text-slate-800">{formatDate(o.orderDate)}</strong></div>
                  {o.dispatchByDate && (
                    <div>Dispatch: <strong className="text-amber-700">{formatDate(o.dispatchByDate)}</strong></div>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Total</p>
                  <p className="text-base font-extrabold text-slate-900 tabular-nums">
                    {formatINR(o.totalPrice)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default FlipkartOrdersPage;
