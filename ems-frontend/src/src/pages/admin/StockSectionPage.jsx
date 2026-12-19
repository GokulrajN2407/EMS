import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import ProofMediaUploadModal from '../../components/ProofMediaUploadModal';
import ProofMediaViewerModal from '../../components/ProofMediaViewerModal';
import { useAuth } from '../../context/AuthContext';
import {
  ArrowLeft,
  RefreshCw,
  Package,
  CheckCircle2,
  Truck,
  ClipboardList,
  ShoppingCart,
  Image as ImageIcon,
  Plus,
  Search,
  ExternalLink,
  Loader2,
  Trash2,
  FileText
} from 'lucide-react';

const getBackendBaseUrl = () => {
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5004';
  }
  return import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'https://api.thesmgroups.com';
};

const SECTIONS = [
  { id: 'open', label: 'Open Stock', path: 'open', endpoint: '/commerce/stock/open-stock', icon: Package },
  { id: 'sales', label: 'Sales Details', path: 'sales', endpoint: '/commerce/stock/sales', icon: ShoppingCart },
  { id: 'current', label: 'Current Stock & Proof', path: 'current', endpoint: '/commerce/stock/current-stock', icon: ImageIcon },
  { id: 'requirements', label: 'Requirements & Invoices', path: 'requirements', endpoint: '/commerce/stock/requirements', icon: ClipboardList },
  { id: 'transit', label: 'Transit', path: 'transit', endpoint: '/commerce/stock/transit', icon: Truck }
];

