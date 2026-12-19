import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import {
  ShoppingCart,
  Package,
  Users,
  Truck,
  Wallet,
  BarChart3,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  Download,
  Edit2,
  Trash2,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  ExternalLink
} from 'lucide-react';

const PLATFORMS = ['Amazon', 'Flipkart', 'JioMart', 'IndiaMART', 'Toolsvilla', 'Other'];

const PLATFORM_STYLES = {
  Amazon: 'bg-amber-50 text-amber-800 border-amber-200',
  Flipkart: 'bg-blue-50 text-blue-800 border-blue-200',
  JioMart: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  IndiaMART: 'bg-teal-50 text-teal-800 border-teal-200',
  Toolsvilla: 'bg-orange-50 text-orange-800 border-orange-200',
  Other: 'bg-slate-100 text-slate-700 border-slate-200'
};

const ORDER_STATUS_STYLES = {
  New: 'bg-sky-50 text-sky-700 border-sky-200',
  Confirmed: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Packing: 'bg-amber-50 text-amber-800 border-amber-200',
  Dispatched: 'bg-purple-50 text-purple-700 border-purple-200',
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Returned: 'bg-rose-50 text-rose-700 border-rose-200',
  Cancelled: 'bg-slate-100 text-slate-600 border-slate-200'
};

const SETTLEMENT_STYLES = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Partial: 'bg-blue-50 text-blue-700 border-blue-200',
  Settled: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Refunded: 'bg-rose-50 text-rose-700 border-rose-200'
};

