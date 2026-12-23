import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Link, useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Plus, Package, Edit2, Trash2, Loader2, Boxes, ArrowRight, Search, X, Flame, Monitor, Layers, UploadCloud, RefreshCw, ArrowDownLeft, ArrowUpRight, History, ClipboardList } from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import ProofMediaUploadModal from '../../components/ProofMediaUploadModal';
import { socket } from '../../services/socket';
import useAuthStore from '../../store/authStore';
import { useCompany } from '../../store/CompanyContext';

const getBackendBaseUrl = () => {
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5004';
  }
  return import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'https://api.thesmgroups.com';
};
const backendUrl = getBackendBaseUrl();

// Helper to safely resolve uploaded images stored locally or remotely
const getProductImageUrl = (img) => {
  if (!img) return null;
  if (img.startsWith('http://') || img.startsWith('https://') || img.startsWith('data:')) return img;
  const base = getBackendBaseUrl();
  const clean = img.replace('/uploads/', '').replace('uploads/', '');
  if (img.startsWith('/uploads')) return `${base}${img}`;
  if (img.startsWith('uploads/')) return `${base}/${img}`;
  return `${base}/uploads/${clean}`;
};

// Stove identification helper
const isStoveProduct = (p) => {
  const code = (p.barcode || p.sku || p.modelCode || '').toUpperCase();
  const catName = (p.category?.name || p.categoryName || '').toLowerCase();
  const prodName = (p.name || '').toLowerCase();
  return (
    p.source === 'sritech' ||
    code.startsWith('RS') ||
    /^M\d+/i.test(code) ||
    catName.includes('stove') ||
    catName.includes('rocket') ||
    /stove|rocket|burner|tava|tawa|turbo|eco|tsmg/i.test(prodName)
  );
};

// Canonical stove model order: M1, M2, M3 ... M10, M14
const getStoveOrder = (codeOrName = '') => {
  const match = String(codeOrName || '').match(/\bM(\d+)\b/i);
  return match ? parseInt(match[1], 10) : 999;
};

