import React, { useState, useEffect, useMemo, useCallback } from 'react';
import API from '../services/api';
import toast from 'react-hot-toast';
import {
  Package,
  Search,
  RefreshCw,
  X,
  Flame,
  Copy,
  Check,
  TrendingUp,
  AlertTriangle,
  ChevronRight
} from 'lucide-react';

const isStoveProduct = (p) => {
  const text = `${p?.name || ''} ${p?.modelCode || ''} ${p?.categoryName || ''} ${p?.category?.name || ''}`;
  return /stove|turbo|eco|rocket|tawa|burner/i.test(text) || Boolean(p?.modelCode);
};

const getLiveStock = (p) => Math.max(0, Number(p?.stock ?? p?.warehouseStock ?? 0));

const getStockStatus = (qty) => {
  if (qty >= 10) {
    return {
      key: 'high',
      label: 'In Stock',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      numClass: 'text-emerald-700'
    };
  }
  if (qty > 0) {
    return {
      key: 'low',
      label: 'Low Stock',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      numClass: 'text-amber-700'
    };
  }
  return {
    key: 'out',
    label: 'Out of Stock',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    numClass: 'text-rose-600'
  };
};

/**
 * Compact 1-line strip showing top highest-stock items right inside Marketing Leads page
 * so callers immediately know which models to push without leaving the page.
 */