const StockSectionPage = ({ section = 'open' }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const basePrefix = isAdmin ? '/admin' : '/employee';
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const productId = searchParams.get('productId') || '';

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');

  // Add Stock Modal (for Open Stock page)
  const [addStockProd, setAddStockProd] = useState(null);
  const [addStockMode, setAddStockMode] = useState('in'); // 'in' | 'opening'
  const [addStockQty, setAddStockQty] = useState('');
  const [addStockNote, setAddStockNote] = useState('');
  const [savingStock, setSavingStock] = useState(false);

  // Proof Photo Modal (for Requirements page)
  const [proofOrder, setProofOrder] = useState(null);
  const [proofFile, setProofFile] = useState(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  // Shipping Label Modal (for ProofUploaded -> Transit)
  const [labelOrder, setLabelOrder] = useState(null);
  const [labelCourier, setLabelCourier] = useState('');
  const [labelAwb, setLabelAwb] = useState('');
  const [labelFile, setLabelFile] = useState(null);
  const [uploadingLabel, setUploadingLabel] = useState(false);

  // Invoice Details Modal (for Requirements & Invoices page)
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const [viewProofOrder, setViewProofOrder] = useState(null);

  const meta = SECTIONS.find((s) => s.id === section) || SECTIONS[0];
  const backendBase = getBackendBaseUrl();

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(meta.endpoint, {
        params: productId ? { productId } : undefined
      });
      setData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to load ${meta.label}`);
    } finally {
      setLoading(false);
    }
  }, [meta.endpoint, meta.label, productId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveStock = async (e) => {
    e.preventDefault();
    if (!addStockProd) return;
    const qty = Number(addStockQty);
    if (Number.isNaN(qty) || qty < 0) return toast.error('Enter valid quantity');
    try {
      setSavingStock(true);
      await api.post(`/products/${addStockProd._id}/stock-movement`, {
        action: addStockMode,
        quantity: qty,
        note: addStockNote
      });
      toast.success('Stock updated!');
      setAddStockProd(null);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update stock');
    } finally {
      setSavingStock(false);
    }
  };

  const handleUploadProof = async (e) => {
    e.preventDefault();
    if (!proofOrder || !proofFile) return toast.error('Select proof stock photo');
    try {
      setUploadingProof(true);
      const fd = new FormData();
      fd.append('proofPhoto', proofFile);
      const res = await api.post(`/commerce/orders/${proofOrder._id}/proof-photo`, fd);
      const updatedOrd = res.data?.order;
      if (updatedOrd?._id) {
        setData((prev) => prev ? {
          ...prev,
          orders: (prev.orders || []).map((o) => (o._id === updatedOrd._id ? updatedOrd : o))
        } : prev);
      }
      toast.success('Proof photo uploaded! Ready for courier label.');
      setProofOrder(null);
      setProofFile(null);
      await fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload proof photo');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleUploadLabel = async (e) => {
    e.preventDefault();
    if (!labelOrder) return;
    const hasProof = Boolean(labelOrder.proofStockPhoto || (Array.isArray(labelOrder.proofMedia) && labelOrder.proofMedia.length > 0));
    if (!hasProof) return toast.error('Upload proof document(s) first before moving to Transit.');
    if (!labelCourier.trim()) return toast.error('Enter the Courier Partner name.');
    if (!labelFile) return toast.error('Select shipping label file.');
    try {
      setUploadingLabel(true);
      const fd = new FormData();
      fd.append('shippingLabel', labelFile);
      fd.append('courierPartner', labelCourier.trim());
      fd.append('awbNumber', labelAwb || '');
      const res = await api.post(`/commerce/orders/${labelOrder._id}/shipping-label`, fd);
      const updatedOrd = res.data?.order;
      if (updatedOrd?._id) {
        setData((prev) => prev ? {
          ...prev,
          orders: (prev.orders || []).filter((o) => o._id !== updatedOrd._id)
        } : prev);
      }
      toast.success('Shipping label uploaded! Order moved to Transit.');
      setLabelOrder(null);
      setLabelFile(null);
      await fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload label');
    } finally {
      setUploadingLabel(false);
    }
  };

  const handleMarkDelivered = async (ord) => {
    try {
      await api.post(`/commerce/orders/${ord._id}/deliver`);
      toast.success('Order marked Delivered! Moved from Transit to Sales.');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark delivered');
    }
  };

  const q = search.trim().toLowerCase();
  const filterProd = (p) =>
    !q ||
    (p.name || '').toLowerCase().includes(q) ||
    (p.sku || p.barcode || p.modelCode || '').toLowerCase().includes(q);
  const filterOrd = (o) =>
    !q ||
    (o.orderNumber || '').toLowerCase().includes(q) ||
    (o.customerName || '').toLowerCase().includes(q) ||
    (o.phone || '').toLowerCase().includes(q) ||
    (o.invoiceNumber || '').toLowerCase().includes(q) ||
    (o.items || []).some((i) => (i.productName || '').toLowerCase().includes(q));

  return (
    <div className="space-y-5">
      {/* Header + 5-Page Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={`${basePrefix}/products`}
              className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
              title="Back to Products Catalog"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900">{meta.label}</h1>
              <p className="text-xs text-slate-500">
                {data?.product ? `Filtered by: ${data.product.name}` : 'All Stove Models & Orders'}
                {productId && (
                  <button
                    type="button"
                    onClick={() => navigate(`${basePrefix}/stock/${meta.path}`)}
                    className="ml-2 text-blue-700 font-bold hover:underline cursor-pointer"
                  >
                    (Show All)
                  </button>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchData}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        {/* 5-Page Switcher */}
        <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-100">
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = sec.id === section;
            const target = `${basePrefix}/stock/${sec.path}${productId ? `?productId=${productId}` : ''}`;
            return (
              <Link
                key={sec.id}
                to={target}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <Icon size={14} />
                <span>{sec.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Search Box */}
      <div className="bg-white p-3 rounded-xl border border-slate-200">
        <div className="relative">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search stove model, order #, customer, phone, or invoice..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-slate-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Loader2 className="w-7 h-7 animate-spin inline text-slate-500" />
        </div>
      ) : (
        <>
          {/* PAGE 1: OPEN STOCK (OVERALL STOCK) */}
          {section === 'open' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[11px] font-bold text-slate-500 uppercase">Open Stock</p><p className="text-2xl font-black text-slate-900 mt-1">{data?.totals?.openStock || 0}</p></div>
                <div className="bg-white p-4 rounded-xl border border-blue-200"><p className="text-[11px] font-bold text-blue-700 uppercase">Sales</p><p className="text-2xl font-black text-blue-700 mt-1">{data?.totals?.sales || 0}</p></div>
                <div className="bg-white p-4 rounded-xl border border-emerald-200"><p className="text-[11px] font-bold text-emerald-700 uppercase">Live Stock</p><p className="text-2xl font-black text-emerald-700 mt-1">{data?.totals?.liveStock || 0}</p></div>
                <div className="bg-white p-4 rounded-xl border border-amber-200"><p className="text-[11px] font-bold text-amber-800 uppercase">Requirements</p><p className="text-2xl font-black text-amber-800 mt-1">{data?.totals?.requirements || 0}</p></div>
                <div className="bg-white p-4 rounded-xl border border-purple-200"><p className="text-[11px] font-bold text-purple-800 uppercase">Transit</p><p className="text-2xl font-black text-purple-800 mt-1">{data?.totals?.transit || 0}</p></div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-3.5 font-bold">Stove Model</th>
                      <th className="p-3.5 font-bold text-center">Open Stock</th>
                      <th className="p-3.5 font-bold text-center">Sales</th>
                      <th className="p-3.5 font-bold text-center">Live Stock</th>
                      <th className="p-3.5 font-bold text-center">Transit</th>
                      <th className="p-3.5 font-bold text-right">Stock Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.products || []).filter(filterProd).map((p) => (
                      <tr key={p._id} className="hover:bg-slate-50/70">
                        <td className="p-3.5">
                          <p className="font-bold text-slate-900">{p.name}</p>
                          <span className="font-mono text-slate-500">{p.sku || p.barcode || p.modelCode || 'N/A'}</span>
                        </td>
                        <td className="p-3.5 text-center font-black text-slate-900">{p.openingStock || 0}</td>
                        <td className="p-3.5 text-center font-bold text-blue-700">{p.salesCount || 0}</td>
                        <td className="p-3.5 text-center font-bold text-emerald-700">{Math.max(0, Number(p.openingStock || 0) - Number(p.salesCount || 0) - Number(p.transitCount || 0))}</td>
                        <td className="p-3.5 text-center font-bold text-purple-800">{p.transitCount || 0}</td>
                        <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => { setAddStockProd(p); setAddStockMode('opening'); setAddStockQty(String(p.openingStock || 0)); setAddStockNote(''); }}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer"
                          >
                            Set Open
                          </button>
                          <button
                            type="button"
                            onClick={() => { setAddStockProd(p); setAddStockMode('in'); setAddStockQty(''); setAddStockNote(''); }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Plus size={12} />Add Stock
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAGE 2: SALES DETAILS */}
          {section === 'sales' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white p-4 rounded-xl border border-blue-200"><p className="text-[11px] font-bold text-blue-700 uppercase">Delivered Orders</p><p className="text-2xl font-black text-blue-700 mt-1">{data?.summary?.totalOrders || 0}</p></div>
                <div className="bg-white p-4 rounded-xl border border-slate-200"><p className="text-[11px] font-bold text-slate-500 uppercase">Units Sold</p><p className="text-2xl font-black text-slate-900 mt-1">{data?.summary?.totalUnits || 0}</p></div>
                <div className="bg-white p-4 rounded-xl border border-emerald-200"><p className="text-[11px] font-bold text-emerald-700 uppercase">Sales Revenue</p><p className="text-2xl font-black text-emerald-700 mt-1">₹{Math.round(data?.summary?.totalRevenue || 0).toLocaleString('en-IN')}</p></div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-3.5 font-bold">Order / Invoice</th>
                      <th className="p-3.5 font-bold">Customer &amp; Supply</th>
                      <th className="p-3.5 font-bold">Stove &amp; Qty</th>
                      <th className="p-3.5 font-bold">Delivered Date</th>
                      <th className="p-3.5 font-bold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.orders || []).filter(filterOrd).length === 0 ? (
                      <tr><td colSpan="5" className="p-10 text-center text-slate-500">No delivered sales recorded yet.</td></tr>
                    ) : (data?.orders || []).filter(filterOrd).map((ord) => (
                      <tr key={ord._id} className="hover:bg-slate-50/70">
                        <td className="p-3.5">
                          <p className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber}</p>
                          {ord.invoiceNumber && <span className="text-blue-700 font-bold">Inv: {ord.invoiceNumber}</span>}
                        </td>
                        <td className="p-3.5">
                          <p className="font-bold text-slate-800">{ord.customerName} • {ord.phone || '-'}</p>
                          <p className="text-slate-500">{[ord.city, ord.placeOfSupply].filter(Boolean).join(', ')}</p>
                        </td>
                        <td className="p-3.5 font-semibold text-slate-800">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</td>
                        <td className="p-3.5 text-slate-500">{ord.updatedAt ? new Date(ord.updatedAt).toLocaleDateString('en-IN') : ''}</td>
                        <td className="p-3.5 text-right font-black text-emerald-700">₹{Number(ord.grossAmount || 0).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAGE 3: CURRENT STOCK WITH PROOF IMAGES */}
          {section === 'current' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between">
                <span className="text-sm font-extrabold text-emerald-900">Current Live Stock: {data?.totalLiveStock || 0} units</span>
                <span className="text-xs font-bold text-emerald-700">{(data?.proofOrders || []).length} Proof Stock Photos</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(data?.proofOrders || []).filter(filterOrd).length === 0 ? (
                  <div className="md:col-span-3 bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
                    No proof stock photos uploaded yet. Upload proof photos from the Requirements page!
                  </div>
                ) : (data?.proofOrders || []).filter(filterOrd).map((ord) => {
                  const mediaList = (ord.proofMedia && ord.proofMedia.length > 0) ? ord.proofMedia : (ord.proofStockPhoto ? [ord.proofStockPhoto] : []);
                  const firstSrc = mediaList[0]?.startsWith('http') ? mediaList[0] : `${backendBase}${mediaList[0]}`;
                  const isFirstVideo = /\.(mp4|mov|webm|ogg)$/i.test(firstSrc || '');
                  return (
                    <div key={ord._id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                      <a href={firstSrc} target="_blank" rel="noreferrer" className="block bg-slate-100">
                        {isFirstVideo ? (
                          <video src={firstSrc} controls className="w-full h-48 object-cover bg-black" />
                        ) : (
                          <img src={firstSrc} alt={ord.orderNumber} className="w-full h-48 object-cover" />
                        )}
                      </a>
                      {mediaList.length > 1 && (
                        <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                          {mediaList.map((m, idx) => {
                            const mSrc = m.startsWith('http') ? m : `${backendBase}${m}`;
                            const isVid = /\.(mp4|mov|webm|ogg)$/i.test(mSrc);
                            return (
                              <a key={idx} href={mSrc} target="_blank" rel="noreferrer" className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100">
                                {isVid ? `Video ${idx + 1}` : `Photo ${idx + 1}`}
                              </a>
                            );
                          })}
                        </div>
                      )}
                      <div className="p-4 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber}</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">{ord.fulfillmentStage}</span>
                        </div>
                        <p className="font-semibold text-slate-800">{ord.customerName}</p>
                        <p className="text-slate-600">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</p>
                        <p className="text-[11px] text-slate-400">Uploaded by {ord.proofUploadedBy || 'Inventory'}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PAGE 4: REQUIREMENTS WITH INVOICE & DETAILS */}
          {section === 'requirements' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="p-3.5 font-bold">Order &amp; Invoice #</th>
                    <th className="p-3.5 font-bold">Customer, Address &amp; Supply</th>
                    <th className="p-3.5 font-bold">Stove &amp; Req Date</th>
                    <th className="p-3.5 font-bold">Follow-up Staff</th>
                    <th className="p-3.5 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.orders || []).filter(filterOrd).length === 0 ? (
                    <tr><td colSpan="5" className="p-10 text-center text-slate-500">No pending requirements right now.</td></tr>
                  ) : (data?.orders || []).filter(filterOrd).map((ord) => (
                    <tr key={ord._id} className="hover:bg-slate-50/70">
                      <td className="p-3.5">
                        <p className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber}</p>
                        {ord.invoiceNumber && <span className="text-blue-700 font-bold">Invoice: {ord.invoiceNumber}</span>}
                        <span className="block text-[10px] font-bold text-slate-500 mt-0.5">{ord.platform}</span>
                      </td>
                      <td className="p-3.5">
                        <p className="font-bold text-slate-800">{ord.customerName} • {ord.phone || '-'}</p>
                        <p className="text-slate-600">{[ord.address, ord.city, ord.placeOfSupply, ord.pincode].filter(Boolean).join(', ') || '-'}</p>
                      </td>
                      <td className="p-3.5">
                        <p className="font-semibold text-slate-800">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</p>
                        {ord.requirementDate && (
                          <span className="text-rose-700 font-bold">Req Date: {new Date(ord.requirementDate).toLocaleDateString('en-IN')}</span>
                        )}
                      </td>
                      <td className="p-3.5 font-semibold text-slate-700">{ord.assignedStaffName || '-'}</td>
                      <td className="p-3.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(ord)}
                          className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <FileText size={13} />
                          <span>Invoice</span>
                        </button>
                        {ord.fulfillmentStage !== 'ProofUploaded' ? (
                          <button
                            type="button"
                            onClick={() => { setProofOrder(ord); setProofFile(null); }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                          >
                            Upload Proof Photo
                          </button>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 border border-blue-300 font-bold text-[11px]">
                              Proof Uploaded ✓
                            </span>
                            {(ord.proofStockPhoto || (ord.proofMedia && ord.proofMedia.length > 0)) && (
                              <button
                                type="button"
                                onClick={() => setViewProofOrder(ord)}
                                className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                View Proof ({(ord.proofMedia && ord.proofMedia.length > 0 ? ord.proofMedia : [ord.proofStockPhoto]).filter(Boolean).length})
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => { setLabelOrder(ord); setLabelCourier(''); setLabelAwb(''); setLabelFile(null); }}
                              className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer"
                            >
                              Add Courier Label
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* PAGE 5: TRANSIT */}
          {section === 'transit' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="p-3.5 font-bold">Order &amp; Customer</th>
                    <th className="p-3.5 font-bold">Stove &amp; Qty</th>
                    <th className="p-3.5 font-bold">Courier &amp; AWB</th>
                    <th className="p-3.5 font-bold">Shipping Label</th>
                    <th className="p-3.5 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.orders || []).filter(filterOrd).length === 0 ? (
                    <tr><td colSpan="5" className="p-10 text-center text-slate-500">No orders currently in transit.</td></tr>
                  ) : (data?.orders || []).filter(filterOrd).map((ord) => (
                    <tr key={ord._id} className="hover:bg-slate-50/70">
                      <td className="p-3.5">
                        <p className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber}</p>
                        <p className="font-semibold text-slate-800">{ord.customerName} • {ord.phone || '-'}</p>
                      </td>
                      <td className="p-3.5 font-semibold text-slate-800">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</td>
                      <td className="p-3.5">
                        <p className="font-bold text-slate-800">{ord.packingDetails?.courierPartner || 'Courier'}</p>
                        <p className="font-mono text-slate-500">{ord.packingDetails?.awbNumber || '-'}</p>
                      </td>
                      <td className="p-3.5">
                        {ord.shippingLabelUrl ? (
                          <a
                            href={ord.shippingLabelUrl.startsWith('http') ? ord.shippingLabelUrl : `${backendBase}${ord.shippingLabelUrl}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 font-bold hover:underline"
                          >
                            <span>View Label</span>
                            <ExternalLink size={12} />
                          </a>
                        ) : '-'}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleMarkDelivered(ord)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <CheckCircle2 size={13} />
                          <span>Mark Delivered</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Add / Set Open Stock Modal */}
      <Modal isOpen={Boolean(addStockProd)} onClose={() => setAddStockProd(null)} title={addStockMode === 'in' ? 'Add New Stock (+Open & +Live)' : 'Set Open Stock'}>
        {addStockProd && (
          <form onSubmit={handleSaveStock} className="space-y-3.5">
            <p className="text-xs font-bold text-slate-800">{addStockProd.name}</p>
            <input type="number" min="0" required autoFocus value={addStockQty} onChange={(e) => setAddStockQty(e.target.value)} placeholder="Quantity" className="w-full p-2.5 border border-slate-200 rounded-lg font-bold" />
            <input type="text" value={addStockNote} onChange={(e) => setAddStockNote(e.target.value)} placeholder="Note (optional)" className="w-full p-2.5 border border-slate-200 rounded-lg text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAddStockProd(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingStock} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">{savingStock ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Upload Proof Images & Video Modal (Multiple + Drag & Drop + Preview) */}
      <ProofMediaUploadModal
        order={proofOrder}
        isOpen={Boolean(proofOrder)}
        onClose={() => setProofOrder(null)}
        onSuccess={async (updatedOrd) => {
          if (updatedOrd?._id) {
            setData((prev) =>
              prev
                ? { ...prev, orders: (prev.orders || []).map((o) => (o._id === updatedOrd._id ? updatedOrd : o)) }
                : prev
            );
          }
          await fetchData();
        }}
      />

      {/* Upload Shipping Label Modal */}
      <Modal isOpen={Boolean(labelOrder)} onClose={() => setLabelOrder(null)} title={`Upload Shipping Label — ${labelOrder?.invoiceNumber || labelOrder?.orderNumber || ''}`}>
        {labelOrder && (
          <form onSubmit={handleUploadLabel} className="space-y-3.5">
            <input type="text" required value={labelCourier} onChange={(e) => setLabelCourier(e.target.value)} placeholder="Courier Partner * (e.g. ST Courier, Delhivery)" className="w-full p-2.5 border border-slate-200 rounded-lg text-sm" />
            <input type="text" value={labelAwb} onChange={(e) => setLabelAwb(e.target.value)} placeholder="AWB / Tracking Number" className="w-full p-2.5 border border-slate-200 rounded-lg text-sm font-mono" />
            <input type="file" accept="image/*,.pdf" required onChange={(e) => setLabelFile(e.target.files?.[0] || null)} className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-900 file:text-white file:font-bold" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLabelOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={uploadingLabel || !labelFile || !labelCourier.trim()} className="px-4 py-2 rounded-xl bg-purple-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer">{uploadingLabel ? 'Uploading...' : 'Upload Label & Move to Transit'}</button>
            </div>
          </form>
        )}
      </Modal>
      {/* Invoice & Requirement Details Modal */}
      <Modal isOpen={Boolean(invoiceOrder)} onClose={() => setInvoiceOrder(null)} title={`Invoice Details — ${invoiceOrder?.invoiceNumber || invoiceOrder?.orderNumber || ''}`}>
        {invoiceOrder && (
          <div className="space-y-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-500 uppercase text-[10px]">Invoice Number</span>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-extrabold">{invoiceOrder.invoiceNumber || invoiceOrder.orderNumber}</span>
              </div>
              <p className="font-extrabold text-slate-900 text-sm">{invoiceOrder.customerName} <span className="text-slate-600 font-semibold text-xs">({invoiceOrder.phone || 'No Phone'})</span></p>
              <p className="text-slate-700">{[invoiceOrder.address, invoiceOrder.city, invoiceOrder.placeOfSupply, invoiceOrder.pincode].filter(Boolean).join(', ') || '-'}</p>
              {invoiceOrder.requirementDate && (
                <p className="text-rose-700 font-bold">Required By: {new Date(invoiceOrder.requirementDate).toLocaleDateString('en-IN')}</p>
              )}
              {invoiceOrder.assignedStaffName && (
                <p className="text-slate-600">Follow-up Staff: <strong className="text-slate-900">{invoiceOrder.assignedStaffName}</strong></p>
              )}
            </div>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 uppercase text-[10px]">
                  <tr>
                    <th className="p-2.5">Product / Stove</th>
                    <th className="p-2.5 text-right">Qty</th>
                    <th className="p-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(invoiceOrder.items || []).map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 font-semibold text-slate-800">{item.productName}</td>
                      <td className="p-2.5 text-right font-bold">{item.qty || 1}</td>
                      <td className="p-2.5 text-right font-bold">₹{Number((item.unitPrice || 0) * (item.qty || 1)).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between items-center pt-1">
              <Link to={isAdmin ? '/admin/invoices' : '/employee/invoices'} className="text-xs font-bold text-blue-700 hover:underline inline-flex items-center gap-1">
                <span>Open Billing Invoices Portal</span>
                <ExternalLink size={12} />
              </Link>
              <button type="button" onClick={() => setInvoiceOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Close</button>
            </div>
          </div>
        )}
      </Modal>
      <ProofMediaViewerModal
        order={viewProofOrder}
        isOpen={Boolean(viewProofOrder)}
        onClose={() => setViewProofOrder(null)}
        backendBase={backendBase}
      />
    </div>
  );
};

export default StockSectionPage;