const ProductManagement = () => {
  const { user } = useAuthStore();
  const { selectedCompany } = useCompany();
  const params = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  // Allow admin, inventory, inventory_manager, Deepak (TSMG018), Satyarasu to edit and manage stock
  const lowerName = (user?.name || '').toLowerCase();
  const canManage = Boolean(user && (
    user.role?.toLowerCase() === 'admin' ||
    user.role?.toLowerCase().includes('inventory') ||
    user.role?.toLowerCase().includes('manager') ||
    user.employeeId === 'TSMG018' ||
    user.staffId === 'TSMG018' ||
    lowerName.includes('deepak') ||
    lowerName.includes('satya')
  ));
  const isAdmin = user?.role?.toLowerCase() === 'admin';
  const basePath = isAdmin ? '/admin/products' : '/employee/products';

  const [products, setProducts] = useState([]);
  const [allOrders, setAllOrders] = useState([]);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [detailModal, setDetailModal] = useState(null); // { section: 'open'|'sales'|'current'|'requirements'|'transit', product?: Object }
  const [proofModalOrder, setProofModalOrder] = useState(null);
  const [proofFile, setProofFile] = useState(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [syncingSriTech, setSyncingSriTech] = useState(false);
  const [stockModal, setStockModal] = useState(null); // { product, action: 'opening' | 'in' | 'out' | 'requirement' }
  const [stockQty, setStockQty] = useState('');
  const [stockNote, setStockNote] = useState('');
  const [unitNames, setUnitNames] = useState([]);
  const [historyTab, setHistoryTab] = useState('units'); // 'units' | 'logs'

  const getOrdinal = (n) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };

  const buildSuggestedUnitNames = (product, qty) => {
    const count = Math.max(0, Math.min(200, Math.floor(Number(qty) || 0)));
    const code = (product?.sku || product?.modelCode || product?.barcode || product?.name || 'Stove')
      .toString()
      .trim()
      .split(' ')[0];
    const startIdx = Array.isArray(product?.stoveUnits) ? product.stoveUnits.length : 0;
    return Array.from({ length: count }, (_, i) => `${code} - ${getOrdinal(startIdx + i + 1)} Stove`);
  };
  const [savingStock, setSavingStock] = useState(false);
  const [historyProduct, setHistoryProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({ name: '', barcode: '', price: '', stock: '', category: '', categoryName: 'Rocket Stove', image: '' });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [currentId, setCurrentId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatFilter, setSelectedCatFilter] = useState('all');
  const [activeTabFilter, setActiveTabFilter] = useState('all'); // 'all' | 'stoves' | 'office'

  // Dedicated URL params handling for /edit/:id, /products/edit/:id, or ?edit=:id
  const editId = params.id || searchParams.get('edit');

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const compId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : null;
      const url = compId ? `/products?companyId=${compId}&limit=1000` : '/products?limit=1000';
      const res = await api.get(url);
      let list = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.products) ? res.data.products : []);
      if (!compId && list.every((p) => p.source !== 'sritech')) {
        try {
          await api.post('/products/sync-sritech');
          const res2 = await api.get('/products?limit=1000');
          list = Array.isArray(res2.data) ? res2.data : (Array.isArray(res2.data?.products) ? res2.data.products : []);
        } catch {
          // ignore auto-sync failure
        }
      }
      setProducts(list);
      try {
        const ordRes = await api.get('/commerce/orders');
        const allOrd = ordRes.data?.orders || [];
        setAllOrders(allOrd);
        setPendingOrders(
          allOrd.filter((o) => ['New', 'Confirmed', 'Packing'].includes(o.orderStatus) || ['Requirement', 'ProofUploaded'].includes(o.fulfillmentStage))
        );
      } catch {
        setAllOrders([]);
        setPendingOrders([]);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const compId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : null;
      const url = compId ? `/categories?companyId=${compId}` : '/categories';
      const res = await api.get(url);
      const catList = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
      setCategories(catList);
    } catch {
      console.error('Failed to load categories');
    }
  };

  const selectedCompanyId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : 'all';

  useEffect(() => {
    fetchProducts();
    fetchCategories();

    const handleProductUpdate = () => {
      fetchProducts();
    };

    const handleCategoryUpdate = () => {
      fetchCategories();
    };

    socket.on('productCreated', handleProductUpdate);
    socket.on('productUpdated', handleProductUpdate);
    socket.on('productDeleted', handleProductUpdate);
    socket.on('stockUpdated', handleProductUpdate);
    socket.on('lowStock', handleProductUpdate);

    socket.on('categoryCreated', handleCategoryUpdate);
    socket.on('categoryUpdated', handleCategoryUpdate);
    socket.on('categoryDeleted', handleCategoryUpdate);

    return () => {
      socket.off('productCreated', handleProductUpdate);
      socket.off('productUpdated', handleProductUpdate);
      socket.off('productDeleted', handleProductUpdate);
      socket.off('stockUpdated', handleProductUpdate);
      socket.off('lowStock', handleProductUpdate);

      socket.off('categoryCreated', handleCategoryUpdate);
      socket.off('categoryUpdated', handleCategoryUpdate);
      socket.off('categoryDeleted', handleCategoryUpdate);
    };
  }, [selectedCompanyId]);

  // Synchronize modal state with URL params
  useEffect(() => {
    if (editId) {
      const existing = products.find(p => p._id === editId || p.barcode === editId);
      if (existing) {
        setFormData({
          name: existing.name || '',
          barcode: existing.barcode || '',
          price: existing.price !== undefined ? existing.price : '',
          stock: existing.openingStock !== undefined ? existing.openingStock : (existing.stock !== undefined ? existing.stock : ''),
          category: existing.category?._id || existing.category || '',
          image: existing.image || ''
        });
        setCurrentId(existing._id);
        setIsEditing(true);
        setShowAddForm(true);
      } else if (!loading) {
        // Fallback: fetch product details directly from API
        api.get(`/products/${editId}`)
          .then(res => {
            if (res.data) {
              setFormData({
                name: res.data.name || '',
                barcode: res.data.barcode || '',
                price: res.data.price !== undefined ? res.data.price : '',
                stock: res.data.openingStock !== undefined ? res.data.openingStock : (res.data.stock !== undefined ? res.data.stock : ''),
                category: res.data.category?._id || res.data.category || '',
                image: res.data.image || ''
              });
              setCurrentId(res.data._id);
              setIsEditing(true);
              setShowAddForm(true);
            }
          })
          .catch(() => {});
      }
    }
  }, [editId, products, loading]);

  const handleCloseModal = () => {
    setShowAddForm(false);
    setIsEditing(false);
    setCurrentId(null);
    setFormData({ name: '', barcode: '', price: '', stock: '', category: '', categoryName: 'Rocket Stove', image: '' });
    if (location.pathname.includes('/edit') || searchParams.get('edit')) {
      navigate(basePath);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const compId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : undefined;
      const payload = {
        ...formData,
        companyId: compId
      };
      if (!payload.category) delete payload.category;
      if (!payload.barcode || !String(payload.barcode).trim()) delete payload.barcode;
      if (isEditing) {
        await api.put(`/products/${currentId}`, payload);
        toast.success('Product updated successfully');
      } else {
        await api.post('/products', payload);
        toast.success('Product added successfully');
      }
      handleCloseModal();
      fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (product) => {
    setFormData({
      name: product.name || '',
      barcode: product.barcode || product.sku || product.modelCode || '',
      price: product.price !== undefined ? product.price : '',
      stock: product.openingStock !== undefined ? product.openingStock : (product.stock !== undefined ? product.stock : ''),
      category: product.category?._id || product.category || '',
      categoryName: product.categoryName || product.category?.name || 'Rocket Stove',
      image: product.image || ''
    });
    setCurrentId(product._id);
    setIsEditing(true);
    setShowAddForm(true);
  };

  const [isDragging, setIsDragging] = useState(false);

  const processImageFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file (JPG, PNG, WebP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be less than 5MB');
      return;
    }

    const data = new FormData();
    data.append('image', file);

    setUploadingImage(true);
    try {
      const res = await api.post('/products/upload-image', data, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      setFormData(prev => ({ ...prev, image: res.data.imagePath }));
      toast.success('Product image uploaded successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload product image');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) processImageFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const handleRemoveImage = () => {
    setFormData(prev => ({ ...prev, image: '' }));
  };

  const handleDelete = async (id, name = 'this product') => {
    if (!window.confirm(`Are you sure you want to permanently delete "${name}"? This action cannot be undone.`)) return;
    try {
      await api.delete(`/products/${id}`);
      toast.success('Product deleted successfully');
      if (isEditing && currentId === id) {
        handleCloseModal();
      }
      fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete product');
    }
  };

  // Distinct category stats
  const stoveProducts = useMemo(() => {
    return products
      .filter(isStoveProduct)
      .sort((a, b) => {
        if (a.source === 'sritech' && b.source !== 'sritech') return -1;
        if (a.source !== 'sritech' && b.source === 'sritech') return 1;
        return getStoveOrder(a.modelCode || a.sku || a.barcode || a.name) - getStoveOrder(b.modelCode || b.sku || b.barcode || b.name);
      });
  }, [products]);

  const officeProducts = useMemo(() => {
    return products.filter(p => !isStoveProduct(p));
  }, [products]);

  // Filter products by search, tab, and category dropdown
  const filteredProducts = useMemo(() => {
    return products
      .filter(p => {
        // Tab filter
        if (activeTabFilter === 'stoves' && !isStoveProduct(p)) return false;
        if (activeTabFilter === 'office' && isStoveProduct(p)) return false;

        // Search query
        const q = searchQuery.toLowerCase().trim();
        const matchesSearch = !q || 
          p.name?.toLowerCase().includes(q) || 
          p.barcode?.toLowerCase().includes(q) || 
          p.category?.name?.toLowerCase().includes(q);

        // Category dropdown
        const matchesCat = selectedCatFilter === 'all' || 
          (p.category?._id || p.category) === selectedCatFilter;

        return matchesSearch && matchesCat;
      })
      .sort((a, b) => {
        // Stoves prioritized at the top in natural model order (SriTech live first)
        const aIsStove = isStoveProduct(a);
        const bIsStove = isStoveProduct(b);
        if (aIsStove && bIsStove) {
          if (a.source === 'sritech' && b.source !== 'sritech') return -1;
          if (a.source !== 'sritech' && b.source === 'sritech') return 1;
          return getStoveOrder(a.modelCode || a.sku || a.barcode || a.name) - getStoveOrder(b.modelCode || b.sku || b.barcode || b.name);
        }
        if (aIsStove && !bIsStove) return -1;
        if (!aIsStove && bIsStove) return 1;
        return 0;
      });
  }, [products, searchQuery, selectedCatFilter, activeTabFilter]);

  const handleOpenStockModal = (product, action) => {
    setStockModal({ product, action });
    if (action === 'opening') {
      setStockQty(String(product.openingStock ?? product.stock ?? 0));
      setUnitNames([]);
    } else if (action === 'requirement') {
      setStockQty(String(product.requirements ?? 0));
      setUnitNames([]);
    } else {
      setStockQty('');
      setUnitNames([]);
    }
    setStockNote('');
  };

  const handleSaveStockMovement = async (e) => {
    e.preventDefault();
    if (!stockModal?.product) return;
    const qty = Number(stockQty);
    if (Number.isNaN(qty) || qty < 0) {
      toast.error('Please enter a valid quantity');
      return;
    }
    try {
      setSavingStock(true);
      let payloadUnitNames;
      if (stockModal.action === 'in' && qty > 0 && unitNames.length > 0) {
        const cleaned = unitNames.slice(0, qty).map((n) => String(n || '').trim());
        if (cleaned.some((n) => !n)) {
          toast.error(`Please enter a unique name for all ${qty} stove unit(s).`);
          setSavingStock(false);
          return;
        }
        payloadUnitNames = cleaned;
      }
      const res = await api.post(`/products/${stockModal.product._id}/stock-movement`, {
        action: stockModal.action,
        quantity: qty,
        note: stockNote,
        ...(payloadUnitNames ? { unitNames: payloadUnitNames } : {})
      });
      const updated = res.data?.product;
      if (updated) {
        setProducts((prev) => prev.map((p) => (p._id === updated._id ? { ...p, ...updated } : p)));
      }
      toast.success('Stock status updated!');
      setStockModal(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update stock');
    } finally {
      setSavingStock(false);
    }
  };

  const stockSummary = useMemo(() => {
    return filteredProducts.reduce(
      (acc, p) => {
        const opening = Number(p.openingStock || 0);
        const sales = Number(p.salesCount || 0);
        const transit = Number(p.transitCount || 0);
        const delivered = Number(p.deliveredCount ?? sales);
        const live = Math.max(0, opening - sales - transit);
        const req = Number(p.requirements || 0);
        acc.opening += opening;
        acc.sales += sales;
        acc.live += live;
        acc.requirements += req;
        acc.transit += transit;
        acc.delivered += delivered;
        return acc;
      },
      { opening: 0, sales: 0, live: 0, requirements: 0, transit: 0, delivered: 0 }
    );
  }, [filteredProducts]);

  // Products to display in top 4 highlight cards: Prioritize Rocket Stoves!
  const highlightCards = useMemo(() => {
    if (activeTabFilter === 'office') {
      return officeProducts.slice(0, 4);
    }
    // Default or 'stoves': Show the Rocket Stoves!
    if (stoveProducts.length > 0) {
      return stoveProducts.slice(0, 4);
    }
    return products.slice(0, 4);
  }, [stoveProducts, officeProducts, products, activeTabFilter]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Product Inventory</h1>
          <p className="text-xs text-slate-500 mt-0.5">Manage products, warehouse stock, stoves, and office assets</p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          {canManage && (
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm('Reset Opening, +In, -Out, Live Stock & Requirements to 0 for all stoves so you can maintain fresh EMS stock?')) return;
                try {
                  const res = await api.post('/products/reset-stock');
                  toast.success(res.data?.message || 'Stock reset to 0');
                  fetchProducts();
                } catch (err) {
                  toast.error(err.response?.data?.message || 'Failed to reset stock');
                }
              }}
              className="border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center transition-all cursor-pointer"
              title="Reset all stock counters to 0 in EMS"
            >
              Reset Stock to 0
            </button>
          )}
          <button
            type="button"
            disabled={syncingSriTech}
            onClick={async () => {
              try {
                setSyncingSriTech(true);
                const res = await api.post('/products/sync-sritech');
                toast.success('Stove names & prices synced! (EMS stock kept separate)');
                fetchProducts();
              } catch (err) {
                toast.error(err.response?.data?.message || 'SriTech sync failed');
              } finally {
                setSyncingSriTech(false);
              }
            }}
            className="border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center transition-all disabled:opacity-50 cursor-pointer"
            title="Sync stove names & prices only from sritechengg.in (does NOT overwrite EMS stock)"
          >
            <RefreshCw size={15} className={`mr-1.5 ${syncingSriTech ? 'animate-spin' : ''}`} />
            {syncingSriTech ? 'Syncing...' : 'Sync Stove Names'}
          </button>
          <button 
            onClick={() => {
              setIsEditing(false);
              setFormData({ name: '', barcode: '', price: '', stock: '', category: '', categoryName: 'Rocket Stove', image: '' });
              setShowAddForm(true);
            }}
            className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl font-bold text-sm flex items-center shadow-sm transition-all cursor-pointer"
          >
            <Plus size={18} className="mr-2" />
            Add Product
          </button>
        </div>
      </div>

      {/* Multichannel Demand Reconcile Banner */}
      <div className="bg-white p-5 rounded-2xl text-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm border border-slate-200">
        <div className="flex items-center space-x-3.5">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100">
            <Boxes size={24} />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded">Centralized Hub</span>
              <h3 className="font-extrabold text-base tracking-tight text-slate-900">Omnichannel Operations Hub</h3>
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-xl">
              Manage Orders, Packing &amp; Dispatch, Accounts &amp; Profit across <strong>Amazon</strong>, <strong>Flipkart</strong>, <strong>JioMart</strong>, <strong>IndiaMART</strong>, <strong>Toolsvilla</strong>, and Other platforms.
            </p>
          </div>
        </div>
        <Link
          to={(window.location.pathname.startsWith('/admin') || isAdmin) ? "/admin/commerce-hub" : "/employee/commerce-hub"}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 self-start sm:self-auto flex-shrink-0 shadow-sm"
        >
          <span>Open Operations Hub</span>
          <ArrowRight size={15} />
        </Link>
      </div>

      {/* 5-Column Clickable Stock Status KPI Summary — Each Opens Its Dedicated Page */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/open`)}
          className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-slate-400 shadow-2xs transition-all cursor-pointer group"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
            <span>Open Stock</span>
            <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{stockSummary.opening}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Open overall stock page</p>
        </button>
        <button
          type="button"
          onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/sales`)}
          className="text-left bg-blue-50/40 p-4 rounded-xl border border-blue-200 hover:border-blue-400 shadow-2xs transition-all cursor-pointer group"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center justify-between">
            <span>Sales</span>
            <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
          </p>
          <p className="text-2xl font-black text-blue-700 mt-1">{stockSummary.sales}</p>
          <p className="text-[11px] text-blue-600 mt-0.5">Open sales details page</p>
        </button>
        <button
          type="button"
          onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/current`)}
          className="text-left bg-emerald-50/40 p-4 rounded-xl border border-emerald-200 hover:border-emerald-400 shadow-2xs transition-all cursor-pointer group"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center justify-between">
            <span>Current / Live Stock</span>
            <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
          </p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{stockSummary.live}</p>
          <p className="text-[11px] text-emerald-600 mt-0.5">Open current &amp; proof page</p>
        </button>
        <button
          type="button"
          onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/requirements`)}
          className="text-left bg-amber-50/40 p-4 rounded-xl border border-amber-200 hover:border-amber-400 shadow-2xs transition-all cursor-pointer group"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 flex items-center justify-between">
            <span>Requirements</span>
            <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
          </p>
          <p className="text-2xl font-black text-amber-800 mt-1">{stockSummary.requirements}</p>
          <p className="text-[11px] text-amber-700 mt-0.5">Open requirements &amp; invoice</p>
        </button>
        <button
          type="button"
          onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/transit`)}
          className="text-left bg-purple-50/40 p-4 rounded-xl border border-purple-200 hover:border-purple-400 shadow-2xs transition-all cursor-pointer group"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-purple-800 flex items-center justify-between">
            <span>Transit</span>
            <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
          </p>
          <p className="text-2xl font-black text-purple-800 mt-1">{stockSummary.transit}</p>
          <p className="text-[11px] text-purple-700 mt-0.5">Open transit page</p>
        </button>
      </div>

      {/* Confirmed Order Requirements Queue (Action Required by Inventory Staff) */}
      {pendingOrders.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-sm font-extrabold text-amber-950">
                Confirmed Order Requirements ({pendingOrders.length})
              </h3>
              <p className="text-xs text-amber-800">
                Upload proof stock photo to notify the lead follow-up staff and move to courier dispatch.
              </p>
            </div>
            <Link
              to={(window.location.pathname.startsWith('/admin') || isAdmin) ? '/admin/commerce-hub' : '/employee/commerce-hub'}
              className="text-xs font-bold text-slate-900 bg-white border border-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-50"
            >
              Open Operations Hub
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {pendingOrders.map((ord) => (
              <div key={ord._id} className="bg-white rounded-xl border border-amber-200 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0 text-xs space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">{ord.platform}</span>
                    {ord.requirementDate && (
                      <span className="text-[11px] font-bold text-rose-700">
                        Req Date: {new Date(ord.requirementDate).toLocaleDateString('en-IN')}
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-slate-800 truncate">
                    {ord.customerName} {ord.placeOfSupply ? `(${ord.placeOfSupply})` : ''}
                  </p>
                  <p className="text-slate-600 truncate">
                    {(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}
                  </p>
                  {ord.assignedStaffName && (
                    <p className="text-[11px] text-slate-500">Follow-up Staff: <strong>{ord.assignedStaffName}</strong></p>
                  )}
                </div>
                <div className="shrink-0 flex items-center gap-1.5">
                  {ord.fulfillmentStage === 'ProofUploaded' ? (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold block text-center">
                      Proof Uploaded ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setProofModalOrder(ord);
                        setProofFile(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Upload Proof Photo
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by stove model name or SKU..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20"
          />
          {searchQuery && (
            <button 
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Edit / Add Modal */}
      <Modal isOpen={showAddForm} onClose={handleCloseModal} title={isEditing ? "Edit Product" : "Add New Product"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Product Name</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({...formData, name: e.target.value})}
              className="w-full p-2.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Barcode / SKU</label>
              <input
                type="text"
                required
                value={formData.barcode}
                onChange={(e) => setFormData({...formData, barcode: e.target.value})}
                className="w-full p-2.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 font-mono text-sm text-slate-800"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Stove Type</label>
              <select
                value={formData.categoryName || 'Rocket Stove'}
                onChange={(e) => setFormData({ ...formData, category: '', categoryName: e.target.value })}
                className="w-full p-2.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 bg-white"
              >
                <option value="Rocket Stove">Rocket Stove</option>
                <option value="Dosa Tawa">Dosa Tawa</option>
                <option value="Stove Spare / Accessory">Stove Spare / Accessory</option>
                <option value="Stoves">Stoves</option>
              </select>
            </div>
          </div>
          {/* Product Image Upload with Drag & Drop */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Product Image (Optional)</label>
            {uploadingImage ? (
              <div className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-primary/40 rounded-xl bg-primary/5">
                <Loader2 size={24} className="animate-spin text-primary mb-2" />
                <p className="text-xs font-semibold text-primary">Uploading product image...</p>
              </div>
            ) : formData.image ? (
              <div 
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative border-2 rounded-xl p-3 flex items-center justify-between transition-all ${
                  isDragging ? 'border-primary bg-primary/10 border-dashed scale-[1.01]' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <img
                    src={getProductImageUrl(formData.image)}
                    alt="Preview"
                    className="w-16 h-16 object-cover rounded-lg border border-slate-200 bg-white"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-slate-800">{isDragging ? 'Drop new image to replace' : 'Image Uploaded'}</p>
                    <p className="text-slate-400">{isDragging ? 'Release to upload' : 'Drag new image here or click replace'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold shadow-2xs transition-colors">
                    Replace
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors text-xs font-bold border border-transparent hover:border-red-200"
                    title="Remove Image"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <label 
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center p-5 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
                  isDragging 
                    ? 'border-primary bg-primary/10 scale-[1.01] shadow-inner text-primary' 
                    : 'border-slate-300 hover:border-primary/50 hover:bg-slate-50/70 text-slate-600'
                }`}
              >
                <div className="flex flex-col items-center space-y-1.5 text-center">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${isDragging ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <UploadCloud size={20} />
                  </div>
                  <span className="text-xs font-bold text-slate-700">
                    {isDragging ? 'Drop Image to Upload' : 'Upload Product Image'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {isDragging ? 'Release mouse to start upload' : 'Click to browse or drag and drop image here'}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">JPG, JPEG, PNG, WEBP up to 5MB</span>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Price (₹)</label>
              <input
                type="number"
                required
                value={formData.price}
                onChange={(e) => setFormData({...formData, price: e.target.value})}
                className="w-full p-2.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Opening Stock (Units)</label>
              <input
                type="number"
                required
                value={formData.stock}
                onChange={(e) => setFormData({...formData, stock: e.target.value})}
                className="w-full p-2.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800"
              />
            </div>
          </div>

          {/* Action Buttons: Delete (if editing) & Save/Update */}
          <div className="flex items-center gap-3 pt-2">
            {isEditing && canManage && (
              <button
                type="button"
                onClick={() => handleDelete(currentId, formData.name)}
                className="px-4 py-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 font-bold transition-all flex items-center justify-center gap-2"
                title="Permanently delete this product"
              >
                <Trash2 size={16} />
                <span>Delete Product</span>
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 bg-slate-900 text-white py-3 rounded-xl font-bold shadow-lg hover:bg-slate-800 transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Saving...' : isEditing ? 'Update Product' : 'Save Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Movement Modal (Opening / Come In / Go Out / Requirements) */}
      <Modal
        isOpen={Boolean(stockModal)}
        onClose={() => setStockModal(null)}
        title={
          stockModal?.action === 'in'
            ? 'Stock In (Come)'
            : stockModal?.action === 'out'
              ? 'Stock Out (Go)'
              : stockModal?.action === 'opening'
                ? 'Set Opening Stock'
                : 'Set Total Requirements'
        }
      >
        {stockModal && (
          <form onSubmit={handleSaveStockMovement} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-bold text-slate-800">{stockModal.product.name}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Opening: <strong>{stockModal.product.openingStock ?? stockModal.product.stock ?? 0}</strong> •
                In: <strong className="text-emerald-600">+{stockModal.product.stockIn || 0}</strong> •
                Out: <strong className="text-rose-600">-{stockModal.product.stockOut || 0}</strong> •
                Live: <strong className="text-slate-900">{Math.max(0, Number(stockModal.product.openingStock || 0) - Number(stockModal.product.salesCount || 0) - Number(stockModal.product.transitCount || 0))}</strong>
              </p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                {stockModal.action === 'in'
                  ? 'Units Received (+Come)'
                  : stockModal.action === 'out'
                    ? 'Units Dispatched (-Go)'
                    : stockModal.action === 'opening'
                      ? 'Opening Stock Units'
                      : 'Total Required Units (All Channels)'}
              </label>
              <input
                type="number"
                min="0"
                required
                autoFocus
                value={stockQty}
                onChange={(e) => {
                  const val = e.target.value;
                  setStockQty(val);
                  if (stockModal.action === 'in') {
                    const n = Math.max(0, Math.min(200, Math.floor(Number(val) || 0)));
                    const suggested = buildSuggestedUnitNames(stockModal.product, n);
                    setUnitNames((prev) => suggested.map((s, idx) => (prev[idx] !== undefined && prev[idx] !== '' ? prev[idx] : s)));
                  }
                }}
                placeholder="Enter quantity"
                className="w-full p-2.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-slate-900/15 text-slate-900 font-bold"
              />
            </div>
            {stockModal.action === 'in' && Number(stockQty) > 0 && (
              <div className="space-y-2 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-emerald-950">
                    Unique Stove Names ({Math.min(200, Math.floor(Number(stockQty) || 0))} units)
                  </label>
                  <button
                    type="button"
                    onClick={() => setUnitNames(buildSuggestedUnitNames(stockModal.product, stockQty))}
                    className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    Auto-fill names
                  </button>
                </div>
                <p className="text-[11px] text-emerald-800/80">
                  Edit each stove name manually (must be unique).
                </p>
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {unitNames.map((uName, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500 w-6 text-right shrink-0">#{idx + 1}</span>
                      <input
                        type="text"
                        required
                        value={uName}
                        onChange={(e) => {
                          const next = [...unitNames];
                          next[idx] = e.target.value;
                          setUnitNames(next);
                        }}
                        placeholder={`Unique name for unit ${idx + 1}`}
                        className="flex-1 px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Note / Reference (Optional)</label>
              <input
                type="text"
                value={stockNote}
                onChange={(e) => setStockNote(e.target.value)}
                placeholder="e.g., Factory batch, Flipkart dispatch, Order req..."
                className="w-full p-2.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-slate-900/15 text-slate-800 text-sm"
              />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStockModal(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStock}
                className={`flex-1 py-2.5 rounded-xl font-bold text-sm text-white transition-all cursor-pointer disabled:opacity-50 ${
                  stockModal.action === 'in'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : stockModal.action === 'out'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {savingStock ? 'Saving...' : 'Save Stock Update'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Stock Units & Movement History Modal */}
      <Modal
        isOpen={Boolean(historyProduct)}
        onClose={() => setHistoryProduct(null)}
        title={`Stove Units & History — ${historyProduct?.name || ''}`}
      >
        {historyProduct && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setHistoryTab('units')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  historyTab === 'units'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Stove Units ({(historyProduct.stoveUnits || []).length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('logs')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  historyTab === 'logs'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Movement Logs ({(historyProduct.stockLogs || []).length})
              </button>
            </div>

            {historyTab === 'units' ? (
              <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                {(!historyProduct.stoveUnits || historyProduct.stoveUnits.length === 0) ? (
                  <p className="text-sm text-slate-500 text-center py-6">
                    No unique stove names added yet. Use <strong>+ Add</strong> to add stock with unique stove names.
                  </p>
                ) : (
                  historyProduct.stoveUnits.map((unit, idx) => (
                    <div key={unit._id || idx} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-400">#{idx + 1}</span>
                          <span className="text-sm font-bold text-slate-900 truncate">{unit.unitName}</span>
                        </div>
                        {unit.note && <p className="text-[11px] text-slate-500 mt-0.5 truncate">{unit.note}</p>}
                      </div>
                      <div className="text-right shrink-0">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          unit.status === 'Delivered'
                            ? 'bg-emerald-100 text-emerald-800'
                            : unit.status === 'In Transit'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-blue-100 text-blue-800'
                        }`}>
                          {unit.status || 'In Stock'}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {unit.addedBy || 'Admin'}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-3 max-h-[55vh] overflow-y-auto">
                {(!historyProduct.stockLogs || historyProduct.stockLogs.length === 0) ? (
                  <p className="text-sm text-slate-500 text-center py-6">No stock movements recorded yet.</p>
                ) : (
                  historyProduct.stockLogs.map((log, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            log.action === 'in'
                              ? 'bg-emerald-100 text-emerald-700'
                              : log.action === 'out'
                                ? 'bg-rose-100 text-rose-700'
                                : log.action === 'opening'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-amber-100 text-amber-800'
                          }`}>
                            {log.action === 'in' ? 'Come (+In)' : log.action === 'out' ? 'Go (-Out)' : log.action === 'opening' ? 'Opening' : 'Requirement'}
                          </span>
                          <span className="text-xs font-bold text-slate-800">{log.quantity} units</span>
                        </div>
                        {log.note && <p className="text-xs text-slate-600 mt-1">{log.note}</p>}
                      </div>
                      <div className="text-right text-[11px] text-slate-400 shrink-0">
                        <p>{log.performedBy || 'Staff'}</p>
                        <p>{log.date ? new Date(log.date).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 5-Section Interactive Drilldown Modal (Open Stock / Sales / Current + Proof / Requirements + Invoice / Transit) */}
      <Modal
        isOpen={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        maxWidth="sm:max-w-3xl"
        title={
          detailModal?.section === 'open'
            ? `Overall Stock Breakdown${detailModal.product ? ` — ${detailModal.product.name}` : ''}`
            : detailModal?.section === 'sales'
              ? `Sales Details (Delivered)${detailModal.product ? ` — ${detailModal.product.name}` : ''}`
              : detailModal?.section === 'current'
                ? `Current Stock & Proof Images${detailModal.product ? ` — ${detailModal.product.name}` : ''}`
                : detailModal?.section === 'requirements'
                  ? `Requirements with Invoice & Details${detailModal.product ? ` — ${detailModal.product.name}` : ''}`
                  : `In-Transit Orders${detailModal?.product ? ` — ${detailModal.product.name}` : ''}`
        }
      >
        {detailModal && (() => {
          const matchProd = (ord) => {
            if (!detailModal.product) return true;
            const p = detailModal.product;
            return (ord.items || []).some(
              (it) =>
                (it.productId && String(it.productId) === String(p._id)) ||
                (it.sku && p.sku && it.sku === p.sku) ||
                (it.productName && p.name && it.productName.toLowerCase().includes(p.name.toLowerCase().slice(0, 12)))
            );
          };

          if (detailModal.section === 'open') {
            const list = detailModal.product ? [detailModal.product] : filteredProducts;
            return (
              <div className="space-y-3 max-h-[65vh] overflow-y-auto">
                {list.map((p) => (
                  <div key={p._id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <p className="font-bold text-slate-900">{p.name}</p>
                      <p className="text-slate-500">{p.sku || p.barcode || p.modelCode || 'N/A'} • Open: <strong>{p.openingStock || 0}</strong> | Sales: <strong>{p.salesCount || 0}</strong> | Live: <strong className="text-emerald-700">{p.stock || 0}</strong></p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailModal(null);
                        handleOpenStockModal(p, 'in');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      + Add Stock
                    </button>
                  </div>
                ))}
              </div>
            );
          }

          if (detailModal.section === 'sales') {
            const salesOrders = allOrders.filter((o) => (o.orderStatus === 'Delivered' || o.fulfillmentStage === 'Delivered') && matchProd(o));
            return (
              <div className="space-y-2.5 max-h-[65vh] overflow-y-auto">
                {salesOrders.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-8">No delivered sales recorded yet.</p>
                ) : salesOrders.map((ord) => (
                  <div key={ord._id} className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/30 flex items-center justify-between gap-3 flex-wrap text-xs">
                    <div>
                      <p className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber}</p>
                      <p className="font-semibold text-slate-800 mt-0.5">{ord.customerName} ({ord.phone || '-'})</p>
                      <p className="text-slate-600">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-black text-blue-700 text-sm">₹{Number(ord.grossAmount || 0).toLocaleString('en-IN')}</p>
                      <p className="text-[11px] text-slate-500">{ord.updatedAt ? new Date(ord.updatedAt).toLocaleDateString('en-IN') : ''}</p>
                    </div>
                  </div>
                ))}
              </div>
            );
          }

          if (detailModal.section === 'current') {
            const proofOrders = allOrders.filter((o) => o.proofStockPhoto && matchProd(o));
            return (
              <div className="space-y-4 max-h-[65vh] overflow-y-auto">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-900">
                    Current Live Stock: {detailModal.product ? (detailModal.product.stock || 0) : stockSummary.live} units
                  </span>
                  <span className="text-emerald-700 font-semibold">{proofOrders.length} proof photos uploaded</span>
                </div>
                {proofOrders.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-6">No proof stock photos uploaded yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {proofOrders.map((ord) => {
                      const src = ord.proofStockPhoto.startsWith('http') ? ord.proofStockPhoto : `${backendUrl}${ord.proofStockPhoto}`;
                      return (
                        <div key={ord._id} className="p-3 rounded-xl border border-slate-200 bg-white space-y-2">
                          <a href={src} target="_blank" rel="noreferrer">
                            <img src={src} alt={ord.orderNumber} className="w-full h-40 object-cover rounded-lg border border-slate-200" />
                          </a>
                          <div className="text-xs">
                            <p className="font-bold text-slate-900">{ord.invoiceNumber || ord.orderNumber} — {ord.customerName}</p>
                            <p className="text-slate-600">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</p>
                            <p className="text-[11px] text-slate-400 mt-0.5">Uploaded by {ord.proofUploadedBy || 'Inventory'}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          if (detailModal.section === 'requirements') {
            const reqOrders = pendingOrders.filter(matchProd);
            return (
              <div className="space-y-3 max-h-[65vh] overflow-y-auto">
                {reqOrders.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-8">No pending order requirements right now.</p>
                ) : reqOrders.map((ord) => (
                  <div key={ord._id} className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/30 flex items-center justify-between gap-3 flex-wrap text-xs">
                    <div className="space-y-0.5">
                      <p className="font-extrabold text-slate-900">
                        {ord.invoiceNumber || ord.orderNumber}
                      </p>
                      <p className="font-semibold text-slate-800">{ord.customerName} • {ord.phone || '-'}</p>
                      <p className="text-slate-600">{[ord.address, ord.city, ord.placeOfSupply, ord.pincode].filter(Boolean).join(', ')}</p>
                      <p className="text-slate-700 font-medium">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</p>
                      {ord.requirementDate && <p className="text-rose-700 font-bold">Requirement Date: {new Date(ord.requirementDate).toLocaleDateString('en-IN')}</p>}
                    </div>
                    {ord.fulfillmentStage === 'ProofUploaded' ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold">Proof Uploaded ✓</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailModal(null);
                          setProofModalOrder(ord);
                          setProofFile(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                      >
                        Upload Proof Photo
                      </button>
                    )}
                  </div>
                ))}
              </div>
            );
          }

          // Transit section
          const transitOrders = allOrders.filter((o) => (o.orderStatus === 'Dispatched' || o.fulfillmentStage === 'InTransit') && matchProd(o));
          return (
            <div className="space-y-3 max-h-[65vh] overflow-y-auto">
              {transitOrders.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">No orders currently in transit.</p>
              ) : transitOrders.map((ord) => (
                <div key={ord._id} className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/30 flex items-center justify-between gap-3 flex-wrap text-xs">
                  <div className="space-y-0.5">
                    <p className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber} — {ord.customerName}</p>
                    <p className="text-slate-700">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</p>
                    <p className="text-slate-600">
                      Courier: <strong>{ord.packingDetails?.courierPartner || 'Courier'}</strong>
                      {ord.packingDetails?.awbNumber ? ` • AWB: ${ord.packingDetails.awbNumber}` : ''}
                    </p>
                    {ord.shippingLabelUrl && (
                      <a
                        href={ord.shippingLabelUrl.startsWith('http') ? ord.shippingLabelUrl : `${backendUrl}${ord.shippingLabelUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 font-bold hover:underline inline-block"
                      >
                        View Shipping Label
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.post(`/commerce/orders/${ord._id}/deliver`);
                        toast.success('Order marked Delivered! Stock moved to Sales.');
                        setDetailModal(null);
                        fetchProducts();
                      } catch (err) {
                        toast.error(err.response?.data?.message || 'Failed to mark delivered');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    Mark Delivered
                  </button>
                </div>
              ))}
            </div>
          );
        })()}
      </Modal>

      {/* Upload Proof Images & Video Modal (Multiple + Drag & Drop + Preview) */}
      <ProofMediaUploadModal
        order={proofModalOrder}
        isOpen={Boolean(proofModalOrder)}
        onClose={() => setProofModalOrder(null)}
        onSuccess={async () => {
          await fetchProducts();
        }}
      />

      {/* Products & Stock Management Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto overflow-y-hidden">
          <table className="w-full text-left" aria-label="Product Inventory Table">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider">
              <tr>
                <th className="p-3.5 font-bold">Product / Stove Model</th>
                <th className="p-3.5 font-bold text-center">Open Stock</th>
                <th className="p-3.5 font-bold text-center">Sales</th>
                <th className="p-3.5 font-bold text-center">Live Stock</th>
                <th className="p-3.5 font-bold text-center">Requirements</th>
                <th className="p-3.5 font-bold text-center">Transit</th>
                <th className="p-3.5 font-bold text-center">Delivered</th>
                <th className="p-3.5 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="8" className="p-12 text-center"><Loader2 size={32} className="animate-spin text-primary inline" /></td></tr>
              ) : filteredProducts.map((product) => {
                const isStove = isStoveProduct(product);
                const imgUrl = getProductImageUrl(product.image);
                const opening = Number(product.openingStock || 0);
                const sales = Number(product.salesCount || 0);
                const transit = Number(product.transitCount || 0);
                const delivered = Number(product.deliveredCount ?? sales);
                const live = Math.max(0, opening - sales - transit);
                const req = Number(product.requirements || 0);
                return (
                  <tr key={product._id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5 font-medium">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center flex-shrink-0 relative">
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={product.name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = '/rocket_stove_m1.jpg';
                              }}
                            />
                          ) : (
                            <Package className="text-slate-400" size={18} />
                          )}
                          {isStove && (
                            <span className="absolute top-0.5 right-0.5 p-0.5 bg-amber-500 text-white rounded-full text-[7px]" title="Rocket Stove">
                              <Flame size={8} />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-slate-800 font-semibold text-sm">{product.name}</span>
                            {isStove && (
                              <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                                Stove
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                            <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded font-semibold text-slate-700">
                              {product.sku || product.barcode || product.modelCode || 'N/A'}
                            </span>
                            <span>•</span>
                            <span className="font-semibold text-slate-700">₹{Number(product.price || 0).toLocaleString('en-IN')}</span>
                            {Array.isArray(product.stoveUnits) && product.stoveUnits.length > 0 && (
                              <>
                                <span>•</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setHistoryTab('units');
                                    setHistoryProduct(product);
                                  }}
                                  className="text-emerald-700 font-bold hover:underline cursor-pointer"
                                >
                                  {product.stoveUnits.length} named
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenStockModal(product, 'opening')}
                          title="Set Initial Opening Stock"
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs cursor-pointer transition-colors"
                        >
                          {opening}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenStockModal(product, 'in')}
                          title="Add Stock (+Come)"
                          className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs cursor-pointer"
                        >
                          + Add
                        </button>
                      </div>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/sales?productId=${product._id}`)}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs cursor-pointer"
                      >
                        {sales}
                      </button>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/current?productId=${product._id}`)}
                        className={`inline-flex items-center px-2.5 py-1 text-xs font-bold rounded-full whitespace-nowrap shrink-0 cursor-pointer ${
                          live === 0
                            ? 'bg-red-100 text-red-700'
                            : live < 10
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {live}
                      </button>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/requirements?productId=${product._id}`)}
                        title="Open Requirements & Invoices Page"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer"
                      >
                        <ClipboardList size={13} />
                        <span>{req}</span>
                      </button>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/transit?productId=${product._id}`)}
                        className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 font-bold text-xs cursor-pointer"
                      >
                        {transit}
                      </button>
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate(`${isAdmin ? '/admin' : '/employee'}/stock/sales?productId=${product._id}`)}
                        title="Delivered / Completed Orders"
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs cursor-pointer"
                      >
                        {delivered}
                      </button>
                    </td>
                    <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setHistoryTab('units');
                          setHistoryProduct(product);
                        }}
                        title="Stove Units & Stock History"
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors inline-flex items-center cursor-pointer"
                      >
                        <History size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(product)}
                        title="Edit Product"
                        className="p-2 text-slate-500 hover:text-primary hover:bg-blue-50 rounded-lg transition-colors inline-flex items-center cursor-pointer"
                      >
                        <Edit2 size={16}/>
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDelete(product._id, product.name)}
                          title="Delete Product"
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors inline-flex items-center cursor-pointer"
                        >
                          <Trash2 size={16}/>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!loading && filteredProducts.length === 0 && (
                <tr>
                  <td colSpan="7" className="p-12 text-center text-slate-500">
                    <Package size={36} className="mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-700">No products found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {searchQuery ? 'Try clearing your search query or changing filters' : 'Add products to start tracking inventory'}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};

export default ProductManagement;