export const HighStockStrip = ({ onOpenModal }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadTopStock = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get('/products?limit=350');
      const list = Array.isArray(res.data?.products) ? res.data.products : [];
      const sorted = list
        .filter((p) => getLiveStock(p) > 0)
        .sort((a, b) => {
          const aStove = isStoveProduct(a) ? 1 : 0;
          const bStove = isStoveProduct(b) ? 1 : 0;
          const diff = getLiveStock(b) - getLiveStock(a);
          return diff !== 0 ? diff : bStove - aStove;
        });
      setItems(sorted.slice(0, 5));
    } catch {
      // Silently ignore on strip so leads page stays smooth
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTopStock();
  }, [loadTopStock]);

  if (!loading && items.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-2xs flex items-center justify-between gap-2 flex-wrap">
      <div className="flex items-center gap-2 flex-wrap min-w-0">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shrink-0">
          <Package className="w-3.5 h-3.5" />
          High Stock Ready
        </span>

        {loading && items.length === 0 ? (
          <span className="text-[11px] text-slate-400">Checking live stock...</span>
        ) : (
          items.map((p) => {
            const qty = getLiveStock(p);
            const label = p.modelCode ? `${p.modelCode}` : p.name;
            return (
              <button
                key={p._id}
                type="button"
                onClick={onOpenModal}
                title={`${p.name} — ${qty} ${p.unit || 'pcs'} available`}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-200 text-xs transition-colors cursor-pointer max-w-[200px]"
              >
                <span className="font-semibold text-slate-700 truncate">{label}</span>
                <span className="font-bold text-emerald-700 shrink-0">{qty}</span>
              </button>
            );
          })
        )}
      </div>

      <button
        type="button"
        onClick={onOpenModal}
        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 px-2 py-0.5 rounded-md hover:bg-emerald-50 transition-colors cursor-pointer shrink-0"
      >
        <span>View All Stock</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

const QuickStockModal = ({ isOpen, onClose }) => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'stoves' | 'high' | 'low' | 'out'
  const [copiedId, setCopiedId] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get('/products?limit=350');
      const list = Array.isArray(res.data?.products) ? res.data.products : [];
      setProducts(list);
      setLastUpdated(new Date());
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load live stock');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchProducts();
    }
  }, [isOpen, fetchProducts]);

  const counts = useMemo(() => {
    let high = 0;
    let low = 0;
    let out = 0;
    let stoves = 0;
    products.forEach((p) => {
      const qty = getLiveStock(p);
      if (qty >= 10) high += 1;
      else if (qty > 0) low += 1;
      else out += 1;
      if (isStoveProduct(p)) stoves += 1;
    });
    return { all: products.length, stoves, high, low, out };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        const qty = getLiveStock(p);
        if (filter === 'stoves' && !isStoveProduct(p)) return false;
        if (filter === 'high' && qty < 10) return false;
        if (filter === 'low' && (qty === 0 || qty >= 10)) return false;
        if (filter === 'out' && qty > 0) return false;
        if (!q) return true;
        const hay = `${p.name || ''} ${p.modelCode || ''} ${p.sku || ''} ${p.barcode || ''} ${p.categoryName || ''} ${p.category?.name || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => getLiveStock(b) - getLiveStock(a));
  }, [products, search, filter]);

  const handleCopy = async (p) => {
    const qty = getLiveStock(p);
    const pricePart = Number(p.price) > 0 ? ` | ₹${Number(p.price).toLocaleString('en-IN')}` : '';
    const modelPart = p.modelCode ? ` (${p.modelCode})` : '';
    const text = `${p.name}${modelPart} — ${qty} ${p.unit || 'pcs'} ready stock${pricePart}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(p._id);
      toast.success('Copied stock info!');
      setTimeout(() => setCopiedId((prev) => (prev === p._id ? null : prev)), 1500);
    } catch {
      toast.error('Copy failed');
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-4xl max-h-[88vh] rounded-2xl border border-slate-200 shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <Package className="w-4.5 h-4.5 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                Live Stock Availability
              </h2>
              <p className="text-xs text-slate-500">
                Sorted highest stock first — pitch ready-stock models on calls
                {lastUpdated && (
                  <span className="ml-1.5 text-slate-400">
                    • Updated {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchProducts}
              disabled={loading}
              className="h-8 px-2.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              title="Refresh stock"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : 'text-slate-500'}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary & Filters */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50/70 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search model, stove name, SKU, or category..."
                className="w-full h-9 pl-9 pr-8 bg-white border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: 'all', label: `All (${counts.all})` },
                { key: 'stoves', label: `Stoves (${counts.stoves})`, icon: Flame },
                { key: 'high', label: `High (${counts.high})`, icon: TrendingUp },
                { key: 'low', label: `Low (${counts.low})`, icon: AlertTriangle },
                { key: 'out', label: `Out (${counts.out})` }
              ].map((tab) => {
                const Icon = tab.icon;
                const active = filter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilter(tab.key)}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {Icon && <Icon className="w-3 h-3" />}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {loading && products.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-emerald-600" />
              Loading live stock...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No products found matching your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredProducts.map((p) => {
                const qty = getLiveStock(p);
                const status = getStockStatus(qty);
                const catName = p.category?.name || p.categoryName || '';
                const transit = Math.max(0, Number(p.transitCount || 0));
                const reqQty = Math.max(0, Number(p.requirements || 0));
                const img = p.image || (Array.isArray(p.images) ? p.images[0] : '');

                return (
                  <div
                    key={p._id}
                    className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {img ? (
                        <img
                          src={img}
                          alt={p.name}
                          className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-50"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          <Flame className="w-4.5 h-4.5 text-slate-400" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {p.name}
                          </span>
                          {p.modelCode && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                              {p.modelCode}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 flex-wrap">
                          {Number(p.price) > 0 && (
                            <span className="font-semibold text-slate-700">
                              ₹{Number(p.price).toLocaleString('en-IN')}
                            </span>
                          )}
                          {catName && <span className="truncate">{catName}</span>}
                          {transit > 0 && (
                            <span className="text-blue-600 font-medium">Transit: {transit}</span>
                          )}
                          {reqQty > 0 && (
                            <span className="text-amber-600 font-medium">Req: {reqQty}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className={`text-lg font-extrabold leading-none ${status.numClass}`}>
                          {qty}
                        </div>
                        <span className={`inline-block mt-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${status.badgeClass}`}>
                          {status.label}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopy(p)}
                        title="Copy stock info for WhatsApp"
                        className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                      >
                        {copiedId === p._id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default QuickStockModal;