const formatINR = (val) => `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;

const EMPTY_ORDER_FORM = {
  platform: 'Amazon',
  platformOrderId: '',
  orderDate: new Date().toISOString().split('T')[0],
  customerName: '',
  phone: '',
  city: '',
  pincode: '',
  address: '',
  productId: '',
  sku: '',
  productName: '',
  qty: 1,
  unitPrice: '',
  costPrice: '',
  platformFee: 0,
  shippingCost: 0,
  otherCost: 0,
  orderStatus: 'Confirmed',
  courierPartner: '',
  awbNumber: '',
  paymentMode: 'Marketplace Payout',
  settlementStatus: 'Pending',
  amountReceived: 0,
  notes: ''
};

const CommerceHubPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedPlatform, setSelectedPlatform] = useState('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [settlementFilter, setSettlementFilter] = useState('all');
  const [dispatchFilter, setDispatchFilter] = useState('pending_pack');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);

  // New / Edit Order Modal
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [orderForm, setOrderForm] = useState(EMPTY_ORDER_FORM);
  const [savingOrder, setSavingOrder] = useState(false);

  // Dispatch Modal
  const [dispatchModalOrder, setDispatchModalOrder] = useState(null);
  const [dispatchForm, setDispatchForm] = useState({ courierPartner: '', awbNumber: '', boxCount: 1, weightKg: '', remarks: '' });
  const [dispatchLabelFile, setDispatchLabelFile] = useState(null);
  const [savingDispatch, setSavingDispatch] = useState(false);

  // Settlement / Payment Modal
  const [paymentModalOrder, setPaymentModalOrder] = useState(null);
  const [paymentForm, setPaymentForm] = useState({ paymentMode: 'Marketplace Payout', settlementStatus: 'Settled', amountReceived: 0, settlementRef: '' });
  const [savingPayment, setSavingPayment] = useState(false);

  // Quick Stock Modal
  const [stockModal, setStockModal] = useState(null);
  const [stockQty, setStockQty] = useState('');
  const [stockNote, setStockNote] = useState('');
  const [savingStock, setSavingStock] = useState(false);

  const loadHubData = useCallback(async () => {
    try {
      setLoading(true);
      const summaryParams = {
        platform: selectedPlatform !== 'all' ? selectedPlatform : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined
      };
      const orderParams = {
        platform: selectedPlatform !== 'all' ? selectedPlatform : undefined,
        orderStatus: activeTab === 'orders' && statusFilter !== 'all' ? statusFilter : undefined,
        settlementStatus: activeTab === 'accounts' && settlementFilter !== 'all' ? settlementFilter : undefined,
        dispatchQueue: activeTab === 'dispatch' ? dispatchFilter : undefined,
        search: search.trim() || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined
      };

      const [sumRes, ordRes, prodRes] = await Promise.all([
        api.get('/commerce/summary', { params: summaryParams }),
        api.get('/commerce/orders', { params: orderParams }),
        api.get('/products?limit=1000')
      ]);

      setSummary(sumRes.data);
      setOrders(ordRes.data?.orders || []);
      const prodList = Array.isArray(prodRes.data)
        ? prodRes.data
        : (Array.isArray(prodRes.data?.products) ? prodRes.data.products : []);
      setProducts(prodList);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load Operations Hub');
    } finally {
      setLoading(false);
    }
  }, [selectedPlatform, activeTab, statusFilter, settlementFilter, dispatchFilter, search, startDate, endDate]);

  useEffect(() => {
    loadHubData();
  }, [loadHubData]);

  const stoveAndProductOptions = useMemo(() => {
    return [...products].sort((a, b) => {
      if (a.source === 'sritech' && b.source !== 'sritech') return -1;
      if (a.source !== 'sritech' && b.source === 'sritech') return 1;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [products]);

  const openNewOrderModal = () => {
    setEditingOrder(null);
    setOrderForm({
      ...EMPTY_ORDER_FORM,
      platform: selectedPlatform !== 'all' ? selectedPlatform : 'Amazon'
    });
    setOrderModalOpen(true);
  };

  const openEditOrderModal = (ord) => {
    const firstItem = ord.items?.[0] || {};
    setEditingOrder(ord);
    setOrderForm({
      platform: ord.platform || 'Amazon',
      platformOrderId: ord.platformOrderId || '',
      orderDate: ord.orderDate ? new Date(ord.orderDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      customerName: ord.customerName || '',
      phone: ord.phone || '',
      city: ord.city || '',
      pincode: ord.pincode || '',
      address: ord.address || '',
      productId: firstItem.productId || '',
      sku: firstItem.sku || '',
      productName: firstItem.productName || '',
      qty: firstItem.qty || 1,
      unitPrice: firstItem.unitPrice ?? '',
      costPrice: firstItem.costPrice ?? '',
      platformFee: ord.platformFee || 0,
      shippingCost: ord.shippingCost || 0,
      otherCost: ord.otherCost || 0,
      orderStatus: ord.orderStatus || 'New',
      courierPartner: ord.packingDetails?.courierPartner || '',
      awbNumber: ord.packingDetails?.awbNumber || '',
      paymentMode: ord.paymentDetails?.paymentMode || 'Marketplace Payout',
      settlementStatus: ord.paymentDetails?.settlementStatus || 'Pending',
      amountReceived: ord.paymentDetails?.amountReceived || 0,
      notes: ord.notes || ''
    });
    setOrderModalOpen(true);
  };

  const handleSelectProductInOrder = (prodId) => {
    const found = products.find((p) => p._id === prodId);
    if (!found) {
      setOrderForm((prev) => ({ ...prev, productId: '' }));
      return;
    }
    setOrderForm((prev) => ({
      ...prev,
      productId: found._id,
      sku: found.sku || found.barcode || found.modelCode || '',
      productName: found.name,
      unitPrice: found.price || prev.unitPrice || 0,
      costPrice: found.costPrice || prev.costPrice || 0
    }));
  };

  const liveOrderPreview = useMemo(() => {
    const qty = Math.max(1, Number(orderForm.qty || 1));
    const gross = Number(orderForm.unitPrice || 0) * qty;
    const cost = Number(orderForm.costPrice || 0) * qty;
    const fees = Number(orderForm.platformFee || 0) + Number(orderForm.shippingCost || 0) + Number(orderForm.otherCost || 0);
    return { gross, cost, netProfit: gross - cost - fees };
  }, [orderForm]);

  const handleSaveOrder = async (e) => {
    e.preventDefault();
    if (!orderForm.customerName.trim() || !orderForm.productName.trim()) {
      toast.error('Customer name and product name are required');
      return;
    }
    try {
      setSavingOrder(true);
      const qty = Math.max(1, Number(orderForm.qty || 1));
      const unitPrice = Number(orderForm.unitPrice || 0);
      const costPrice = Number(orderForm.costPrice || 0);
      const grossAmount = unitPrice * qty;
      const costAmount = costPrice * qty;

      const payload = {
        platform: orderForm.platform,
        platformOrderId: orderForm.platformOrderId,
        orderDate: orderForm.orderDate,
        customerName: orderForm.customerName.trim(),
        phone: orderForm.phone,
        city: orderForm.city,
        pincode: orderForm.pincode,
        address: orderForm.address,
        items: [{
          productId: orderForm.productId || null,
          sku: orderForm.sku,
          productName: orderForm.productName.trim(),
          qty,
          unitPrice,
          costPrice
        }],
        grossAmount,
        costAmount,
        platformFee: Number(orderForm.platformFee || 0),
        shippingCost: Number(orderForm.shippingCost || 0),
        otherCost: Number(orderForm.otherCost || 0),
        orderStatus: orderForm.orderStatus,
        packingDetails: {
          courierPartner: orderForm.courierPartner,
          awbNumber: orderForm.awbNumber
        },
        paymentDetails: {
          paymentMode: orderForm.paymentMode,
          settlementStatus: orderForm.settlementStatus,
          amountReceived: Number(orderForm.amountReceived || 0)
        },
        notes: orderForm.notes
      };

      if (editingOrder) {
        await api.put(`/commerce/orders/${editingOrder._id}`, payload);
        toast.success('Order updated!');
      } else {
        await api.post('/commerce/orders', payload);
        toast.success('Order created!');
      }
      setOrderModalOpen(false);
      loadHubData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save order');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleQuickStatusChange = async (order, nextStatus) => {
    try {
      await api.put(`/commerce/orders/${order._id}`, { orderStatus: nextStatus });
      toast.success(`Order ${order.orderNumber} marked ${nextStatus}`);
      loadHubData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  const handleDeleteOrder = async (order) => {
    if (!window.confirm(`Delete order ${order.orderNumber} (${order.customerName})?`)) return;
    try {
      await api.delete(`/commerce/orders/${order._id}`);
      toast.success('Order deleted');
      loadHubData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete order');
    }
  };

  const openDispatchModal = (ord) => {
    setDispatchModalOrder(ord);
    setDispatchLabelFile(null);
    setDispatchForm({
      courierPartner: ord.packingDetails?.courierPartner || '',
      awbNumber: ord.packingDetails?.awbNumber || '',
      boxCount: ord.packingDetails?.boxCount || 1,
      weightKg: ord.packingDetails?.weightKg || '',
      remarks: ord.packingDetails?.remarks || ''
    });
  };

  const handleSaveDispatch = async (e, targetStatus) => {
    e.preventDefault();
    if (!dispatchModalOrder) return;
    try {
      setSavingDispatch(true);
      if (targetStatus === 'Dispatched' && dispatchLabelFile) {
        const fd = new FormData();
        fd.append('shippingLabel', dispatchLabelFile);
        fd.append('courierPartner', dispatchForm.courierPartner || 'Courier');
        fd.append('awbNumber', dispatchForm.awbNumber || '');
        fd.append('remarks', dispatchForm.remarks || '');
        await api.post(`/commerce/orders/${dispatchModalOrder._id}/shipping-label`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success('Shipping label uploaded & moved to In Transit!');
      } else {
        await api.put(`/commerce/orders/${dispatchModalOrder._id}`, {
          orderStatus: targetStatus,
          packingDetails: {
            courierPartner: dispatchForm.courierPartner,
            awbNumber: dispatchForm.awbNumber,
            boxCount: Number(dispatchForm.boxCount || 1),
            weightKg: Number(dispatchForm.weightKg || 0),
            remarks: dispatchForm.remarks
          }
        });
        toast.success(targetStatus === 'Dispatched' ? 'Order moved to In Transit!' : 'Packing details saved!');
      }
      setDispatchModalOrder(null);
      loadHubData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update dispatch');
    } finally {
      setSavingDispatch(false);
    }
  };

  const openPaymentModal = (ord) => {
    const netExpected = Math.max(0, Number(ord.grossAmount || 0) - Number(ord.platformFee || 0));
    setPaymentModalOrder(ord);
    setPaymentForm({
      paymentMode: ord.paymentDetails?.paymentMode || 'Marketplace Payout',
      settlementStatus: ord.paymentDetails?.settlementStatus || 'Settled',
      amountReceived: ord.paymentDetails?.amountReceived || netExpected,
      settlementRef: ord.paymentDetails?.settlementRef || ''
    });
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!paymentModalOrder) return;
    try {
      setSavingPayment(true);
      await api.put(`/commerce/orders/${paymentModalOrder._id}`, {
        paymentDetails: {
          paymentMode: paymentForm.paymentMode,
          settlementStatus: paymentForm.settlementStatus,
          amountReceived: Number(paymentForm.amountReceived || 0),
          settlementRef: paymentForm.settlementRef
        }
      });
      toast.success('Payment / settlement updated!');
      setPaymentModalOrder(null);
      loadHubData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update payment');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleSaveStockMovement = async (e) => {
    e.preventDefault();
    if (!stockModal?.product) return;
    const qty = Number(stockQty);
    if (Number.isNaN(qty) || qty < 0) {
      toast.error('Please enter valid quantity');
      return;
    }
    try {
      setSavingStock(true);
      await api.post(`/products/${stockModal.product._id}/stock-movement`, {
        action: stockModal.action,
        quantity: qty,
        note: stockNote
      });
      toast.success('Stock updated!');
      setStockModal(null);
      loadHubData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update stock');
    } finally {
      setSavingStock(false);
    }
  };

  const exportCsv = (rows, headers, filename) => {
    const csvLines = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportOrdersCsv = () => {
    const rows = orders.map((o) => ({
      OrderNo: o.orderNumber,
      Platform: o.platform,
      PlatformOrderId: o.platformOrderId || '',
      Date: o.orderDate ? new Date(o.orderDate).toLocaleDateString('en-IN') : '',
      Customer: o.customerName,
      Phone: o.phone || '',
      City: o.city || '',
      Pincode: o.pincode || '',
      Items: (o.items || []).map((i) => `${i.productName} x${i.qty}`).join(' | '),
      Status: o.orderStatus,
      Courier: o.packingDetails?.courierPartner || '',
      AWB: o.packingDetails?.awbNumber || '',
      GrossAmount: o.grossAmount || 0,
      ProductCost: o.costAmount || 0,
      PlatformFee: o.platformFee || 0,
      ShippingCost: o.shippingCost || 0,
      NetProfit: o.netProfit || 0,
      Settlement: o.paymentDetails?.settlementStatus || 'Pending',
      Received: o.paymentDetails?.amountReceived || 0
    }));
    exportCsv(
      rows,
      ['OrderNo', 'Platform', 'PlatformOrderId', 'Date', 'Customer', 'Phone', 'City', 'Pincode', 'Items', 'Status', 'Courier', 'AWB', 'GrossAmount', 'ProductCost', 'PlatformFee', 'ShippingCost', 'NetProfit', 'Settlement', 'Received'],
      `SM_Groups_Orders_${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  const fin = summary?.financials || {};
  const stockSum = summary?.stockSummary || {};
  const leadSum = summary?.leadSummary || {};
  const platformStats = summary?.platforms || [];
  const profitMargin = fin.grossRevenue > 0 ? ((fin.netProfit / fin.grossRevenue) * 100).toFixed(1) : '0.0';

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'orders', label: 'Order Management', icon: ShoppingCart, count: fin.totalOrders },
    { id: 'stock', label: 'Stock Management', icon: Package, count: stockSum.live },
    { id: 'dispatch', label: 'Packing & Dispatch', icon: Truck, count: fin.packingQueue },
    { id: 'accounts', label: 'Accounts & Payments', icon: Wallet },
    { id: 'reports', label: 'Profit & Sales Reports', icon: BarChart3 }
  ];

  return (
    <div className="space-y-5">
      {/* Header + Sales Channel Switcher (Diagram Header) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              THE SM GROUPS — Centralized EMS Hub
            </span>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
              Omnichannel Orders, Dispatch, Accounts &amp; Profit
            </h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={loadHubData}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportOrdersCsv}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={openNewOrderModal}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus size={15} />
              <span>New Order</span>
            </button>
          </div>
        </div>

        {/* Interactive Sales Channels Row (Amazon, Flipkart, JioMart, IndiaMART, Toolsvilla, Other) */}
        <div className="flex items-center gap-2 flex-wrap pt-1">
          <button
            type="button"
            onClick={() => setSelectedPlatform('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              selectedPlatform === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All Platforms ({platformStats.reduce((s, p) => s + p.orders, 0)})
          </button>
          {PLATFORMS.map((p) => {
            const st = platformStats.find((x) => x.platform === p);
            const active = selectedPlatform === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setSelectedPlatform(active ? 'all' : p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : `${PLATFORM_STYLES[p]} hover:opacity-90`
                }`}
              >
                {p} ({st?.orders || 0})
              </button>
            );
          })}
        </div>

        {/* 6-Module Navigation Bar */}
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-100">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
          <Link
            to={isAdmin ? '/admin/leads' : '/employee/leads'}
            className="ml-auto px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Users size={14} />
            <span>Lead Management ({leadSum.totalLeads || 0})</span>
            <ExternalLink size={12} />
          </Link>
        </div>
      </div>

      {/* OVERVIEW TAB — 6 Core Modules from Diagram */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. Order Management */}
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-slate-400 transition-all shadow-2xs cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                  <ShoppingCart size={20} />
                </div>
                <ArrowRight size={16} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
              </div>
              <h3 className="font-bold text-slate-900 text-base mt-3">Order Management</h3>
              <p className="text-xs text-slate-500 mt-0.5">Multi-platform orders &amp; status pipeline</p>
              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                <div><span className="text-slate-400 block text-[10px] font-bold">TOTAL</span><strong className="text-slate-900 text-sm">{fin.totalOrders || 0}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">UNITS</span><strong className="text-slate-900 text-sm">{fin.unitsSold || 0}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">DELIVERED</span><strong className="text-emerald-600 text-sm">{fin.deliveredCount || 0}</strong></div>
              </div>
            </button>

            {/* 2. Stock Management */}
            <button
              type="button"
              onClick={() => setActiveTab('stock')}
              className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-slate-400 transition-all shadow-2xs cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Package size={20} />
                </div>
                <ArrowRight size={16} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
              </div>
              <h3 className="font-bold text-slate-900 text-base mt-3">Stock Management</h3>
              <p className="text-xs text-slate-500 mt-0.5">Opening, Come (+In), Go (-Out), Live &amp; Req</p>
              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                <div><span className="text-slate-400 block text-[10px] font-bold">LIVE STOCK</span><strong className="text-emerald-700 text-sm">{stockSum.live || 0}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">REQUIREMENTS</span><strong className="text-amber-700 text-sm">{stockSum.requirements || 0}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">LOW STOCK</span><strong className="text-rose-600 text-sm">{stockSum.lowStockCount || 0}</strong></div>
              </div>
            </button>

            {/* 3. Lead Management */}
            <Link
              to={isAdmin ? '/admin/leads' : '/employee/leads'}
              className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-slate-400 transition-all shadow-2xs group block"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                  <Users size={20} />
                </div>
                <ExternalLink size={16} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
              </div>
              <h3 className="font-bold text-slate-900 text-base mt-3">Lead Management</h3>
              <p className="text-xs text-slate-500 mt-0.5">Existing EMS CRM, Follow-ups &amp; Direct Visits</p>
              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                <div><span className="text-slate-400 block text-[10px] font-bold">TOTAL LEADS</span><strong className="text-slate-900 text-sm">{leadSum.totalLeads || 0}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">DIRECT VISIT</span><strong className="text-purple-700 text-sm">{leadSum.directVisits || 0}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">CONVERTED</span><strong className="text-emerald-600 text-sm">{leadSum.convertedLeads || 0}</strong></div>
              </div>
            </Link>

            {/* 4. Packing & Dispatch */}
            <button
              type="button"
              onClick={() => setActiveTab('dispatch')}
              className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-slate-400 transition-all shadow-2xs cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <Truck size={20} />
                </div>
                <ArrowRight size={16} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
              </div>
              <h3 className="font-bold text-slate-900 text-base mt-3">Packing &amp; Dispatch</h3>
              <p className="text-xs text-slate-500 mt-0.5">Courier AWB tracking &amp; auto stock deduction</p>
              <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                <div><span className="text-slate-400 block text-[10px] font-bold">READY TO PACK</span><strong className="text-amber-700 text-sm">{fin.packingQueue || 0}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">DISPATCHED</span><strong className="text-purple-700 text-sm">{fin.dispatchedCount || 0}</strong></div>
              </div>
            </button>

            {/* 5. Accounts & Payments */}
            <button
              type="button"
              onClick={() => setActiveTab('accounts')}
              className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-slate-400 transition-all shadow-2xs cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Wallet size={20} />
                </div>
                <ArrowRight size={16} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
              </div>
              <h3 className="font-bold text-slate-900 text-base mt-3">Accounts &amp; Payments</h3>
              <p className="text-xs text-slate-500 mt-0.5">Marketplace settlements, COD &amp; pending dues</p>
              <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                <div><span className="text-slate-400 block text-[10px] font-bold">SETTLED</span><strong className="text-emerald-600 text-sm">{formatINR(fin.amountReceived)}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">PENDING</span><strong className="text-amber-700 text-sm">{formatINR(fin.pendingSettlement)}</strong></div>
              </div>
            </button>

            {/* 6. Profit & Sales Reports */}
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-slate-400 transition-all shadow-2xs cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-center">
                  <BarChart3 size={20} />
                </div>
                <ArrowRight size={16} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
              </div>
              <h3 className="font-bold text-slate-900 text-base mt-3">Profit &amp; Sales Reports</h3>
              <p className="text-xs text-slate-500 mt-0.5">Revenue, product cost, fees &amp; net profit</p>
              <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                <div><span className="text-slate-400 block text-[10px] font-bold">GROSS SALES</span><strong className="text-slate-900 text-sm">{formatINR(fin.grossRevenue)}</strong></div>
                <div><span className="text-slate-400 block text-[10px] font-bold">NET PROFIT</span><strong className={fin.netProfit >= 0 ? 'text-emerald-600 text-sm' : 'text-rose-600 text-sm'}>{formatINR(fin.netProfit)}</strong></div>
              </div>
            </button>
          </div>

          {/* Channel-wise Summary Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">Platform-wise Performance Summary</h3>
              <span className="text-xs text-slate-500">Click any row to filter that channel</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="p-3.5 font-bold">Platform</th>
                    <th className="p-3.5 font-bold text-center">Orders</th>
                    <th className="p-3.5 font-bold text-center">Pending Pack</th>
                    <th className="p-3.5 font-bold text-center">Dispatched / Delivered</th>
                    <th className="p-3.5 font-bold text-right">Gross Sales</th>
                    <th className="p-3.5 font-bold text-right">Pending Payout</th>
                    <th className="p-3.5 font-bold text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {platformStats.map((pl) => (
                    <tr
                      key={pl.platform}
                      onClick={() => {
                        setSelectedPlatform(pl.platform);
                        setActiveTab('orders');
                      }}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="p-3.5">
                        <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${PLATFORM_STYLES[pl.platform]}`}>
                          {pl.platform}
                        </span>
                      </td>
                      <td className="p-3.5 text-center font-bold text-slate-800">{pl.orders}</td>
                      <td className="p-3.5 text-center font-bold text-amber-700">{pl.pendingDispatch}</td>
                      <td className="p-3.5 text-center font-bold text-emerald-700">{pl.dispatched + pl.delivered}</td>
                      <td className="p-3.5 text-right font-bold text-slate-900">{formatINR(pl.grossRevenue)}</td>
                      <td className="p-3.5 text-right font-semibold text-amber-700">{formatINR(pl.pendingSettlement)}</td>
                      <td className={`p-3.5 text-right font-extrabold ${pl.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {formatINR(pl.netProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Shared Search / Date Filters for Orders, Dispatch, Accounts, Reports */}
      {activeTab !== 'overview' && activeTab !== 'stock' && (
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order #, customer, phone, AWB, stove..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-slate-400"
            />
          </div>
          {activeTab === 'orders' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="py-2 px-3 text-xs border border-slate-200 rounded-lg bg-white font-semibold text-slate-700"
            >
              <option value="all">All Statuses</option>
              {['New', 'Confirmed', 'Packing', 'Dispatched', 'Delivered', 'Returned', 'Cancelled'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}
          {activeTab === 'dispatch' && (
            <select
              value={dispatchFilter}
              onChange={(e) => setDispatchFilter(e.target.value)}
              className="py-2 px-3 text-xs border border-slate-200 rounded-lg bg-white font-semibold text-slate-700"
            >
              <option value="pending_pack">Ready to Pack / Pending Dispatch</option>
              <option value="dispatched">Dispatched &amp; Delivered</option>
              <option value="all">All Orders</option>
            </select>
          )}
          {activeTab === 'accounts' && (
            <select
              value={settlementFilter}
              onChange={(e) => setSettlementFilter(e.target.value)}
              className="py-2 px-3 text-xs border border-slate-200 rounded-lg bg-white font-semibold text-slate-700"
            >
              <option value="all">All Settlements</option>
              {['Pending', 'Partial', 'Settled', 'Refunded'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="py-2 px-2.5 text-xs border border-slate-200 rounded-lg"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="py-2 px-2.5 text-xs border border-slate-200 rounded-lg"
          />
          {(search || startDate || endDate || statusFilter !== 'all' || settlementFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStartDate('');
                setEndDate('');
                setStatusFilter('all');
                setSettlementFilter('all');
              }}
              className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      )}

      {/* ORDER MANAGEMENT TAB */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="p-3.5 font-bold">Order &amp; Channel</th>
                  <th className="p-3.5 font-bold">Customer &amp; City</th>
                  <th className="p-3.5 font-bold">Stove / Items</th>
                  <th className="p-3.5 font-bold text-right">Amount / Profit</th>
                  <th className="p-3.5 font-bold text-center">Status</th>
                  <th className="p-3.5 font-bold text-right">Workflow &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan="6" className="p-10 text-center"><Loader2 className="w-6 h-6 animate-spin inline text-slate-500" /></td></tr>
                ) : orders.length === 0 ? (
                  <tr><td colSpan="6" className="p-10 text-center text-xs text-slate-500">No orders yet. Click <strong>New Order</strong> to add your first channel order!</td></tr>
                ) : orders.map((ord) => (
                  <tr key={ord._id} className="hover:bg-slate-50/70">
                    <td className="p-3.5">
                      <p className="font-bold text-slate-900 text-xs">{ord.invoiceNumber || ord.orderNumber}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${PLATFORM_STYLES[ord.platform] || PLATFORM_STYLES.Other}`}>
                          {ord.platform}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {ord.orderDate ? new Date(ord.orderDate).toLocaleDateString('en-IN') : ''}
                        </span>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <p className="font-semibold text-slate-800 text-xs">{ord.customerName}</p>
                      <p className="text-[11px] text-slate-500">{[ord.city, ord.pincode, ord.phone].filter(Boolean).join(' • ') || '-'}</p>
                    </td>
                    <td className="p-3.5">
                      {(ord.items || []).map((it, i) => (
                        <p key={i} className="text-xs text-slate-800 font-medium">
                          {it.productName} <span className="font-bold text-slate-900">x{it.qty}</span>
                        </p>
                      ))}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <p className="font-bold text-slate-900 text-xs">{formatINR(ord.grossAmount)}</p>
                      <p className={`text-[11px] font-bold ${ord.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        Profit: {formatINR(ord.netProfit)}
                      </p>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${ORDER_STATUS_STYLES[ord.orderStatus] || ORDER_STATUS_STYLES.New}`}>
                        {ord.orderStatus}
                      </span>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap space-x-1">
                      {ord.orderStatus === 'New' && (
                        <button type="button" onClick={() => handleQuickStatusChange(ord, 'Confirmed')} className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100 cursor-pointer">
                          Confirm
                        </button>
                      )}
                      {['Confirmed', 'Packing'].includes(ord.orderStatus) && (
                        <button type="button" onClick={() => openDispatchModal(ord)} className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 text-[11px] font-bold hover:bg-amber-100 cursor-pointer">
                          Pack / Dispatch
                        </button>
                      )}
                      {ord.orderStatus === 'Dispatched' && (
                        <button type="button" onClick={() => handleQuickStatusChange(ord, 'Delivered')} className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer">
                          Mark Delivered
                        </button>
                      )}
                      <button type="button" onClick={() => openEditOrderModal(ord)} title="Edit" className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer inline-flex">
                        <Edit2 size={14} />
                      </button>
                      <button type="button" onClick={() => handleDeleteOrder(ord)} title="Delete" className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer inline-flex">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STOCK MANAGEMENT TAB (Linked directly to EMS Product Inventory) */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[11px] font-bold text-slate-500 uppercase">Open Stock</p><p className="text-2xl font-black text-slate-900 mt-1">{stockSum.opening || 0}</p></div>
            <div className="bg-white p-4 rounded-xl border border-blue-200 bg-blue-50/30"><p className="text-[11px] font-bold text-blue-700 uppercase">Sales</p><p className="text-2xl font-black text-blue-700 mt-1">{stockSum.sales || 0}</p></div>
            <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/30"><p className="text-[11px] font-bold text-emerald-700 uppercase">Live Stock</p><p className="text-2xl font-black text-emerald-700 mt-1">{stockSum.live || 0}</p></div>
            <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/30"><p className="text-[11px] font-bold text-amber-800 uppercase">Requirements</p><p className="text-2xl font-black text-amber-800 mt-1">{stockSum.requirements || 0}</p></div>
            <div className="bg-white p-4 rounded-xl border border-purple-200 bg-purple-50/30"><p className="text-[11px] font-bold text-purple-800 uppercase">Transit</p><p className="text-2xl font-black text-purple-800 mt-1">{stockSum.transit || 0}</p></div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Stove &amp; Product Stock Status</span>
              <Link to={isAdmin ? '/admin/products' : '/employee/products'} className="text-xs font-bold text-blue-700 hover:underline inline-flex items-center gap-1">
                <span>Open Full Stock Manager</span>
                <ExternalLink size={12} />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="p-3.5 font-bold">Model / Product</th>
                    <th className="p-3.5 font-bold text-center">Open Stock</th>
                    <th className="p-3.5 font-bold text-center">Sales</th>
                    <th className="p-3.5 font-bold text-center">Live Stock</th>
                    <th className="p-3.5 font-bold text-center">Requirements</th>
                    <th className="p-3.5 font-bold text-center">Transit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stoveAndProductOptions.map((prod) => {
                    const live = Number(prod.stock || 0);
                    const req = Number(prod.requirements || 0);
                    const opening = Number(prod.openingStock || 0);
                    const sales = Number(prod.salesCount || 0);
                    const transit = Number(prod.transitCount || 0);
                    return (
                      <tr key={prod._id} className="hover:bg-slate-50/60">
                        <td className="p-3.5">
                          <p className="font-semibold text-slate-800 text-xs">{prod.name}</p>
                          <span className="text-[11px] font-mono text-slate-500">{prod.sku || prod.barcode || prod.modelCode || 'N/A'} • {formatINR(prod.price)}</span>
                        </td>
                        <td className="p-3.5 text-center space-x-1 whitespace-nowrap">
                          <button type="button" onClick={() => { setStockModal({ product: prod, action: 'opening' }); setStockQty(String(opening)); setStockNote(''); }} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold cursor-pointer">{opening}</button>
                          <button type="button" onClick={() => { setStockModal({ product: prod, action: 'in' }); setStockQty(''); setStockNote(''); }} className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer">+ Add</button>
                        </td>
                        <td className="p-3.5 text-center">
                          <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold">{sales}</span>
                        </td>
                        <td className="p-3.5 text-center">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${live === 0 ? 'bg-rose-100 text-rose-700' : live < 10 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                            {live}
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          <button type="button" onClick={() => { setStockModal({ product: prod, action: 'requirement' }); setStockQty(String(req)); setStockNote(''); }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer">
                            <ClipboardList size={12} />{req}
                          </button>
                        </td>
                        <td className="p-3.5 text-center">
                          <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 text-xs font-bold">{transit}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PACKING & DISPATCH TAB */}
      {activeTab === 'dispatch' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="p-3.5 font-bold">Order &amp; Platform</th>
                  <th className="p-3.5 font-bold">Ship To</th>
                  <th className="p-3.5 font-bold">Stove / Boxes</th>
                  <th className="p-3.5 font-bold">Courier &amp; AWB</th>
                  <th className="p-3.5 font-bold text-center">Status</th>
                  <th className="p-3.5 font-bold text-right">Dispatch Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.length === 0 ? (
                  <tr><td colSpan="6" className="p-10 text-center text-xs text-slate-500">No orders in this dispatch queue.</td></tr>
                ) : orders.map((ord) => (
                  <tr key={ord._id} className="hover:bg-slate-50/70">
                    <td className="p-3.5">
                      <p className="font-bold text-slate-900 text-xs">{ord.invoiceNumber || ord.orderNumber}</p>
                      <span className={`mt-1 inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${PLATFORM_STYLES[ord.platform] || PLATFORM_STYLES.Other}`}>{ord.platform}</span>
                    </td>
                    <td className="p-3.5 text-xs">
                      <p className="font-semibold text-slate-800">{ord.customerName}</p>
                      <p className="text-slate-500">{[ord.address, ord.city, ord.pincode].filter(Boolean).join(', ') || ord.phone || '-'}</p>
                    </td>
                    <td className="p-3.5 text-xs">
                      {(ord.items || []).map((i, idx) => <p key={idx} className="font-medium text-slate-800">{i.productName} x{i.qty}</p>)}
                      <span className="text-[11px] text-slate-400">Boxes: {ord.packingDetails?.boxCount || 1}{ord.packingDetails?.weightKg ? ` • ${ord.packingDetails.weightKg}kg` : ''}</span>
                    </td>
                    <td className="p-3.5 text-xs">
                      <p className="font-semibold text-slate-800">{ord.packingDetails?.courierPartner || 'Not assigned'}</p>
                      <p className="font-mono text-[11px] text-slate-500">{ord.packingDetails?.awbNumber || 'No AWB yet'}</p>
                    </td>
                    <td className="p-3.5 text-center">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${ORDER_STATUS_STYLES[ord.orderStatus]}`}>{ord.orderStatus}</span>
                      {ord.stockDeducted && <span className="block text-[10px] text-emerald-600 font-bold mt-1">Stock Deducted</span>}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openDispatchModal(ord)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                      >
                        {['Dispatched', 'Delivered'].includes(ord.orderStatus) ? 'Update AWB' : 'Upload Label & Dispatch'}
                      </button>
                      {ord.orderStatus === 'Dispatched' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.post(`/commerce/orders/${ord._id}/deliver`);
                              toast.success('Order marked Delivered! Stock moved to Sales.');
                              loadHubData();
                            } catch (err) {
                              toast.error(err.response?.data?.message || 'Failed to mark delivered');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Mark Delivered
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ACCOUNTS & PAYMENTS TAB */}
      {activeTab === 'accounts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[11px] font-bold text-slate-500 uppercase">Gross Order Value</p><p className="text-2xl font-black text-slate-900 mt-1">{formatINR(fin.grossRevenue)}</p></div>
            <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/30"><p className="text-[11px] font-bold text-emerald-700 uppercase">Settled / Received</p><p className="text-2xl font-black text-emerald-700 mt-1">{formatINR(fin.amountReceived)}</p></div>
            <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/30"><p className="text-[11px] font-bold text-amber-800 uppercase">Pending Payout</p><p className="text-2xl font-black text-amber-800 mt-1">{formatINR(fin.pendingSettlement)}</p></div>
            <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[11px] font-bold text-slate-500 uppercase">Platform &amp; Shipping Fees</p><p className="text-2xl font-black text-rose-600 mt-1">{formatINR((fin.platformFee || 0) + (fin.shippingCost || 0))}</p></div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="p-3.5 font-bold">Order &amp; Platform</th>
                    <th className="p-3.5 font-bold">Customer &amp; Mode</th>
                    <th className="p-3.5 font-bold text-right">Gross</th>
                    <th className="p-3.5 font-bold text-right">Fees</th>
                    <th className="p-3.5 font-bold text-right">Received</th>
                    <th className="p-3.5 font-bold text-right">Pending</th>
                    <th className="p-3.5 font-bold text-center">Status</th>
                    <th className="p-3.5 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.length === 0 ? (
                    <tr><td colSpan="8" className="p-10 text-center text-xs text-slate-500">No payment records matching filters.</td></tr>
                  ) : orders.map((ord) => (
                    <tr key={ord._id} className="hover:bg-slate-50/70">
                      <td className="p-3.5">
                        <p className="font-bold text-slate-900 text-xs">{ord.invoiceNumber || ord.orderNumber}</p>
                        <span className={`mt-1 inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${PLATFORM_STYLES[ord.platform] || PLATFORM_STYLES.Other}`}>{ord.platform}</span>
                      </td>
                      <td className="p-3.5 text-xs">
                        <p className="font-semibold text-slate-800">{ord.customerName}</p>
                        <p className="text-slate-500">{ord.paymentDetails?.paymentMode || 'Marketplace Payout'}{ord.paymentDetails?.settlementRef ? ` • UTR: ${ord.paymentDetails.settlementRef}` : ''}</p>
                      </td>
                      <td className="p-3.5 text-right font-semibold text-xs">{formatINR(ord.grossAmount)}</td>
                      <td className="p-3.5 text-right text-xs text-rose-600">{formatINR(ord.platformFee)}</td>
                      <td className="p-3.5 text-right font-bold text-xs text-emerald-700">{formatINR(ord.paymentDetails?.amountReceived)}</td>
                      <td className="p-3.5 text-right font-bold text-xs text-amber-700">{formatINR(ord.paymentDetails?.pendingAmount)}</td>
                      <td className="p-3.5 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${SETTLEMENT_STYLES[ord.paymentDetails?.settlementStatus || 'Pending']}`}>
                          {ord.paymentDetails?.settlementStatus || 'Pending'}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button type="button" onClick={() => openPaymentModal(ord)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                          Update Payout
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PROFIT & SALES REPORTS TAB */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[10px] font-bold text-slate-500 uppercase">Gross Sales</p><p className="text-xl font-black text-slate-900 mt-1">{formatINR(fin.grossRevenue)}</p></div>
            <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[10px] font-bold text-slate-500 uppercase">Product Cost</p><p className="text-xl font-black text-slate-700 mt-1">{formatINR(fin.costAmount)}</p></div>
            <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[10px] font-bold text-slate-500 uppercase">Platform Fees</p><p className="text-xl font-black text-rose-600 mt-1">{formatINR(fin.platformFee)}</p></div>
            <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[10px] font-bold text-slate-500 uppercase">Shipping &amp; Other</p><p className="text-xl font-black text-rose-600 mt-1">{formatINR((fin.shippingCost || 0) + (fin.otherCost || 0))}</p></div>
            <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/40"><p className="text-[10px] font-bold text-emerald-700 uppercase">Net Profit</p><p className={`text-xl font-black mt-1 ${fin.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{formatINR(fin.netProfit)}</p></div>
            <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[10px] font-bold text-slate-500 uppercase">Profit Margin</p><p className="text-xl font-black text-slate-900 mt-1">{profitMargin}%</p></div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Platform Profit Breakdown */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="px-4 py-3 border-b border-slate-100 font-bold text-sm text-slate-900">Channel-wise Sales &amp; Net Profit</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-3 font-bold">Channel</th>
                      <th className="p-3 font-bold text-center">Units</th>
                      <th className="p-3 font-bold text-right">Sales</th>
                      <th className="p-3 font-bold text-right">Fees + Ship</th>
                      <th className="p-3 font-bold text-right">Net Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {platformStats.map((pl) => (
                      <tr key={pl.platform}>
                        <td className="p-3 font-bold text-slate-800">{pl.platform}</td>
                        <td className="p-3 text-center font-semibold">{pl.unitsSold}</td>
                        <td className="p-3 text-right font-bold">{formatINR(pl.grossRevenue)}</td>
                        <td className="p-3 text-right text-rose-600">{formatINR(pl.platformFee + pl.shippingCost)}</td>
                        <td className={`p-3 text-right font-extrabold ${pl.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{formatINR(pl.netProfit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Model-wise Breakdown */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="px-4 py-3 border-b border-slate-100 font-bold text-sm text-slate-900">Stove / Model-wise Sales Report</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-3 font-bold">Product / Model</th>
                      <th className="p-3 font-bold text-center">Units</th>
                      <th className="p-3 font-bold text-right">Revenue</th>
                      <th className="p-3 font-bold text-right">Gross Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(summary?.productBreakdown || []).length === 0 ? (
                      <tr><td colSpan="4" className="p-6 text-center text-slate-400">No model sales recorded yet.</td></tr>
                    ) : summary.productBreakdown.map((item, idx) => (
                      <tr key={idx}>
                        <td className="p-3 font-semibold text-slate-800">{item.productName} <span className="text-slate-400 font-mono">({item.sku})</span></td>
                        <td className="p-3 text-center font-bold">{item.unitsSold}</td>
                        <td className="p-3 text-right font-bold">{formatINR(item.revenue)}</td>
                        <td className="p-3 text-right font-bold text-emerald-600">{formatINR(item.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NEW / EDIT ORDER MODAL */}
      <Modal isOpen={orderModalOpen} onClose={() => setOrderModalOpen(false)} title={editingOrder ? `Edit Order ${editingOrder.orderNumber}` : 'Create Channel Order'}>
        <form onSubmit={handleSaveOrder} className="space-y-3.5 max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Sales Platform</label>
              <select value={orderForm.platform} onChange={(e) => setOrderForm({ ...orderForm, platform: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg bg-white">
                {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Platform Order ID (Optional)</label>
              <input type="text" value={orderForm.platformOrderId} onChange={(e) => setOrderForm({ ...orderForm, platformOrderId: e.target.value })} placeholder="AMZ / OD..." className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name *</label>
              <input type="text" required value={orderForm.customerName} onChange={(e) => setOrderForm({ ...orderForm, customerName: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
              <input type="text" value={orderForm.phone} onChange={(e) => setOrderForm({ ...orderForm, phone: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
              <input type="text" value={orderForm.city} onChange={(e) => setOrderForm({ ...orderForm, city: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Pincode</label>
              <input type="text" value={orderForm.pincode} onChange={(e) => setOrderForm({ ...orderForm, pincode: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Order Date</label>
              <input type="date" value={orderForm.orderDate} onChange={(e) => setOrderForm({ ...orderForm, orderDate: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Select Stove / Product (Auto-fills price &amp; links stock)</label>
            <select value={orderForm.productId} onChange={(e) => handleSelectProductInOrder(e.target.value)} className="w-full p-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="">-- Choose from EMS Product Inventory --</option>
              {stoveAndProductOptions.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.sku || p.barcode || p.modelCode || 'N/A'}) — ₹{p.price} [Stock: {p.stock}]
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Item Name *</label>
              <input type="text" required value={orderForm.productName} onChange={(e) => setOrderForm({ ...orderForm, productName: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Qty</label>
              <input type="number" min="1" value={orderForm.qty} onChange={(e) => setOrderForm({ ...orderForm, qty: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg font-bold" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Order Status</label>
              <select value={orderForm.orderStatus} onChange={(e) => setOrderForm({ ...orderForm, orderStatus: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg bg-white">
                {['New', 'Confirmed', 'Packing', 'Dispatched', 'Delivered', 'Returned', 'Cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Selling Price (₹)</label>
              <input type="number" min="0" value={orderForm.unitPrice} onChange={(e) => setOrderForm({ ...orderForm, unitPrice: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg font-bold" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Cost / Unit (₹)</label>
              <input type="number" min="0" value={orderForm.costPrice} onChange={(e) => setOrderForm({ ...orderForm, costPrice: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Platform Fee (₹)</label>
              <input type="number" min="0" value={orderForm.platformFee} onChange={(e) => setOrderForm({ ...orderForm, platformFee: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Shipping Cost (₹)</label>
              <input type="number" min="0" value={orderForm.shippingCost} onChange={(e) => setOrderForm({ ...orderForm, shippingCost: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs font-bold">
            <span>Gross: {formatINR(liveOrderPreview.gross)} • COGS: {formatINR(liveOrderPreview.cost)}</span>
            <span className={liveOrderPreview.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
              Est. Net Profit: {formatINR(liveOrderPreview.netProfit)}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOrderModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer">Cancel</button>
            <button type="submit" disabled={savingOrder} className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
              {savingOrder ? 'Saving...' : editingOrder ? 'Save Changes' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* PACKING & DISPATCH MODAL */}
      <Modal isOpen={Boolean(dispatchModalOrder)} onClose={() => setDispatchModalOrder(null)} title={`Packing & Dispatch — ${dispatchModalOrder?.orderNumber || ''}`}>
        {dispatchModalOrder && (
          <form onSubmit={(e) => handleSaveDispatch(e, 'Dispatched')} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Courier Partner</label>
                <input type="text" value={dispatchForm.courierPartner} onChange={(e) => setDispatchForm({ ...dispatchForm, courierPartner: e.target.value })} placeholder="Delhivery / EKart / BlueDart..." className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">AWB / Tracking Number</label>
                <input type="text" value={dispatchForm.awbNumber} onChange={(e) => setDispatchForm({ ...dispatchForm, awbNumber: e.target.value })} placeholder="Tracking ID" className="w-full p-2 text-sm border border-slate-200 rounded-lg font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Boxes</label>
                <input type="number" min="1" value={dispatchForm.boxCount} onChange={(e) => setDispatchForm({ ...dispatchForm, boxCount: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Weight (kg)</label>
                <input type="number" step="0.1" value={dispatchForm.weightKg} onChange={(e) => setDispatchForm({ ...dispatchForm, weightKg: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Upload Courier Shipping Label (Image or PDF)</label>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => setDispatchLabelFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-900 file:text-white file:font-bold"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" disabled={savingDispatch} onClick={(e) => handleSaveDispatch(e, 'Packing')} className="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold cursor-pointer">
                Save as Packing
              </button>
              <button type="submit" disabled={savingDispatch} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                <CheckCircle2 size={14} />
                <span>{savingDispatch ? 'Dispatching...' : 'Save Label & Move to Transit'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ACCOUNTS / SETTLEMENT MODAL */}
      <Modal isOpen={Boolean(paymentModalOrder)} onClose={() => setPaymentModalOrder(null)} title={`Record Settlement — ${paymentModalOrder?.orderNumber || ''}`}>
        {paymentModalOrder && (
          <form onSubmit={handleSavePayment} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Payment Mode</label>
                <select value={paymentForm.paymentMode} onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg bg-white">
                  {['Marketplace Payout', 'Prepaid', 'COD', 'UPI', 'Bank'].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Settlement Status</label>
                <select value={paymentForm.settlementStatus} onChange={(e) => setPaymentForm({ ...paymentForm, settlementStatus: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg bg-white">
                  {['Pending', 'Partial', 'Settled', 'Refunded'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Amount Received (₹)</label>
                <input type="number" min="0" value={paymentForm.amountReceived} onChange={(e) => setPaymentForm({ ...paymentForm, amountReceived: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg font-bold" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UTR / Settlement Ref</label>
                <input type="text" value={paymentForm.settlementRef} onChange={(e) => setPaymentForm({ ...paymentForm, settlementRef: e.target.value })} className="w-full p-2 text-sm border border-slate-200 rounded-lg font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPaymentModalOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingPayment} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                {savingPayment ? 'Saving...' : 'Save Settlement'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* QUICK STOCK MODAL */}
      <Modal isOpen={Boolean(stockModal)} onClose={() => setStockModal(null)} title={stockModal?.action === 'in' ? 'Stock In (Come)' : stockModal?.action === 'out' ? 'Stock Out (Go)' : stockModal?.action === 'opening' ? 'Set Opening Stock' : 'Set Requirements'}>
        {stockModal && (
          <form onSubmit={handleSaveStockMovement} className="space-y-3.5">
            <p className="text-xs font-bold text-slate-800">{stockModal.product.name}</p>
            <input type="number" min="0" required autoFocus value={stockQty} onChange={(e) => setStockQty(e.target.value)} placeholder="Quantity" className="w-full p-2.5 border border-slate-200 rounded-lg font-bold" />
            <input type="text" value={stockNote} onChange={(e) => setStockNote(e.target.value)} placeholder="Note (optional)" className="w-full p-2.5 border border-slate-200 rounded-lg text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setStockModal(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingStock} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">{savingStock ? 'Saving...' : 'Save Stock'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default CommerceHubPage;
