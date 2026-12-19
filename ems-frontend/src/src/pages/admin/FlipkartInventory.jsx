import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { 
  Package, Search, Download, Printer, Plus, Edit2, Trash2,
  AlertTriangle, CheckCircle, RefreshCw, Layers, Table, 
  Image as ImageIcon, X, Loader2, Save,
  Building, ChevronRight, FileSpreadsheet, Eye, Filter,
  ShoppingCart, Users, Store, Globe, ArrowRight, ArrowLeft,
  Monitor, Mouse, HardDrive, Flame, Check, HelpCircle,
  Laptop, Fan, Armchair, Cpu, Tag, MapPin, ShieldCheck,
  Boxes, PackageSearch, FileText, CheckCircle2, TrendingUp
} from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { socket } from '../../services/socket';
import { useCompany } from '../../store/CompanyContext';
import useAuthStore from '../../store/authStore';
import html2canvas from 'html2canvas-pro';
import jsPDF from 'jspdf';

const getBackendBaseUrl = () => {
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5004';
  }
  return import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5004';
};
const backendUrl = getBackendBaseUrl();

// Universal fallback date helper to guarantee date is always defined safely everywhere
export const getTodayFormatted = () => {
  try {
    return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};
export const todayFormatted = getTodayFormatted();

const FlipkartInventory = () => {
  const { user } = useAuthStore();
  const canManage = Boolean(user && (user.role?.toLowerCase() === 'admin' || user.role?.toLowerCase().includes('inventory')));
  const { selectedCompany } = useCompany();
  const params = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Primary Workspace View: 'stoves' (Commercial Multichannel) vs 'office' (Internal Office Hardware & Assets)
  const [activeMainTab, setActiveMainTab] = useState('stoves'); // 'stoves' or 'office'

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all, shortage, sufficient, no-demand
  const [activeChannelView, setActiveChannelView] = useState('all'); // 'all', 'flipkart', 'amazon', 'marketing'
  
  // Edit Modal State & Stepper for Stoves
  const [editProduct, setEditProduct] = useState(null);
  const [activeStep, setActiveStep] = useState(1); // 1: Warehouse Stock, 2: Flipkart, 3: Amazon, 4: Marketing, 5: Review
  const [editModeView, setEditModeView] = useState('stepper'); // 'stepper' or 'all'
  const [savingEdit, setSavingEdit] = useState(false);
  const [showSelectProductModal, setShowSelectProductModal] = useState(false);

  // Office Asset Edit Modal State
  const [editOfficeAsset, setEditOfficeAsset] = useState(null);
  const [officeAssetForm, setOfficeAssetForm] = useState({
    name: '',
    brand: '',
    barcode: '',
    officeQty: 1,
    officeLocation: '',
    condition: 'Working (In Use)',
    category: '',
    notes: ''
  });

  const [editFormData, setEditFormData] = useState({
    warehouseStock: 0,
    flipkartTsmg: 0,
    flipkartTheSmGroups: 0,
    flipkartSriTech: 0,
    amazonTsmg: 0,
    amazonTheSmGroups: 0,
    amazonSriTech: 0,
    marketingDemand: 0,
    notes: ''
  });

  // Image Preview Zoom
  const [previewImage, setPreviewImage] = useState(null);

  // Landscape Document Manifest Modal State & Auto-incrementing Doc No (Database-backed)
  const [showDocModal, setShowDocModal] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [savedManifests, setSavedManifests] = useState([]);
  const [loadingManifests, setLoadingManifests] = useState(false);
  const [docSequence, setDocSequence] = useState(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('tsmg_manifest_doc_seq') : null;
    return saved ? parseInt(saved, 10) : 1;
  });
  const docNumber = `TSMG-MS-STOKES-${String(docSequence).padStart(3, '0')}`;
  const printableDocRef = useRef(null);
  const printableSingleDocRef = useRef(null);
  const [manifestViewMode, setManifestViewMode] = useState('overall'); // 'overall' | 'single'
  const socketDebounceRef = useRef(null);

  const fetchSavedManifests = async () => {
    try {
      setLoadingManifests(true);
      const res = await api.get('/products/manifests');
      if (res.data && res.data.data) {
        setSavedManifests(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load saved manifests:', err);
    } finally {
      setLoadingManifests(false);
    }
  };

  const handleDeleteSavedManifest = async (id, docNo) => {
    if (!window.confirm(`Are you sure you want to delete saved manifest "${docNo}" from server database?`)) return;
    try {
      await api.delete(`/products/manifests/${id}`);
      setSavedManifests(prev => prev.filter(m => m._id !== id));
      toast.success(`Manifest ${docNo} deleted from database`);
    } catch {
      toast.error('Failed to delete manifest');
    }
  };

  const handleResetAllManifests = async () => {
    if (!window.confirm("Are you sure you want to RESET all saved dispatch manifests and reset the document sequence back to TSMG-MS-STOKES-001? This will permanently delete all manifest history from the database.")) {
      return;
    }
    try {
      setLoadingManifests(true);
      await api.delete('/products/manifests-reset');
      setSavedManifests([]);
      setDocSequence(1);
      localStorage.setItem('tsmg_manifest_doc_seq', '1');
      toast.success('All saved manifests and document sequence reset to 1 successfully!');
    } catch (err) {
      // Fallback: delete individually and reset sequence
      try {
        if (savedManifests.length > 0) {
          await Promise.all(savedManifests.map(m => api.delete(`/products/manifests/${m._id}`)));
        }
        await api.put('/products/manifest-sequence', { sequence: 1 });
      } catch (fallbackErr) {
        console.warn('Fallback error:', fallbackErr);
      }
      setSavedManifests([]);
      setDocSequence(1);
      localStorage.setItem('tsmg_manifest_doc_seq', '1');
      toast.success('Saved manifests cleared and document number reset to TSMG-MS-STOKES-001!');
    } finally {
      setLoadingManifests(false);
    }
  };

  // Fetch Manifest sequence from database server storage
  const fetchManifestSequence = async () => {
    try {
      const res = await api.get('/products/manifest-sequence');
      if (res.data && res.data.sequence) {
        setDocSequence(Number(res.data.sequence));
        localStorage.setItem('tsmg_manifest_doc_seq', String(res.data.sequence));
      }
    } catch {
      // Keep existing sequence from state/localStorage
    }
  };

  // Fetch Products (silent = true prevents spinner flash on socket updates to stop auto-refresh looping)
  const fetchProducts = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const compId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : null;
      const url = compId ? `/products?companyId=${compId}` : '/products';
      const res = await api.get(url);
      let items = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.products) ? res.data.products : []);
      // Fallback: If company filter yielded 0 products, load all inventory so table is never empty
      if (items.length === 0 && compId) {
        try {
          const fallbackRes = await api.get('/products');
          const fbItems = Array.isArray(fallbackRes.data)
            ? fallbackRes.data
            : (Array.isArray(fallbackRes.data?.products) ? fallbackRes.data.products : []);
          if (fbItems.length > 0) {
            items = fbItems;
          }
        } catch {
          // silent fallback
        }
      }
      setProducts(items);
    } catch (err) {
      if (!silent) toast.error(err.response?.data?.message || 'Failed to load inventory');
    } finally {
      if (!silent) setLoading(false);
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

  // Delete product action for inventory managers and admins
  const handleDeleteProduct = async (product) => {
    if (!product?._id) return;
    const confirmMsg = `Are you sure you want to permanently delete "${product.name}"? This action cannot be undone.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      await api.delete(`/products/${product._id}`);
      toast.success(`Deleted product "${product.name}"`);
      setProducts(prev => prev.filter(p => p._id !== product._id));
      if (editProduct && editProduct._id === product._id) {
        handleCloseEdit();
      }
      if (editOfficeAsset && editOfficeAsset._id === product._id) {
        setEditOfficeAsset(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete product');
    }
  };

  const selectedCompanyId = (selectedCompany && selectedCompany !== 'all' && selectedCompany._id !== 'all' && selectedCompany.id !== 'all') ? (selectedCompany._id || selectedCompany.id) : 'all';

  useEffect(() => {
    fetchProducts(false);
    fetchCategories();
    fetchManifestSequence();
    fetchSavedManifests();

    // Debounced silent background socket listener - eliminates rapid auto-refresh loops
    const handleUpdate = () => {
      if (socketDebounceRef.current) clearTimeout(socketDebounceRef.current);
      socketDebounceRef.current = setTimeout(() => {
        fetchProducts(true); // silent background fetch, zero UI flicker!
      }, 700);
    };

    const handleSeqUpdate = (data) => {
      if (data && data.sequence) {
        setDocSequence(Number(data.sequence));
        localStorage.setItem('tsmg_manifest_doc_seq', String(data.sequence));
      }
    };

    const handleManifestChange = () => {
      fetchSavedManifests();
    };

    const handleManifestsReset = () => {
      setSavedManifests([]);
      setDocSequence(1);
      localStorage.setItem('tsmg_manifest_doc_seq', '1');
    };

    socket.on('manifestCreated', handleManifestChange);
    socket.on('manifestDeleted', handleManifestChange);
    socket.on('manifestsReset', handleManifestsReset);

    socket.on('productCreated', handleUpdate);
    socket.on('productUpdated', handleUpdate);
    socket.on('productDeleted', handleUpdate);
    socket.on('stockUpdated', handleUpdate);
    socket.on('flipkartStockUpdated', handleUpdate);
    socket.on('manifestSequenceUpdated', handleSeqUpdate);

    return () => {
      if (socketDebounceRef.current) clearTimeout(socketDebounceRef.current);
      socket.off('productCreated', handleUpdate);
      socket.off('productUpdated', handleUpdate);
      socket.off('productDeleted', handleUpdate);
      socket.off('stockUpdated', handleUpdate);
      socket.off('flipkartStockUpdated', handleUpdate);
      socket.off('manifestSequenceUpdated', handleSeqUpdate);
      socket.off('manifestCreated', handleManifestChange);
      socket.off('manifestDeleted', handleManifestChange);
      socket.off('manifestsReset', handleManifestsReset);
    };
  }, [selectedCompanyId]);

  // Compute Processed Products
  const processedProducts = useMemo(() => {
    return products.map(p => {
      const ware = Number(p.warehouseStock ?? p.stock ?? 0);

      // Flipkart demand
      const fTsmg = Number(p.flipkartDemand?.tsmg ?? 0);
      const fSm = Number(p.flipkartDemand?.theSmGroups ?? 0);
      const fSri = Number(p.flipkartDemand?.sriTech ?? 0);
      const flipkartTotal = fTsmg + fSm + fSri;

      // Amazon demand
      const aTsmg = Number(p.amazonDemand?.tsmg ?? 0);
      const aSm = Number(p.amazonDemand?.theSmGroups ?? 0);
      const aSri = Number(p.amazonDemand?.sriTech ?? 0);
      const amazonTotal = aTsmg + aSm + aSri;

      // Marketing Teams demand
      const marketingTotal = Number(p.marketingDemand ?? 0);

      // Combined All-In-One Demand
      const grandTotalDemand = flipkartTotal + amazonTotal + marketingTotal;
      const required = Math.max(0, grandTotalDemand - ware);
      const surplus = Math.max(0, ware - grandTotalDemand);

      let status = 'no-demand';
      if (grandTotalDemand > 0) {
        status = required > 0 ? 'shortage' : 'sufficient';
      } else if (ware === 0) {
        status = 'out-of-stock';
      }

      // Robust classification: Commercial Goods (Stoves & Saleable Products) vs Office Equipment
      const code = (p.barcode || '').toUpperCase();
      const catName = (p.category?.name || '').toLowerCase();
      const prodName = (p.name || '').toLowerCase();
      
      const isOfficeAsset = code.startsWith('OFF-') || 
        p.itemType === 'office_asset' || 
        catName.includes('office') || 
        catName.includes('asset') || 
        /laptop|monitor|printer|chair|mouse|keyboard|desktop|wall fan|ceiling fan/i.test(prodName);
      
      const isStove = !isOfficeAsset;

      return {
        ...p,
        isCommercialStove: isStove,
        isOfficeAsset: isOfficeAsset,
        computedWare: ware,
        computedFTsmg: fTsmg,
        computedFSm: fSm,
        computedFSri: fSri,
        computedFlipkartTotal: flipkartTotal,
        computedATsmg: aTsmg,
        computedASm: aSm,
        computedASri: aSri,
        computedAmazonTotal: amazonTotal,
        computedMarketingTotal: marketingTotal,
        computedGrandTotalDemand: grandTotalDemand,
        computedRequired: required,
        computedSurplus: surplus,
        computedStatus: status
      };
    });
  }, [products]);

  // Dedicated URL params handling for /edit, /edit/:id
  useEffect(() => {
    const isEditRoute = location.pathname.endsWith('/edit') || location.pathname.includes('/edit/');
    const editId = params.id || searchParams.get('edit');

    if (editId) {
      if (processedProducts.length > 0) {
        const target = processedProducts.find(p => p._id === editId || p.barcode === editId);
        if (target) {
          handleOpenEdit(target, false);
          setShowSelectProductModal(false);
          return;
        }
      }

      if (!editProduct || editProduct._id !== editId) {
        api.get(`/products/${editId}`)
          .then(res => {
            if (res.data) {
              handleOpenEdit(res.data, false);
              setShowSelectProductModal(false);
            }
          })
          .catch(() => {
            setShowSelectProductModal(true);
          });
      }
    } else if (isEditRoute && !editProduct) {
      setShowSelectProductModal(true);
    }
  }, [params.id, searchParams, location.pathname, processedProducts]);

  // Canonical stove model order: M1, M4, M5, M7, M10
  const getStoveModelOrder = (barcode = '') => {
    const match = (barcode || '').match(/RS-M(\d+)/i);
    return match ? parseInt(match[1], 10) : 999;
  };

  // ==============================================================
  // 1. COMMERCIAL ROCKET STOVES (ONLY THE 5 COMMERCIAL STOVES)
  // ==============================================================
  const stoveProducts = useMemo(() => {
    return processedProducts
      .filter(p => p.isCommercialStove)
      .sort((a, b) => getStoveModelOrder(a.barcode) - getStoveModelOrder(b.barcode));
  }, [processedProducts]);

  // Paginated Stoves for Manifest: First page strictly has 8 products, subsequent pages have 8 products
  const stovePages = useMemo(() => {
    if (!stoveProducts || stoveProducts.length === 0) return [[]];
    const pages = [];
    pages.push(stoveProducts.slice(0, 8));
    for (let i = 8; i < stoveProducts.length; i += 8) {
      pages.push(stoveProducts.slice(i, i + 8));
    }
    return pages;
  }, [stoveProducts]);

  // Selected Stoves for Single-Product Manifest Pages / Custom Export
  const [selectedStoveIds, setSelectedStoveIds] = useState([]);

  useEffect(() => {
    if (stoveProducts.length > 0) {
      setSelectedStoveIds(prev => {
        if (prev.length === 0) return stoveProducts.map(p => p._id);
        const validIds = stoveProducts.map(p => p._id);
        const filtered = prev.filter(id => validIds.includes(id));
        return filtered.length > 0 ? filtered : validIds;
      });
    }
  }, [stoveProducts]);

  const singleProductsToRender = useMemo(() => {
    return stoveProducts.filter(p => selectedStoveIds.includes(p._id));
  }, [stoveProducts, selectedStoveIds]);

  const toggleSelectStove = (id) => {
    setSelectedStoveIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllStoves = () => {
    setSelectedStoveIds(stoveProducts.map(p => p._id));
  };

  const handleDeselectAllStoves = () => {
    setSelectedStoveIds([]);
  };

  const filteredStoves = useMemo(() => {
    return stoveProducts.filter(p => {
      const matchesSearch = 
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.barcode && p.barcode.toLowerCase().includes(searchQuery.toLowerCase()));

      let matchesStatus = true;
      if (statusFilter === 'shortage') matchesStatus = p.computedRequired > 0;
      else if (statusFilter === 'sufficient') matchesStatus = p.computedGrandTotalDemand > 0 && p.computedRequired === 0;

      return matchesSearch && matchesStatus;
    });
  }, [stoveProducts, searchQuery, statusFilter]);

  // Commercial Stoves Statistics
  const stoveStats = useMemo(() => {
    let totalWare = 0;
    let totalFlipkart = 0;
    let totalAmazon = 0;
    let totalMarketing = 0;
    let totalDemand = 0;
    let totalRequired = 0;
    let shortageCount = 0;

    stoveProducts.forEach(p => {
      totalWare += p.computedWare;
      totalFlipkart += p.computedFlipkartTotal;
      totalAmazon += p.computedAmazonTotal;
      totalMarketing += p.computedMarketingTotal;
      totalDemand += p.computedGrandTotalDemand;
      totalRequired += p.computedRequired;
      if (p.computedRequired > 0) shortageCount++;
    });

    return {
      totalWare,
      totalFlipkart,
      totalAmazon,
      totalMarketing,
      totalDemand,
      totalRequired,
      shortageCount,
      count: stoveProducts.length
    };
  }, [stoveProducts]);

  // ==============================================================
  // 2. INTERNAL OFFICE ASSETS (OFFICES PURPOSE ONLY — NOT FLIPKART/AMAZON)
  // User: "in office have a lenvo 3, toshiba 3, lenvo Monitors 5 like this and mouses , chairs , fans ...."
  // ==============================================================
  const officeAssetProducts = useMemo(() => {
    return processedProducts.filter(p => p.isOfficeAsset).sort((a, b) => {
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [processedProducts]);

  const filteredOfficeAssets = useMemo(() => {
    return officeAssetProducts.filter(p => {
      return (
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.barcode && p.barcode.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.officeLocation && p.officeLocation.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.category?.name && p.category.name.toLowerCase().includes(searchQuery.toLowerCase()))
      );
    });
  }, [officeAssetProducts, searchQuery]);

  const officeStats = useMemo(() => {
    let totalUnits = 0;
    let laptopsCount = 0;
    let monitorsCount = 0;
    let peripheralsCount = 0;
    let furnitureCount = 0;

    officeAssetProducts.forEach(p => {
      const q = Number(p.officeQty ?? p.warehouseStock ?? p.stock ?? 0);
      totalUnits += q;
      const n = (p.name + ' ' + (p.category?.name || '')).toLowerCase();
      if (n.includes('lenovo') && n.includes('laptop')) laptopsCount += q;
      else if (n.includes('toshiba')) laptopsCount += q;
      else if (n.includes('monitor')) monitorsCount += q;
      else if (n.includes('mouse') || n.includes('keyboard')) peripheralsCount += q;
      else if (n.includes('chair') || n.includes('fan')) furnitureCount += q;
    });

    return {
      totalUnits,
      laptopsCount,
      monitorsCount,
      peripheralsCount,
      furnitureCount,
      count: officeAssetProducts.length
    };
  }, [officeAssetProducts]);

  // ==============================================================
  // ACTIONS & HANDLERS
  // ==============================================================
  const handleOpenEdit = (product, updateUrl = true) => {
    if (product.isOfficeAsset) {
      handleOpenEditOfficeAsset(product);
      return;
    }
    setEditProduct(product);
    setActiveStep(1);
    setEditFormData({
      warehouseStock: product.computedWare ?? product.stock ?? 0,
      flipkartTsmg: product.computedFTsmg ?? 0,
      flipkartTheSmGroups: product.computedFSm ?? 0,
      flipkartSriTech: product.computedFSri ?? 0,
      amazonTsmg: product.computedATsmg ?? 0,
      amazonTheSmGroups: product.computedASm ?? 0,
      amazonSriTech: product.computedASri ?? 0,
      marketingDemand: product.computedMarketingTotal ?? 0,
      notes: product.notes || ''
    });

    if (updateUrl) {
      const base = location.pathname.includes('/admin') 
        ? '/admin/inventory-management' 
        : location.pathname.includes('/staff') 
          ? '/staff/inventory-management' 
          : '/inventory/inventory-management';
      navigate(`${base}/edit/${product._id}`, { replace: true });
    }
  };

  const handleCloseEdit = () => {
    setEditProduct(null);
    setShowSelectProductModal(false);
    const base = location.pathname.includes('/admin') 
      ? '/admin/inventory-management' 
      : location.pathname.includes('/staff') 
        ? '/staff/inventory-management' 
        : '/inventory/inventory-management';
    navigate(base, { replace: true });
  };

  // Save Commercial Stove Edit
  const handleSaveEdit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editProduct) return;

    try {
      setSavingEdit(true);
      const payload = {
        warehouseStock: Number(editFormData.warehouseStock) || 0,
        flipkartDemand: {
          tsmg: Number(editFormData.flipkartTsmg) || 0,
          theSmGroups: Number(editFormData.flipkartTheSmGroups) || 0,
          sriTech: Number(editFormData.flipkartSriTech) || 0
        },
        amazonDemand: {
          tsmg: Number(editFormData.amazonTsmg) || 0,
          theSmGroups: Number(editFormData.amazonTheSmGroups) || 0,
          sriTech: Number(editFormData.amazonSriTech) || 0
        },
        marketingDemand: Number(editFormData.marketingDemand) || 0,
        notes: editFormData.notes
      };

      const res = await api.put(`/products/${editProduct._id}/flipkart-demand`, payload);
      if (res.data) {
        setProducts(prev => prev.map(p => p._id === editProduct._id ? { ...p, ...res.data } : p));
      }
      toast.success(`Updated demand & stock for ${editProduct.name}`);
      handleCloseEdit();
      fetchProducts(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update stock');
    } finally {
      setSavingEdit(false);
    }
  };

  // Quick Adjustment for Stoves
  const handleQuickAdjustWare = async (product, delta) => {
    const currentWare = Number(product.warehouseStock ?? product.stock ?? product.computedWare ?? 0);
    const newStock = Math.max(0, currentWare + delta);
    
    // Immediate UI feedback (optimistic update)
    setProducts(prev => prev.map(p => p._id === product._id ? { ...p, warehouseStock: newStock, stock: newStock } : p));
    
    try {
      const res = await api.put(`/products/${product._id}/flipkart-demand`, {
        warehouseStock: newStock
      });
      if (res.data) {
        setProducts(prev => prev.map(p => p._id === product._id ? { ...p, ...res.data } : p));
      }
    } catch (err) {
      // Revert if API failed
      setProducts(prev => prev.map(p => p._id === product._id ? { ...p, warehouseStock: currentWare, stock: currentWare } : p));
      toast.error(err.response?.data?.message || 'Failed to update stock');
    }
  };

  // Quick Adjustment for Office Asset Quantity
  const handleQuickAdjustOfficeQty = async (asset, delta) => {
    const currentQ = Number(asset.officeQty ?? asset.warehouseStock ?? 0);
    const newQ = Math.max(0, currentQ + delta);
    
    // Immediate UI feedback (optimistic update)
    setProducts(prev => prev.map(p => p._id === asset._id ? { ...p, officeQty: newQ, warehouseStock: newQ, stock: newQ } : p));

    try {
      const res = await api.put(`/products/${asset._id}/flipkart-demand`, {
        officeQty: newQ,
        warehouseStock: newQ
      });
      if (res.data) {
        setProducts(prev => prev.map(p => p._id === asset._id ? { ...p, ...res.data } : p));
      }
      toast.success(`Updated ${asset.name} count to ${newQ}`);
    } catch (err) {
      // Revert if API failed
      setProducts(prev => prev.map(p => p._id === asset._id ? { ...p, officeQty: currentQ, warehouseStock: currentQ, stock: currentQ } : p));
      toast.error(err.response?.data?.message || 'Failed to update office quantity');
    }
  };

  // Open Edit Office Asset Modal
  const handleOpenEditOfficeAsset = (asset) => {
    setEditOfficeAsset(asset);
    setOfficeAssetForm({
      name: asset.name || '',
      brand: asset.brand || '',
      barcode: asset.barcode || '',
      officeQty: asset.officeQty ?? asset.warehouseStock ?? 0,
      officeLocation: asset.officeLocation || '',
      condition: asset.condition || 'Working (In Use)',
      category: asset.category?._id || asset.category || '',
      notes: asset.description || asset.notes || ''
    });
  };

  // Save Office Asset Details
  const handleSaveOfficeAsset = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editOfficeAsset) return;

    try {
      setSavingEdit(true);
      const payload = {
        name: officeAssetForm.name,
        brand: officeAssetForm.brand,
        officeQty: Number(officeAssetForm.officeQty) || 0,
        warehouseStock: Number(officeAssetForm.officeQty) || 0,
        officeLocation: officeAssetForm.officeLocation,
        condition: officeAssetForm.condition,
        description: officeAssetForm.notes,
        itemType: 'office_asset',
        flipkartDemand: { tsmg: 0, theSmGroups: 0, sriTech: 0 },
        amazonDemand: { tsmg: 0, theSmGroups: 0, sriTech: 0 },
        marketingDemand: 0
      };

      const res = await api.put(`/products/${editOfficeAsset._id}/flipkart-demand`, payload);
      if (res.data) {
        setProducts(prev => prev.map(p => p._id === editOfficeAsset._id ? { ...p, ...res.data } : p));
      }
      toast.success(`Updated office asset ${officeAssetForm.name}`);
      setEditOfficeAsset(null);
      fetchProducts(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update office asset');
    } finally {
      setSavingEdit(false);
    }
  };

  // Export Commercial Stoves to CSV (Excel-Compatible, Selection-Aware & Logical Totals)
  const handleExportStovesCSV = () => {
    const listToExport = (manifestViewMode === 'single' && selectedStoveIds.length > 0)
      ? stoveProducts.filter(p => selectedStoveIds.includes(p._id))
      : stoveProducts;

    if (listToExport.length === 0) {
      toast.error('No stove products selected to export');
      return;
    }

    const headers = [
      'Document Ref No',
      'Rocket Stove Model',
      'SKU / Barcode',
      'Warehouse Stock',
      'Flipkart - TSMG Demand',
      'Flipkart - The SM Groups Demand',
      'Flipkart - Sri Tech Demand',
      'Total Flipkart Demand',
      'Amazon - TSMG Demand',
      'Amazon - The SM Groups Demand',
      'Amazon - Sri Tech Demand',
      'Total Amazon Demand',
      'Marketing Teams Demand',
      'Grand Total Demand',
      'Required Shortfall (Pcs)',
      'Surplus Units',
      'Stock Status'
    ];

    const rows = listToExport.map(p => {
      const statusText = p.computedRequired > 0 
        ? `SHORTAGE (${p.computedRequired} Required)` 
        : 'SUFFICIENT';

      return [
        `"Doc - No : ${docNumber}"`,
        `"${p.name.replace(/"/g, '""')}"`,
        `"${p.barcode || 'N/A'}"`,
        p.computedWare,
        p.computedFTsmg,
        p.computedFSm,
        p.computedFSri,
        p.computedFlipkartTotal,
        p.computedATsmg,
        p.computedASm,
        p.computedASri,
        p.computedAmazonTotal,
        p.computedMarketingTotal,
        p.computedGrandTotalDemand,
        p.computedRequired,
        p.computedSurplus,
        `"${statusText}"`
      ].join(',');
    });

    // Summary Totals Row for clean Excel reconciliation
    const totalWare = listToExport.reduce((acc, p) => acc + (p.computedWare || 0), 0);
    const totalFTsmg = listToExport.reduce((acc, p) => acc + (p.computedFTsmg || 0), 0);
    const totalFSm = listToExport.reduce((acc, p) => acc + (p.computedFSm || 0), 0);
    const totalFSri = listToExport.reduce((acc, p) => acc + (p.computedFSri || 0), 0);
    const totalFK = listToExport.reduce((acc, p) => acc + (p.computedFlipkartTotal || 0), 0);
    const totalATsmg = listToExport.reduce((acc, p) => acc + (p.computedATsmg || 0), 0);
    const totalASm = listToExport.reduce((acc, p) => acc + (p.computedASm || 0), 0);
    const totalASri = listToExport.reduce((acc, p) => acc + (p.computedASri || 0), 0);
    const totalAZ = listToExport.reduce((acc, p) => acc + (p.computedAmazonTotal || 0), 0);
    const totalMkt = listToExport.reduce((acc, p) => acc + (p.computedMarketingTotal || 0), 0);
    const totalDemand = listToExport.reduce((acc, p) => acc + (p.computedGrandTotalDemand || 0), 0);
    const totalReq = listToExport.reduce((acc, p) => acc + (p.computedRequired || 0), 0);
    const totalSurplus = listToExport.reduce((acc, p) => acc + (p.computedSurplus || 0), 0);

    const totalsRow = [
      `"TOTALS (${listToExport.length} Models)"`,
      '""',
      '""',
      totalWare,
      totalFTsmg,
      totalFSm,
      totalFSri,
      totalFK,
      totalATsmg,
      totalASm,
      totalASri,
      totalAZ,
      totalMkt,
      totalDemand,
      totalReq,
      totalSurplus,
      `"${totalReq > 0 ? `TOTAL SHORTAGE: ${totalReq} PCS` : 'ALL SUFFICIENT'}"`
    ].join(',');

    const csvContent = '\uFEFF' + [headers.join(','), ...rows, totalsRow].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    const modeSuffix = manifestViewMode === 'single' ? `Selected_${listToExport.length}Models` : 'Overall';
    link.href = url;
    link.setAttribute('download', `${docNumber}_Stoves_${modeSuffix}_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Stoves Excel/CSV downloaded successfully (${listToExport.length} models)!`);
  };

  // Export Office Hardware Assets to CSV
  const handleExportOfficeCSV = () => {
    if (officeAssetProducts.length === 0) {
      toast.error('No office assets to export');
      return;
    }

    const headers = [
      'Office Asset Name',
      'Brand',
      'Asset SKU / Tag',
      'Category',
      'Quantity in Office',
      'Office Location / Department',
      'Condition / Status',
      'Notes'
    ];

    const rows = officeAssetProducts.map(p => {
      return [
        `"${p.name.replace(/"/g, '""')}"`,
        `"${p.brand || 'N/A'}"`,
        `"${p.barcode || 'N/A'}"`,
        `"${p.category?.name || 'Office Equipment'}"`,
        p.officeQty ?? p.warehouseStock ?? 0,
        `"${p.officeLocation || 'Main Office'}"`,
        `"${p.condition || 'Working'}"`,
        `"${p.description || ''}"`
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    link.href = url;
    link.setAttribute('download', `SM_Groups_Office_Assets_Inventory_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Office Asset CSV downloaded successfully!');
  };

  // ==============================================================
  // LANDSCAPE (HORIZONTAL) PDF GENERATION FOR STOVES MANIFEST
  // Auto-increments Doc No on save and preserves formatting
  // ==============================================================
  const handleDownloadLandscapePDF = async () => {
    if (!printableDocRef.current) return;
    const currentDocToSave = docNumber;
    try {
      setIsExportingPdf(true);
      toast.loading(`Generating Landscape Manifest (${currentDocToSave})...`, { id: 'pdf-toast' });

      const element = printableDocRef.current;

      // Create an unconstrained off-screen clone with exact Landscape 1050px width
      const clone = element.cloneNode(true);
      clone.style.display = 'flex';
      clone.style.flexDirection = 'column';
      clone.style.position = 'fixed';
      clone.style.left = '0';
      clone.style.top = '0';
      clone.style.width = '1050px';
      clone.style.minWidth = '1050px';
      clone.style.maxWidth = '1050px';
      clone.style.height = 'auto';
      clone.style.maxHeight = 'none';
      clone.style.margin = '0';
      clone.style.padding = '0';
      clone.style.overflow = 'visible';
      clone.style.zIndex = '-99999';
      clone.style.opacity = '0';
      clone.style.pointerEvents = 'none';
      clone.style.backgroundColor = '#ffffff';
      document.body.appendChild(clone);

      // Pre-load all images inside clone
      const images = clone.querySelectorAll('img');
      await Promise.all(
        Array.from(images).map(img => {
          if (img.complete && img.naturalHeight !== 0) return Promise.resolve();
          return new Promise(resolve => {
            img.onload = resolve;
            img.onerror = () => {
              if (img.alt && img.alt.toLowerCase().includes('stove') && !img.src.includes('rocket_stove_m1.jpg')) {
                img.src = '/rocket_stove_m1.jpg';
              }
              resolve();
            };
          });
        })
      );

      await new Promise(r => setTimeout(r, 200));

      const pageElements = clone.querySelectorAll('.manifest-page');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const pdfWidth = 297;
      const pdfHeight = 210;

      for (let i = 0; i < pageElements.length; i++) {
        if (i > 0) {
          pdf.addPage('a4', 'landscape');
        }
        const pageEl = pageElements[i];
        const canvas = await html2canvas(pageEl, {
          scale: 3, // Ultra-sharp 300 DPI retina print resolution (lossless PNG)
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          x: 0,
          y: 0,
          width: 1050,
          height: 740,
          windowWidth: 1200,
          imageTimeout: 15000
        });

        // Use lossless PNG instead of JPEG to prevent text pixelation and artifacts
        const imgData = canvas.toDataURL('image/png');
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
      }

      document.body.removeChild(clone);

      // Save generated manifest record to server database
      try {
        const manifestPayload = {
          docNumber: currentDocToSave,
          reference: `MULTI-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-SHORT`,
          totalWare: stoveStats.totalWare,
          totalFlipkart: stoveStats.totalFlipkart,
          totalAmazon: stoveStats.totalAmazon,
          totalMarketing: stoveStats.totalMarketing,
          totalDemand: stoveStats.totalDemand,
          totalRequired: stoveStats.totalRequired,
          products: stoveProducts.map(p => ({
            name: p.name,
            barcode: p.barcode,
            ware: p.computedWare,
            flipkartTotal: p.computedFlipkartTotal,
            amazonTotal: p.computedAmazonTotal,
            marketingTotal: p.computedMarketingTotal,
            totalDemand: p.computedGrandTotalDemand,
            required: p.computedRequired,
            image: p.image
          }))
        };
        const saveRes = await api.post('/products/manifests', manifestPayload);
        if (saveRes.data && saveRes.data.manifest) {
          setSavedManifests(prev => [saveRes.data.manifest, ...prev]);
          if (saveRes.data.nextDocNumber) {
            setDocSequence(saveRes.data.nextSeq);
            localStorage.setItem('tsmg_manifest_doc_seq', String(saveRes.data.nextSeq));
          }
        }
      } catch (saveErr) {
        console.error('Failed to save manifest to database:', saveErr);
      }

      pdf.save(`${currentDocToSave}_${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success(`Manifest ${currentDocToSave} saved to database & PDF downloaded!`, { id: 'pdf-toast' });

      // Automatically increment Document sequence in server database (MongoDB)
      try {
        const incRes = await api.post('/products/manifest-sequence/increment');
        if (incRes.data && incRes.data.sequence) {
          setDocSequence(Number(incRes.data.sequence));
          localStorage.setItem('tsmg_manifest_doc_seq', String(incRes.data.sequence));
        }
      } catch (err) {
        console.warn('Server database sequence update error, using local fallback:', err);
        const nextSeq = docSequence + 1;
        setDocSequence(nextSeq);
        localStorage.setItem('tsmg_manifest_doc_seq', String(nextSeq));
      }
    } catch (err) {
      console.error('PDF generation error:', err);
      toast.error(`PDF error: ${err.message || 'Export failed'}. You can also use Print to Save as PDF.`, { id: 'pdf-toast' });
    } finally {
      setIsExportingPdf(false);
    }
  };

  
  // ==============================================================
  // SINGLE PRODUCT PER PAGE PDF GENERATION FOR STOVES MANIFEST
  // 1 Page per product with large image & professional breakdown
  // ==============================================================
  const handleDownloadSingleProductPDF = async () => {
    if (!printableSingleDocRef.current) return;
    if (singleProductsToRender.length === 0) {
      toast.error('Please select at least one stove product to download');
      return;
    }
    const currentDocToSave = docNumber;
    try {
      setIsExportingPdf(true);
      toast.loading(`Generating Single-Product Sheets (${singleProductsToRender.length} Stoves)...`, { id: 'pdf-toast' });

      const element = printableSingleDocRef.current;

      // Create an unconstrained off-screen clone with exact Landscape 1050px width
      const clone = element.cloneNode(true);
      
      // Clean up interactive controls that shouldn't appear in export
      clone.querySelectorAll('.manifest-no-print').forEach(el => el.remove());

      clone.style.display = 'flex';
      clone.style.flexDirection = 'column';
      clone.style.position = 'fixed';
      clone.style.left = '0';
      clone.style.top = '0';
      clone.style.width = '1050px';
      clone.style.minWidth = '1050px';
      clone.style.maxWidth = '1050px';
      clone.style.height = 'auto';
      clone.style.maxHeight = 'none';
      clone.style.margin = '0';
      clone.style.padding = '0';
      clone.style.overflow = 'visible';
      clone.style.zIndex = '-99999';
      clone.style.opacity = '0';
      clone.style.pointerEvents = 'none';
      clone.style.backgroundColor = '#ffffff';
      document.body.appendChild(clone);

      // Pre-load all images inside clone
      const images = clone.querySelectorAll('img');
      await Promise.all(
        Array.from(images).map(img => {
          if (img.complete && img.naturalHeight !== 0) return Promise.resolve();
          return new Promise(resolve => {
            img.onload = resolve;
            img.onerror = () => {
              if (img.alt && img.alt.toLowerCase().includes('stove') && !img.src.includes('rocket_stove_m1.jpg')) {
                img.src = '/rocket_stove_m1.jpg';
              }
              resolve();
            };
          });
        })
      );

      await new Promise(r => setTimeout(r, 200));

      const pageElements = clone.querySelectorAll('.single-manifest-page');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const pdfWidth = 297;
      const pdfHeight = 210;

      for (let i = 0; i < pageElements.length; i++) {
        if (i > 0) {
          pdf.addPage('a4', 'landscape');
        }
        const pageEl = pageElements[i];
        const canvas = await html2canvas(pageEl, {
          scale: 3, // Ultra-sharp 300 DPI retina print resolution (lossless PNG)
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          x: 0,
          y: 0,
          width: 1050,
          height: 740,
          windowWidth: 1200,
          imageTimeout: 15000
        });

        const imgData = canvas.toDataURL('image/png');
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
      }

      document.body.removeChild(clone);

      // Save generated manifest record to server database
      try {
        const manifestPayload = {
          docNumber: currentDocToSave,
          reference: `SINGLE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${singleProductsToRender.length}P`,
          totalWare: singleProductsToRender.reduce((a, b) => a + (b.computedWare || 0), 0),
          totalFlipkart: singleProductsToRender.reduce((a, b) => a + (b.computedFlipkartTotal || 0), 0),
          totalAmazon: singleProductsToRender.reduce((a, b) => a + (b.computedAmazonTotal || 0), 0),
          totalMarketing: singleProductsToRender.reduce((a, b) => a + (b.computedMarketingTotal || 0), 0),
          totalDemand: singleProductsToRender.reduce((a, b) => a + (b.computedGrandTotalDemand || 0), 0),
          totalRequired: singleProductsToRender.reduce((a, b) => a + (b.computedRequired || 0), 0),
          products: singleProductsToRender.map(p => ({
            name: p.name,
            barcode: p.barcode,
            ware: p.computedWare,
            flipkartTotal: p.computedFlipkartTotal,
            amazonTotal: p.computedAmazonTotal,
            marketingTotal: p.computedMarketingTotal,
            totalDemand: p.computedGrandTotalDemand,
            required: p.computedRequired,
            image: p.image
          }))
        };
        const saveRes = await api.post('/products/manifests', manifestPayload);
        if (saveRes.data && saveRes.data.manifest) {
          setSavedManifests(prev => [saveRes.data.manifest, ...prev]);
          if (saveRes.data.nextDocNumber) {
            setDocSequence(saveRes.data.nextSeq);
            localStorage.setItem('tsmg_manifest_doc_seq', String(saveRes.data.nextSeq));
          }
        }
      } catch (saveErr) {
        console.error('Failed to save single-product manifest to database:', saveErr);
      }

      pdf.save(`${currentDocToSave}_SingleProduct_${singleProductsToRender.length}_Stoves.pdf`);
      toast.success(`Single-Product Sheets (${singleProductsToRender.length} Stoves) saved & downloaded!`, { id: 'pdf-toast' });
    } catch (err) {
      console.error('PDF generation error:', err);
      toast.error(`PDF error: ${err.message || 'Export failed'}. Please try again.`, { id: 'pdf-toast' });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const getImageUrl = (img) => {
    if (!img) return '/rocket_stove_m1.jpg';
    if (img.startsWith('data:')) return img;
    const clean = img.replace(/^\/+/, '').replace(/^uploads\//, '');
    if (['rocket_stove_m1.jpg', 'office_monitor.jpg', 'wireless_mouse.jpg', 'bull-logo.png', 'logo.png', '1793337361204-1783419136012.png'].includes(clean)) {
      return `/${clean}`;
    }
    const base = getBackendBaseUrl();
    if (img.startsWith('http://') || img.startsWith('https://')) return img;
    if (img.startsWith('/uploads')) return `${base}${img}`;
    if (img.startsWith('uploads/')) return `${base}/${img}`;
    return `${base}/uploads/${clean}`;
  };

  // Helper category icon for office equipment
  const getAssetIcon = (assetName = '', catName = '') => {
    const s = (assetName + ' ' + catName).toLowerCase();
    if (s.includes('lenovo') || s.includes('toshiba') || s.includes('laptop') || s.includes('computer')) {
      return <Laptop size={18} className="text-blue-600" />;
    }
    if (s.includes('monitor') || s.includes('display')) {
      return <Monitor size={18} className="text-indigo-600" />;
    }
    if (s.includes('mouse') || s.includes('keyboard')) {
      return <Mouse size={18} className="text-purple-600" />;
    }
    if (s.includes('chair') || s.includes('furniture')) {
      return <Armchair size={18} className="text-amber-600" />;
    }
    if (s.includes('fan') || s.includes('cooling')) {
      return <Fan size={18} className="text-teal-600" />;
    }
    if (s.includes('printer') || s.includes('scanner')) {
      return <HardDrive size={18} className="text-slate-600" />;
    }
    return <Cpu size={18} className="text-slate-500" />;
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 max-w-7xl mx-auto print:m-0 print:p-0">
      
      {/* ============================================================== */}
      {/* TOP HEADER: Clean, Professional Unified Header Banner */}
      {/* ============================================================== */}
      <div className="print:hidden space-y-5">
        
        {/* Single-line sleek header container */}
        <div className="bg-white px-5 py-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#DC2C2B]" />
          <div className="flex flex-wrap items-center gap-3 pl-2">
            <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Boxes size={18} className="text-[#DC2C2B]" />
              <span>{activeMainTab === 'stoves' ? 'Commercial Stoves Multi-Channel Demand' : 'Internal Office Hardware & Assets'}</span>
            </h1>
            <span className="hidden sm:inline text-slate-300">•</span>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200/80 flex items-center gap-1.5">
              <span>TSMG • The SM Groups • Sri Tech</span>
            </span>
            <div className="flex items-center gap-2 pl-1">
              <img 
                src="/flipkart-original.svg" 
                alt="Flipkart" 
                className="h-5 w-auto object-contain" 
                onError={(e) => { e.target.src = '/flipkart.svg'; }} 
              />
              <img 
                src="/amazon-original.svg" 
                alt="Amazon" 
                className="h-4.5 w-auto object-contain" 
                onError={(e) => { e.target.src = '/amazon.svg'; }} 
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0">
            <button
              onClick={fetchProducts}
              className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border border-slate-200 shadow-2xs"
              title="Refresh inventory"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin text-primary' : 'text-slate-500'} />
              <span>Refresh</span>
            </button>

            {activeMainTab === 'stoves' ? (
              <>
                <button
                  onClick={handleExportStovesCSV}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
                >
                  <FileSpreadsheet size={14} />
                  <span>Download Stoves CSV</span>
                </button>

                <button
                  onClick={() => setShowDocModal(true)}
                  className="px-3.5 py-1.5 bg-primary hover:bg-blue-600 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
                >
                  <Printer size={14} />
                  <span>Landscape Manifest (Doc-No)</span>
                </button>
              </>
            ) : (
              <button
                onClick={handleExportOfficeCSV}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
              >
                <FileSpreadsheet size={14} />
                <span>Export Office Assets CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* ============================================================== */}
        {/* PRIMARY WORKSPACE TAB SWITCHER */}
        {/* Strictly separates: Commercial Stoves vs Office Purpose Items */}
        {/* ============================================================== */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center space-x-1.5 bg-slate-100/80 p-1 rounded-xl w-fit">
            <button
              onClick={() => setActiveMainTab('stoves')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                activeMainTab === 'stoves' 
                  ? 'bg-white text-orange-600 shadow-xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Flame size={15} className="text-orange-500" />
              <span>Commercial Stoves &amp; Demand</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${activeMainTab === 'stoves' ? 'bg-orange-100 text-orange-700' : 'bg-slate-200 text-slate-600'}`}>
                {stoveProducts.length}
              </span>
            </button>

            <button
              onClick={() => setActiveMainTab('office')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                activeMainTab === 'office' 
                  ? 'bg-white text-indigo-600 shadow-xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Laptop size={15} className="text-indigo-600" />
              <span>Office Assets &amp; Hardware</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${activeMainTab === 'office' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'}`}>
                {officeAssetProducts.length}
              </span>
            </button>
          </div>

          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-200 rounded-full text-[11px] font-semibold text-slate-600 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Multi-Channel Live Sync Active</span>
            </span>
          </div>
        </div>

        {/* ============================================================== */}
        {/* TAB 1 CONTENT: COMMERCIAL ROCKET STOVES (FLIPKART, AMAZON & MARKETING) */}
        {/* ============================================================== */}
        {activeMainTab === 'stoves' && (
          <div className="space-y-5">
            
            {/* 4 Stat Metric Cards for Stoves - Simple, Small, Suitable Containers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              
              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs hover:shadow-xs transition-all">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Warehouse Physical Stock</p>
                    <h3 className="text-2xl font-black text-slate-900 mt-1 font-mono">{stoveStats.totalWare} <span className="text-xs font-semibold text-slate-500 font-sans">pcs</span></h3>
                  </div>
                  <div className="p-2 bg-orange-50 text-orange-600 rounded-lg">
                    <Flame size={18} />
                  </div>
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center text-[11px] text-slate-500 font-medium">
                  <span>{stoveStats.count} Stove Models Registered</span>
                </div>
              </div>

              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs hover:shadow-xs transition-all">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Sales Demand</p>
                    <h3 className="text-2xl font-black text-blue-600 mt-1 font-mono">{stoveStats.totalDemand} <span className="text-xs font-semibold text-slate-500 font-sans">pcs</span></h3>
                  </div>
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                    <Layers size={18} />
                  </div>
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono font-medium">
                  <span className="text-slate-500">FK: <strong className="text-slate-800">{stoveStats.totalFlipkart}</strong></span>
                  <span className="text-slate-500">AZ: <strong className="text-slate-800">{stoveStats.totalAmazon}</strong></span>
                  <span className="text-slate-500">Mktg: <strong className="text-slate-800">{stoveStats.totalMarketing}</strong></span>
                </div>
              </div>

              <div className={`p-3.5 sm:p-4 rounded-xl border shadow-2xs hover:shadow-xs transition-all ${
                stoveStats.totalRequired > 0 
                  ? 'bg-rose-50/50 border-rose-200' 
                  : 'bg-emerald-50/50 border-emerald-200'
              }`}>
                <div className="flex justify-between items-start">
                  <div>
                    <p className={`text-[11px] font-bold uppercase tracking-wider ${
                      stoveStats.totalRequired > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}>Immediate Production Shortage</p>
                    <div className="flex items-baseline space-x-1.5 mt-1 font-mono">
                      <h3 className={`text-2xl font-black ${
                        stoveStats.totalRequired > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}>
                        {stoveStats.totalRequired}
                      </h3>
                      <span className="text-xs font-bold uppercase">pcs needed</span>
                    </div>
                  </div>
                  <div className={`p-2 rounded-lg ${
                    stoveStats.totalRequired > 0 ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-600'
                  }`}>
                    <AlertTriangle size={18} />
                  </div>
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px] font-semibold">
                  <span className={stoveStats.totalRequired > 0 ? 'text-rose-700 font-bold' : 'text-emerald-700'}>
                    {stoveStats.totalRequired > 0 ? '⚠️ Shortfall Detected' : '✅ Full Fulfillment Ready'}
                  </span>
                </div>
              </div>

              <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs hover:shadow-xs transition-all">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Official Manifest</p>
                    <h3 className="text-sm font-black text-slate-900 mt-1 font-mono tracking-tight">
                      {docNumber}
                    </h3>
                  </div>
                  <div className="p-2 bg-slate-100 text-slate-700 rounded-lg">
                    <FileText size={18} />
                  </div>
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 font-semibold">
                  <span>Layout: <strong className="text-primary font-bold">Landscape A4</strong></span>
                  <button 
                    onClick={() => setShowDocModal(true)}
                    className="text-primary hover:underline flex items-center gap-1 font-bold"
                  >
                    <span>View PDF</span>
                    <ChevronRight size={12} />
                  </button>
                </div>
              </div>

            </div>

            {/* Filter and Channel Selector Bar for Stoves */}
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center bg-slate-100/80 p-1 rounded-xl text-xs font-semibold text-slate-600">
                <button
                  onClick={() => setActiveChannelView('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeChannelView === 'all' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'hover:text-slate-900'
                  }`}
                >
                  <Layers size={14} />
                  <span>All Channels</span>
                </button>
                <button
                  onClick={() => setActiveChannelView('flipkart')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeChannelView === 'flipkart' ? 'bg-blue-600 text-white shadow-xs font-bold' : 'hover:text-blue-600'
                  }`}
                >
                  <Store size={14} />
                  <span>Flipkart ({stoveStats.totalFlipkart})</span>
                </button>
                <button
                  onClick={() => setActiveChannelView('amazon')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeChannelView === 'amazon' ? 'bg-amber-600 text-white shadow-xs font-bold' : 'hover:text-amber-600'
                  }`}
                >
                  <ShoppingCart size={14} />
                  <span>Amazon ({stoveStats.totalAmazon})</span>
                </button>
                <button
                  onClick={() => setActiveChannelView('marketing')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeChannelView === 'marketing' ? 'bg-emerald-600 text-white shadow-xs font-bold' : 'hover:text-emerald-600'
                  }`}
                >
                  <Users size={14} />
                  <span>Marketing ({stoveStats.totalMarketing})</span>
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <div className="relative w-full sm:w-64">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search model, SKU, barcode..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                <button
                  onClick={() => setStatusFilter(prev => prev === 'shortage' ? 'all' : 'shortage')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border shrink-0 ${
                    statusFilter === 'shortage' 
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs' 
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <AlertTriangle size={13} />
                  <span>Shortage Only ({stoveStats.shortageCount})</span>
                </button>
              </div>
            </div>

            {/* Stoves Multi-Channel Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-separate border-spacing-0" aria-label="Commercial Stoves Table">
                  <thead>
                    {/* Tier 1 Header */}
                    <tr className="bg-slate-100/90 text-slate-600 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                      <th className="sticky left-0 z-30 bg-slate-100 py-2.5 px-4 border-b border-r border-slate-200 min-w-[260px]">
                        Model Information
                      </th>
                      <th className="py-2.5 px-3 text-center border-b border-slate-200 bg-indigo-50/50 text-indigo-900 min-w-[120px]">
                        Physical Stock
                      </th>

                      {(activeChannelView === 'all' || activeChannelView === 'flipkart') && (
                        <th colSpan={4} className="py-2.5 px-3 text-center border-b border-l border-slate-200 bg-blue-50/70 text-blue-900">
                          <div className="flex items-center justify-center gap-2">
                            <img 
                              src="/flipkart-original.svg" 
                              alt="Flipkart" 
                              className="h-5 w-auto object-contain" 
                              onError={(e) => { e.target.src = '/flipkart.svg'; }} 
                            />
                            <span className="font-extrabold text-[11px] tracking-wide">Demand (3 Accounts)</span>
                          </div>
                        </th>
                      )}

                      {(activeChannelView === 'all' || activeChannelView === 'amazon') && (
                        <th colSpan={4} className="py-2.5 px-3 text-center border-b border-l border-slate-200 bg-amber-50/70 text-amber-900">
                          <div className="flex items-center justify-center gap-2">
                            <img 
                              src="/amazon-original.svg" 
                              alt="Amazon" 
                              className="h-4.5 w-auto object-contain" 
                              onError={(e) => { e.target.src = '/amazon.svg'; }} 
                            />
                            <span className="font-extrabold text-[11px] tracking-wide">Demand (3 Accounts)</span>
                          </div>
                        </th>
                      )}

                      {(activeChannelView === 'all' || activeChannelView === 'marketing') && (
                        <th className="py-2.5 px-3 text-center border-b border-l border-slate-200 bg-emerald-50/60 text-emerald-900 min-w-[100px]">
                          Direct Marketing
                        </th>
                      )}

                      <th className="py-2.5 px-3 text-center border-b border-l border-slate-200 bg-slate-100 text-slate-800 min-w-[105px]">
                        Total Demand
                      </th>
                      <th className="py-2.5 px-3 text-center border-b border-l border-slate-200 bg-rose-50/60 text-rose-900 min-w-[130px]">
                        Shortage Status
                      </th>
                      <th className="py-2.5 px-3 text-right border-b border-l border-slate-200 bg-slate-100 min-w-[90px]">
                        Action
                      </th>
                    </tr>

                    {/* Tier 2 Header */}
                    <tr className="bg-slate-50 text-slate-600 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200">
                      <th className="sticky left-0 z-30 bg-slate-50 py-2 px-4 border-b border-r border-slate-200">
                        Stove Model &amp; SKU
                      </th>
                      <th className="py-2 px-3 text-center border-b border-slate-200 bg-indigo-50/20 text-indigo-800">
                        In Warehouse
                      </th>

                      {(activeChannelView === 'all' || activeChannelView === 'flipkart') && (
                        <>
                          <th className="py-2 px-2 text-center border-b border-l border-slate-200 bg-sky-50/20 text-blue-800 min-w-[70px]">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <img src="/icon-tsmg.jpg" alt="TSMG" className="w-3.5 h-3.5 rounded-full object-contain" onError={(e) => { e.target.src = '/icon-tsmg.png'; }} />
                              <span>TSMG</span>
                            </div>
                          </th>
                          <th className="py-2 px-2 text-center border-b border-slate-200 bg-sky-50/20 text-blue-800 min-w-[70px]">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <img src="/bull-logo.png" alt="SM" className="h-3.5 w-auto object-contain" onError={(e) => { e.target.src = '/icon-sm.png'; }} />
                              <span>SM Grp</span>
                            </div>
                          </th>
                          <th className="py-2 px-2 text-center border-b border-slate-200 bg-sky-50/20 text-blue-800 min-w-[70px]">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <img src="/logo-sritech.png" alt="Sri" className="h-3.5 w-auto object-contain" />
                              <span>SriTech</span>
                            </div>
                          </th>
                          <th className="py-2 px-2.5 text-center border-b border-slate-200 bg-blue-100/50 font-black text-blue-950 min-w-[75px]">
                            FK Total
                          </th>
                        </>
                      )}

                      {(activeChannelView === 'all' || activeChannelView === 'amazon') && (
                        <>
                          <th className="py-2 px-2 text-center border-b border-l border-slate-200 bg-amber-50/20 text-amber-800 min-w-[70px]">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <img src="/icon-tsmg.jpg" alt="TSMG" className="w-3.5 h-3.5 rounded-full object-contain" onError={(e) => { e.target.src = '/icon-tsmg.png'; }} />
                              <span>TSMG</span>
                            </div>
                          </th>
                          <th className="py-2 px-2 text-center border-b border-slate-200 bg-amber-50/20 text-amber-800 min-w-[70px]">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <img src="/bull-logo.png" alt="SM" className="h-3.5 w-auto object-contain" onError={(e) => { e.target.src = '/icon-sm.png'; }} />
                              <span>SM Grp</span>
                            </div>
                          </th>
                          <th className="py-2 px-2 text-center border-b border-slate-200 bg-amber-50/20 text-amber-800 min-w-[70px]">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <img src="/logo-sritech.png" alt="Sri" className="h-3.5 w-auto object-contain" />
                              <span>SriTech</span>
                            </div>
                          </th>
                          <th className="py-2 px-2.5 text-center border-b border-slate-200 bg-amber-100/50 font-black text-amber-950 min-w-[75px]">
                            AZ Total
                          </th>
                        </>
                      )}

                      {(activeChannelView === 'all' || activeChannelView === 'marketing') && (
                        <th className="py-2 px-3 text-center border-b border-l border-slate-200 bg-emerald-50/20 text-emerald-800">
                          Orders
                        </th>
                      )}

                      <th className="py-2 px-3 text-center border-b border-l border-slate-200 bg-slate-50 font-extrabold text-slate-800">
                        All Channels
                      </th>
                      <th className="py-2 px-3 text-center border-b border-l border-slate-200 bg-rose-50/30 font-extrabold text-rose-800">
                        Shortfall
                      </th>
                      <th className="py-2 px-3 text-right border-b border-l border-slate-200 bg-slate-50">
                        Manage
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {loading ? (
                      <tr>
                        <td colSpan={15} className="py-16 text-center text-slate-400">
                          <Loader2 size={26} className="animate-spin text-primary mx-auto mb-2" />
                          <p className="font-semibold text-slate-600">Loading stove inventory...</p>
                        </td>
                      </tr>
                    ) : filteredStoves.length === 0 ? (
                      <tr>
                        <td colSpan={15} className="py-16 text-center bg-slate-50/30">
                          <div className="max-w-md mx-auto flex flex-col items-center">
                            <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 mb-3 shadow-2xs">
                              <PackageSearch size={24} className="text-slate-400" />
                            </div>
                            <h4 className="text-sm font-bold text-slate-800">No Stove Products Found</h4>
                            <p className="text-xs text-slate-500 mt-1">
                              {searchQuery ? `No models matching "${searchQuery}"` : "No stove inventory items available for this filter."}
                            </p>
                            {(searchQuery || statusFilter !== 'all') && (
                              <button
                                onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}
                                className="mt-3 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold shadow-2xs transition"
                              >
                                Clear Search &amp; Filters
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : filteredStoves.map((p, idx) => {
                      const isShortage = p.computedRequired > 0;
                      return (
                        <tr key={p._id} className={`hover:bg-slate-50/80 transition-colors ${isShortage ? 'bg-rose-50/15' : ''}`}>
                          <td className={`sticky left-0 z-20 ${isShortage ? 'bg-[#fffbfb]' : 'bg-white'} group-hover:bg-slate-50 py-3 px-4 border-b border-r border-slate-200 transition-colors`}>
                            <div className="flex items-center space-x-3">
                              <span className="w-5 text-slate-400 font-mono text-[11px] font-bold text-center shrink-0">{idx + 1}</span>
                              <div 
                                className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-white flex items-center justify-center flex-shrink-0 cursor-pointer shadow-2xs group relative"
                                onClick={() => p.image && setPreviewImage(getImageUrl(p.image))}
                              >
                                {p.image ? (
                                  <img 
                                    src={getImageUrl(p.image)} 
                                    alt={p.name} 
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform" 
                                    onError={(e) => { e.target.onerror = null; e.target.src = '/rocket_stove_m1.jpg'; }}
                                  />
                                ) : (
                                  <Flame size={18} className="text-orange-500" />
                                )}
                              </div>
                              <div className="min-w-0 pr-1">
                                <h4 className="font-bold text-slate-900 text-xs truncate max-w-[180px]" title={p.name}>{p.name}</h4>
                                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                  SKU: <strong className="text-slate-700">{p.barcode || 'N/A'}</strong>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Warehouse Physical Stock with Adjuster */}
                          <td className="py-3 px-3 text-center bg-indigo-50/20 border-b border-slate-100 font-bold">
                            <div className="inline-flex items-center space-x-1.5 bg-white border border-indigo-200 rounded-lg px-2 py-0.5 shadow-2xs">
                              <button
                                onClick={() => handleQuickAdjustWare(p, -1)}
                                disabled={p.computedWare <= 0}
                                className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-30 text-xs font-bold transition-all active:scale-95"
                                title="Decrease stock by 1"
                              >
                                -
                              </button>
                              <span className="text-xs font-black text-indigo-950 px-1 font-mono min-w-[24px] text-center">
                                {p.computedWare}
                              </span>
                              <button
                                onClick={() => handleQuickAdjustWare(p, 1)}
                                className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 text-xs font-bold transition-all active:scale-95"
                                title="Increase stock by 1"
                              >
                                +
                              </button>
                            </div>
                          </td>

                          {/* Flipkart Columns */}
                          {(activeChannelView === 'all' || activeChannelView === 'flipkart') && (
                            <>
                              <td className="py-3 px-2 text-center font-mono border-b border-l border-slate-100 text-slate-700">{p.computedFTsmg}</td>
                              <td className="py-3 px-2 text-center font-mono border-b border-slate-100 text-slate-700">{p.computedFSm}</td>
                              <td className="py-3 px-2 text-center font-mono border-b border-slate-100 text-slate-700">{p.computedFSri}</td>
                              <td className="py-3 px-2.5 text-center font-mono font-bold text-blue-900 bg-blue-50/30 border-b border-slate-100">{p.computedFlipkartTotal}</td>
                            </>
                          )}

                          {/* Amazon Columns */}
                          {(activeChannelView === 'all' || activeChannelView === 'amazon') && (
                            <>
                              <td className="py-3 px-2 text-center font-mono border-b border-l border-slate-100 text-slate-700">{p.computedATsmg}</td>
                              <td className="py-3 px-2 text-center font-mono border-b border-slate-100 text-slate-700">{p.computedASm}</td>
                              <td className="py-3 px-2 text-center font-mono border-b border-slate-100 text-slate-700">{p.computedASri}</td>
                              <td className="py-3 px-2.5 text-center font-mono font-bold text-amber-900 bg-amber-50/30 border-b border-slate-100">{p.computedAmazonTotal}</td>
                            </>
                          )}

                          {/* Marketing Column */}
                          {(activeChannelView === 'all' || activeChannelView === 'marketing') && (
                            <td className="py-3 px-3 text-center font-mono border-b border-l border-slate-100 bg-emerald-50/20 text-emerald-950 font-bold">
                              {p.computedMarketingTotal}
                            </td>
                          )}

                          {/* Total Demand */}
                          <td className="py-3 px-3 text-center font-mono font-black text-slate-900 bg-slate-50/50 border-b border-l border-slate-100">
                            {p.computedGrandTotalDemand}
                          </td>

                          {/* Required Stock Shortfall */}
                          <td className="py-3 px-3 text-center border-b border-l border-slate-100">
                            {isShortage ? (
                              <div className="inline-flex flex-col items-center">
                                <span className="px-2 py-0.5 bg-rose-600 text-white rounded-md text-[11px] font-black shadow-2xs flex items-center gap-1 animate-pulse">
                                  <AlertTriangle size={11} />
                                  <span>{p.computedRequired} Needed</span>
                                </span>
                                <span className="text-[10px] text-rose-600 font-bold mt-0.5 font-mono">
                                  Ware {p.computedWare} / Dem {p.computedGrandTotalDemand}
                                </span>
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-md text-[11px] font-bold inline-flex items-center gap-1">
                                <CheckCircle size={11} className="text-emerald-600" />
                                <span>Fulfilled ({p.computedSurplus > 0 ? `+${p.computedSurplus}` : '0'})</span>
                              </span>
                            )}
                          </td>

                          {/* Action Edit & Delete */}
                          <td className="py-3 px-3 text-right border-b border-l border-slate-100">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                onClick={() => handleOpenEdit(p)}
                                className="px-2.5 py-1 text-primary hover:bg-blue-50 rounded-lg font-bold transition-all inline-flex items-center gap-1 text-xs border border-blue-200 hover:border-blue-300 shadow-2xs"
                                title="Edit Demand & Stock"
                              >
                                <Edit2 size={12} />
                                <span>Edit</span>
                              </button>
                              {canManage && (
                                <button
                                  onClick={() => handleDeleteProduct(p)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all border border-slate-200 hover:border-red-200 shadow-2xs"
                                  title={`Delete ${p.name}`}
                                  aria-label={`Delete ${p.name}`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ============================================================== */}
            {/* SAVED MANIFESTS & DISPATCH HISTORY (SAVED BELOW INVENTORY MANAGEMENT) */}
            {/* ============================================================== */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden mt-6">
              <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shadow-2xs">
                    <FileText size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <span>Saved Dispatch Manifests &amp; History</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-50 text-orange-700 border border-orange-200">
                        {savedManifests.length} Saved in DB
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Every saved manifest is permanently recorded in the database with stock reconciliation snapshot.
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={fetchSavedManifests}
                    disabled={loadingManifests}
                    className="px-2.5 py-1.5 text-slate-500 hover:text-slate-800 hover:bg-white rounded-lg border border-slate-200 shadow-2xs transition-all disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5"
                    title="Refresh history from server"
                  >
                    <RefreshCw size={13} className={loadingManifests ? 'animate-spin' : ''} />
                    <span>Refresh</span>
                  </button>

                  {canManage && (
                    <button
                      onClick={handleResetAllManifests}
                      disabled={loadingManifests}
                      className="px-2.5 py-1.5 text-red-600 hover:bg-red-50 hover:border-red-300 rounded-lg border border-red-200 shadow-2xs transition-all disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1.5"
                      title="Clear all saved manifest records and reset sequence back to TSMG-MS-STOKES-001"
                    >
                      <Trash2 size={13} />
                      <span>Reset History</span>
                    </button>
                  )}
                </div>
              </div>

              {savedManifests.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <FileText size={32} className="mx-auto mb-2 text-slate-300 opacity-60" />
                  <p className="text-xs font-bold text-slate-600">No Manifests Saved in Database Yet</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Click <strong>"Manifest (Landscape PDF)"</strong> above and click <strong>"Save Landscape PDF"</strong> to save a new record here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                        <th className="py-3 px-4">Doc Number</th>
                        <th className="py-3 px-4">Date &amp; Time</th>
                        <th className="py-3 px-3 text-center">Stoves Count</th>
                        <th className="py-3 px-3 text-center">In Ware</th>
                        <th className="py-3 px-3 text-center text-blue-700">Flipkart</th>
                        <th className="py-3 px-3 text-center text-amber-700">Amazon</th>
                        <th className="py-3 px-3 text-center text-emerald-700">Marketing</th>
                        <th className="py-3 px-3 text-center font-black">Total Demand</th>
                        <th className="py-3 px-3 text-center text-rose-700">Required</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {savedManifests.map((m) => (
                        <tr key={m._id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">
                            <span className="px-2 py-1 bg-slate-100 border border-slate-200 rounded-md text-[11px]">
                              {m.docNumber}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                            {new Date(m.date || m.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-700">
                            {m.products?.length || 0} models
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-indigo-950 bg-indigo-50/30">
                            {m.totalWare || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-blue-900 bg-blue-50/30">
                            {m.totalFlipkart || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-amber-900 bg-amber-50/30">
                            {m.totalAmazon || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-emerald-900 bg-emerald-50/30">
                            {m.totalMarketing || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-black text-slate-900 bg-slate-50">
                            {m.totalDemand || 0}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {m.totalRequired > 0 ? (
                              <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-bold text-[10px]">
                                {m.totalRequired} pcs Needed
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded font-bold text-[10px]">
                                Fulfilled
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                onClick={() => {
                                  setShowDocModal(true);
                                }}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                                title="View Manifest Modal"
                              >
                                <Eye size={12} />
                                <span>View</span>
                              </button>
                              <button
                                onClick={() => handleDeleteSavedManifest(m._id, m.docNumber)}
                                className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                title="Delete saved record"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2 CONTENT: INTERNAL OFFICE HARDWARE & ASSETS (OFFICE PURPOSE ONLY) */}
        {/* Lenovo 3, Toshiba 3, Lenovo Monitors 5, Mice, Chairs, Fans... */}
        {/* ============================================================== */}
        {activeMainTab === 'office' && (
          <div className="space-y-5">
            
            {/* 4 Stat Metric Cards for Office Assets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Office Assets</p>
                    <h3 className="text-3xl font-black text-indigo-950 mt-1">{officeStats.totalUnits}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Units deployed in office for internal work</p>
                  </div>
                  <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
                    <Building size={22} />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500 font-semibold">
                  <span>{officeStats.count} equipment types registered</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Laptops &amp; Computers</p>
                    <h3 className="text-3xl font-black text-blue-600 mt-1">{officeStats.laptopsCount}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Lenovo (3) &amp; Toshiba (3) Laptops</p>
                  </div>
                  <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                    <Laptop size={22} />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-blue-700 font-semibold">
                  <span>Active staff laptops in admin &amp; tech bay</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Lenovo Monitors</p>
                    <h3 className="text-3xl font-black text-purple-600 mt-1">{officeStats.monitorsCount}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Desktop workstation screens</p>
                  </div>
                  <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                    <Monitor size={22} />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-purple-700 font-semibold">
                  <span>5 Lenovo 24&quot; IPS Displays active</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Chairs &amp; Cooling Fans</p>
                    <h3 className="text-3xl font-black text-teal-600 mt-1">{officeStats.furnitureCount}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Office chairs (15) &amp; Wall fans (6)</p>
                  </div>
                  <div className="p-3 bg-teal-50 text-teal-600 rounded-xl">
                    <Armchair size={22} />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-teal-700 font-semibold">
                  <span>Office floor furniture &amp; electrical</span>
                </div>
              </div>

            </div>

            {/* Office Assets Filter Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-96">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search office assets (Lenovo, Toshiba, Monitors, Chairs, Fans)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center space-x-2 text-xs font-semibold text-slate-600">
                <span className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-xl border border-indigo-200 font-bold flex items-center gap-1.5">
                  <ShieldCheck size={14} />
                  <span>Internal Asset Tracking Mode</span>
                </span>
              </div>
            </div>

            {/* Office Assets Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-separate border-spacing-0" aria-label="Office Assets Table">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 text-xs font-bold uppercase tracking-wider">
                      <th className="sticky left-0 z-30 bg-slate-50 border-b border-r border-slate-200 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.1)] py-3.5 px-4 min-w-[280px]">
                        <div className="flex items-center gap-2.5">
                          <span className="w-5 text-slate-400 font-mono text-[11px] font-bold text-center">#</span>
                          <span className="text-slate-800 font-extrabold tracking-tight">Office Asset / Equipment</span>
                        </div>
                      </th>
                      <th className="py-3.5 px-3 min-w-[120px] border-b border-slate-200">Brand</th>
                      <th className="py-3.5 px-3 min-w-[160px] border-b border-slate-200">Category</th>
                      <th className="py-3.5 px-3 text-center min-w-[130px] bg-indigo-50/50 border-b border-slate-200">
                        <div className="text-indigo-950 font-extrabold">Office Quantity</div>
                        <div className="text-[10px] font-semibold text-indigo-600">(Units in Office)</div>
                      </th>
                      <th className="py-3.5 px-3 min-w-[180px] border-b border-slate-200">Location / Department</th>
                      <th className="py-3.5 px-3 text-center min-w-[120px] border-b border-slate-200">Condition</th>
                      <th className="py-3.5 px-3 text-right min-w-[90px] border-b border-slate-200">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredOfficeAssets.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="py-12 text-center text-slate-400 border-b border-slate-100">
                          <p className="font-semibold text-slate-600">No office assets found matching your search.</p>
                        </td>
                      </tr>
                    ) : filteredOfficeAssets.map((asset, idx) => {
                      const qty = asset.officeQty ?? asset.warehouseStock ?? 0;
                      return (
                        <tr key={asset._id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="sticky left-0 z-20 bg-white group-hover:bg-slate-50 py-3.5 px-4 border-b border-r border-slate-200 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.08)] transition-colors">
                            <div className="flex items-center space-x-3">
                              <span className="w-5 text-slate-400 font-mono text-[11px] font-bold text-center shrink-0">{idx + 1}</span>
                              <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-white flex items-center justify-center flex-shrink-0 shadow-2xs">
                                {getAssetIcon(asset.name, asset.category?.name)}
                              </div>
                              <div className="min-w-0 pr-1">
                                <h4 className="font-bold text-slate-900 text-xs truncate max-w-[170px]" title={asset.name}>{asset.name}</h4>
                                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                  Tag: <strong className="text-slate-700">{asset.barcode || 'OFF-AST'}</strong>
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 border-b border-slate-100">
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-800 rounded-md font-bold text-[11px]">
                              {asset.brand || 'Office Asset'}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-slate-600 font-semibold text-xs border-b border-slate-100">
                            {asset.category?.name || 'Office Equipment'}
                          </td>

                          {/* Quick Adjust Quantity */}
                          <td className="py-3 px-3 text-center bg-indigo-50/20 border-b border-slate-100 font-bold">
                            <div className="inline-flex items-center space-x-1.5 bg-white border border-indigo-200 rounded-lg px-2.5 py-1 shadow-2xs">
                              <button
                                onClick={() => handleQuickAdjustOfficeQty(asset, -1)}
                                disabled={qty <= 0}
                                className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-30 text-xs font-bold transition-all active:scale-95"
                                title="Decrease office quantity"
                              >
                                -
                              </button>
                              <span className="text-sm font-black text-indigo-950 px-1 font-mono min-w-[24px] text-center">
                                {qty}
                              </span>
                              <button
                                onClick={() => handleQuickAdjustOfficeQty(asset, 1)}
                                className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 text-xs font-bold transition-all active:scale-95"
                                title="Increase office quantity"
                              >
                                +
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-3 border-b border-slate-100">
                            <div className="flex items-center space-x-1.5 text-slate-700 text-xs">
                              <MapPin size={12} className="text-slate-400 flex-shrink-0" />
                              <span>{asset.officeLocation || 'Main Office & Workstations'}</span>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center border-b border-slate-100">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              {asset.condition || 'Working (In Use)'}
                            </span>
                          </td>

                          {/* Action Edit & Delete */}
                          <td className="py-3 px-3 text-right border-b border-slate-100">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                onClick={() => handleOpenEditOfficeAsset(asset)}
                                className="px-2.5 py-1 text-indigo-600 hover:bg-indigo-50 rounded-lg font-bold transition-all inline-flex items-center gap-1 text-xs border border-indigo-200 hover:border-indigo-300 shadow-2xs"
                                title="Edit Office Asset"
                              >
                                <Edit2 size={12} />
                                <span>Edit</span>
                              </button>
                              {canManage && (
                                <button
                                  onClick={() => handleDeleteProduct(asset)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all border border-slate-200 hover:border-red-200 shadow-2xs"
                                  title={`Delete ${asset.name}`}
                                  aria-label={`Delete ${asset.name}`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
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

      </div>

      {/* ============================================================== */}
      {/* COMMERCIAL STOVE STEP-BY-STEP RECONCILE MODAL */}
      {/* ============================================================== */}
      <AnimatePresence>
        {editProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 my-auto"
            >
              {/* Header */}
              <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center flex-shrink-0">
                <div>
                  <div className="flex items-center space-x-2 text-orange-400 text-xs font-bold uppercase tracking-wider mb-0.5">
                    <span>Rocket Stove Demand Reconciler</span>
                    <ChevronRight size={12} />
                    <span>SKU: {editProduct.barcode || 'N/A'}</span>
                  </div>
                  <h3 className="font-extrabold text-base text-white">
                    Reconcile Multichannel Stock &amp; Demand
                  </h3>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setEditModeView(prev => prev === 'stepper' ? 'all' : 'stepper')}
                    className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold transition-colors"
                  >
                    {editModeView === 'stepper' ? 'View All Channels' : 'Step-by-Step Wizard'}
                  </button>
                  <button
                    onClick={handleCloseEdit}
                    className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Stepper Tabs Bar */}
              {editModeView === 'stepper' && (
                <div className="bg-slate-100 p-2 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-600 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveStep(1)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-center transition-all ${
                      activeStep === 1 ? 'bg-white text-indigo-600 shadow-xs' : 'hover:text-slate-900'
                    }`}
                  >
                    1. Ware Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStep(2)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-center transition-all ${
                      activeStep === 2 ? 'bg-white text-blue-600 shadow-xs' : 'hover:text-slate-900'
                    }`}
                  >
                    2. Flipkart
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStep(3)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-center transition-all ${
                      activeStep === 3 ? 'bg-white text-amber-600 shadow-xs' : 'hover:text-slate-900'
                    }`}
                  >
                    3. Amazon
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStep(4)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-center transition-all ${
                      activeStep === 4 ? 'bg-white text-emerald-600 shadow-xs' : 'hover:text-slate-900'
                    }`}
                  >
                    4. Marketing
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStep(5)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-center transition-all ${
                      activeStep === 5 ? 'bg-white text-rose-600 shadow-xs' : 'hover:text-slate-900'
                    }`}
                  >
                    5. Summary
                  </button>
                </div>
              )}

              {/* Form Content */}
              <form onSubmit={handleSaveEdit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                <div className="flex items-center space-x-3.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="w-14 h-14 rounded-xl overflow-hidden border border-slate-200 bg-white flex items-center justify-center flex-shrink-0 shadow-xs">
                    {editProduct.image ? (
                      <img 
                        src={getImageUrl(editProduct.image)} 
                        alt={editProduct.name} 
                        className="w-full h-full object-cover" 
                        onError={(e) => { e.target.onerror = null; e.target.src = '/rocket_stove_m1.jpg'; }}
                      />
                    ) : (
                      <Flame size={20} className="text-orange-500" />
                    )}
                  </div>
                  <div>
                    <h4 className="font-extrabold text-slate-900 text-sm">{editProduct.name}</h4>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      SKU: <strong className="text-slate-700">{editProduct.barcode || 'N/A'}</strong>
                    </p>
                  </div>
                </div>

                {/* Step 1: Warehouse Stock */}
                {(editModeView === 'all' || activeStep === 1) && (
                  <div className="space-y-3 p-4 bg-indigo-50/30 rounded-xl border border-indigo-100">
                    <label className="block text-xs font-bold uppercase tracking-wider text-indigo-900">
                      Step 1: Warehouse Physical Stock (In Ware)
                    </label>
                    <p className="text-xs text-slate-500">Finished stove units physically ready in warehouse.</p>
                    <input
                      type="number"
                      min="0"
                      required
                      value={editFormData.warehouseStock}
                      onChange={(e) => setEditFormData({ ...editFormData, warehouseStock: Math.max(0, parseInt(e.target.value) || 0) })}
                      className="w-full p-3 bg-white border border-indigo-200 rounded-xl font-black text-indigo-950 text-xl outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                )}

                {/* Step 2: Flipkart Demand */}
                {(editModeView === 'all' || activeStep === 2) && (
                  <div className="p-4 bg-blue-50/40 rounded-xl border border-blue-100 space-y-3">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <img 
                          src="/flipkart-original.svg" 
                          alt="Flipkart" 
                          className="h-6 w-auto object-contain" 
                          onError={(e) => { e.target.src = '/flipkart.svg'; }} 
                        />
                        <span className="text-xs font-extrabold text-blue-900">
                          Demand (3 Seller Accounts)
                        </span>
                      </div>
                      <span className="text-xs font-black text-blue-700 bg-blue-100 px-2.5 py-0.5 rounded-md">
                        Total Flipkart: {(Number(editFormData.flipkartTsmg) || 0) + (Number(editFormData.flipkartTheSmGroups) || 0) + (Number(editFormData.flipkartSriTech) || 0)} pcs
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <img src="/icon-tsmg.jpg" alt="TSMG" className="w-4 h-4 rounded-full object-contain" onError={(e) => { e.target.src = '/icon-tsmg.png'; }} />
                          <span className="text-[11px] font-bold text-slate-700">TSMG</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={editFormData.flipkartTsmg}
                          onChange={(e) => setEditFormData({ ...editFormData, flipkartTsmg: Math.max(0, parseInt(e.target.value) || 0) })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-center"
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <img src="/bull-logo.png" alt="SM Groups" className="h-4 w-auto object-contain" onError={(e) => { e.target.src = '/icon-sm.png'; }} />
                          <span className="text-[11px] font-bold text-slate-700">The SM Groups</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={editFormData.flipkartTheSmGroups}
                          onChange={(e) => setEditFormData({ ...editFormData, flipkartTheSmGroups: Math.max(0, parseInt(e.target.value) || 0) })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-center"
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <img src="/logo-sritech.png" alt="Sri Tech" className="h-4 w-auto object-contain" />
                          <span className="text-[11px] font-bold text-slate-700">Sri Tech</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={editFormData.flipkartSriTech}
                          onChange={(e) => setEditFormData({ ...editFormData, flipkartSriTech: Math.max(0, parseInt(e.target.value) || 0) })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-center"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 3: Amazon Demand */}
                {(editModeView === 'all' || activeStep === 3) && (
                  <div className="p-4 bg-amber-50/40 rounded-xl border border-amber-100 space-y-3">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <img 
                          src="/amazon-original.svg" 
                          alt="Amazon" 
                          className="h-5.5 w-auto object-contain" 
                          onError={(e) => { e.target.src = '/amazon.svg'; }} 
                        />
                        <span className="text-xs font-extrabold text-amber-900">
                          Demand (3 Seller Accounts)
                        </span>
                      </div>
                      <span className="text-xs font-black text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-md">
                        Total Amazon: {(Number(editFormData.amazonTsmg) || 0) + (Number(editFormData.amazonTheSmGroups) || 0) + (Number(editFormData.amazonSriTech) || 0)} pcs
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <img src="/icon-tsmg.jpg" alt="TSMG" className="w-4 h-4 rounded-full object-contain" onError={(e) => { e.target.src = '/icon-tsmg.png'; }} />
                          <span className="text-[11px] font-bold text-slate-700">TSMG</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={editFormData.amazonTsmg}
                          onChange={(e) => setEditFormData({ ...editFormData, amazonTsmg: Math.max(0, parseInt(e.target.value) || 0) })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-center"
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <img src="/bull-logo.png" alt="SM Groups" className="h-4 w-auto object-contain" onError={(e) => { e.target.src = '/icon-sm.png'; }} />
                          <span className="text-[11px] font-bold text-slate-700">The SM Groups</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={editFormData.amazonTheSmGroups}
                          onChange={(e) => setEditFormData({ ...editFormData, amazonTheSmGroups: Math.max(0, parseInt(e.target.value) || 0) })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-center"
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <img src="/logo-sritech.png" alt="Sri Tech" className="h-4 w-auto object-contain" />
                          <span className="text-[11px] font-bold text-slate-700">Sri Tech</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={editFormData.amazonSriTech}
                          onChange={(e) => setEditFormData({ ...editFormData, amazonSriTech: Math.max(0, parseInt(e.target.value) || 0) })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-center"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 4: Marketing Demand */}
                {(editModeView === 'all' || activeStep === 4) && (
                  <div className="p-4 bg-emerald-50/40 rounded-xl border border-emerald-100 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                          <Users size={15} />
                          <span>Step 4: Marketing Teams Direct Orders</span>
                        </span>
                        <p className="text-xs text-slate-500 mt-0.5">Orders taken by field executives &amp; corporate phone quotes.</p>
                      </div>
                      <div className="w-28">
                        <input
                          type="number"
                          min="0"
                          value={editFormData.marketingDemand}
                          onChange={(e) => setEditFormData({ ...editFormData, marketingDemand: Math.max(0, parseInt(e.target.value) || 0) })}
                          className="w-full p-2 bg-white border border-slate-200 rounded-xl text-sm font-black text-center text-emerald-950"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 5: Summary */}
                {(editModeView === 'all' || activeStep === 5) && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Demand &amp; Shortfall Summary</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                      <div className="p-2.5 bg-indigo-50 rounded-xl border border-indigo-100">
                        <span className="text-[10px] text-indigo-600 block">Warehouse</span>
                        <strong className="text-base font-black text-indigo-950">{editFormData.warehouseStock} pcs</strong>
                      </div>
                      <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-100">
                        <span className="text-[10px] text-blue-600 block">Flipkart Total</span>
                        <strong className="text-base font-black text-blue-900">
                          {(Number(editFormData.flipkartTsmg) || 0) + (Number(editFormData.flipkartTheSmGroups) || 0) + (Number(editFormData.flipkartSriTech) || 0)}
                        </strong>
                      </div>
                      <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-100">
                        <span className="text-[10px] text-amber-600 block">Amazon Total</span>
                        <strong className="text-base font-black text-amber-900">
                          {(Number(editFormData.amazonTsmg) || 0) + (Number(editFormData.amazonTheSmGroups) || 0) + (Number(editFormData.amazonSriTech) || 0)}
                        </strong>
                      </div>
                      <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-100">
                        <span className="text-[10px] text-emerald-600 block">Marketing</span>
                        <strong className="text-base font-black text-emerald-900">{editFormData.marketingDemand || 0}</strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* Live Formula Calculation */}
                {(() => {
                  const w = Number(editFormData.warehouseStock) || 0;
                  const fTotal = (Number(editFormData.flipkartTsmg) || 0) + (Number(editFormData.flipkartTheSmGroups) || 0) + (Number(editFormData.flipkartSriTech) || 0);
                  const aTotal = (Number(editFormData.amazonTsmg) || 0) + (Number(editFormData.amazonTheSmGroups) || 0) + (Number(editFormData.amazonSriTech) || 0);
                  const mTotal = Number(editFormData.marketingDemand) || 0;
                  const total = fTotal + aTotal + mTotal;
                  const req = Math.max(0, total - w);

                  return (
                    <div className={`p-3.5 rounded-xl border ${
                      req > 0 ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>Combined All-Channel Requirement:</span>
                        <span className="text-sm font-black">
                          {req > 0 ? `⚠️ ${req} pcs Required` : '✅ 0 Required (Sufficient)'}
                        </span>
                      </div>
                      <p className="text-[11px] mt-1 opacity-80">
                        Warehouse has <strong>{w}</strong> | Flipkart: <strong>{fTotal}</strong> + Amazon: <strong>{aTotal}</strong> + Marketing: <strong>{mTotal}</strong> = Total Demand: <strong>{total}</strong>
                      </p>
                    </div>
                  );
                })()}

                {/* Modal Footer Controls */}
                <div className="pt-4 border-t border-slate-200 flex items-center justify-between flex-shrink-0">
                  <div className="flex items-center space-x-2">
                    {editModeView === 'stepper' && activeStep > 1 && (
                      <button
                        type="button"
                        onClick={() => setActiveStep(prev => Math.max(1, prev - 1))}
                        className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-2xs"
                      >
                        <ArrowLeft size={13} />
                        <span>Prev</span>
                      </button>
                    )}
                    {editModeView === 'stepper' && activeStep < 5 && (
                      <button
                        type="button"
                        onClick={() => setActiveStep(prev => Math.min(5, prev + 1))}
                        className="px-3.5 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-2xs"
                      >
                        <span>Next</span>
                        <ArrowRight size={13} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center space-x-2">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(editProduct)}
                        className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-xl text-xs font-bold transition-all border border-red-200 flex items-center gap-1.5"
                      >
                        <Trash2 size={13} />
                        <span>Delete Product</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCloseEdit}
                      className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-2xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="px-5 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {savingEdit ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      <span>Save Stoves Demand</span>
                    </button>
                  </div>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ============================================================== */}
      {/* OFFICE ASSET EDIT MODAL (Lenovo, Toshiba, Monitors, Chairs, Fans) */}
      {/* ============================================================== */}
      <AnimatePresence>
        {editOfficeAsset && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-slate-200 my-auto"
            >
              <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center flex-shrink-0">
                <div className="flex items-center space-x-2">
                  <Laptop size={18} className="text-indigo-400" />
                  <div>
                    <h3 className="font-extrabold text-base text-white">Edit Office Asset</h3>
                    <p className="text-xs text-slate-400">Internal equipment tracking (excluded from Flipkart / Amazon)</p>
                  </div>
                </div>
                <button
                  onClick={() => setEditOfficeAsset(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveOfficeAsset} className="p-6 space-y-4 overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Asset Name</label>
                  <input
                    type="text"
                    required
                    value={officeAssetForm.name}
                    onChange={(e) => setOfficeAssetForm({ ...officeAssetForm, name: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Brand</label>
                    <input
                      type="text"
                      placeholder="e.g. Lenovo, Toshiba, Logitech"
                      value={officeAssetForm.brand}
                      onChange={(e) => setOfficeAssetForm({ ...officeAssetForm, brand: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Quantity in Office</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={officeAssetForm.officeQty}
                      onChange={(e) => setOfficeAssetForm({ ...officeAssetForm, officeQty: Math.max(0, parseInt(e.target.value) || 0) })}
                      className="w-full p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl text-sm font-black text-indigo-950 text-center"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Office Location / Dept</label>
                    <input
                      type="text"
                      placeholder="e.g. Accounts, Dev Bay, Reception"
                      value={officeAssetForm.officeLocation}
                      onChange={(e) => setOfficeAssetForm({ ...officeAssetForm, officeLocation: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Condition</label>
                    <select
                      value={officeAssetForm.condition}
                      onChange={(e) => setOfficeAssetForm({ ...officeAssetForm, condition: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                    >
                      <option value="Working (In Use)">Working (In Use)</option>
                      <option value="Good Condition">Good Condition</option>
                      <option value="Available Spare">Available Spare</option>
                      <option value="Needs Service">Needs Service</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Notes / Description</label>
                  <textarea
                    rows={2}
                    value={officeAssetForm.notes}
                    onChange={(e) => setOfficeAssetForm({ ...officeAssetForm, notes: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    placeholder="Serial numbers, user assignment, or purchase notes..."
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(editOfficeAsset)}
                      className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-xl text-xs font-bold transition-all border border-red-200 flex items-center gap-1.5"
                    >
                      <Trash2 size={13} />
                      <span>Delete Asset</span>
                    </button>
                  ) : <div />}
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setEditOfficeAsset(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-sm transition-all"
                    >
                      {savingEdit ? 'Saving...' : 'Update Office Asset'}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ============================================================== */}
      {/* LANDSCAPE (HORIZONTAL) MULTICHANNEL STOVES MANIFEST MODAL */}
      {/* Exact: Doc - No : TSMG-MS-STOKES-001 | Official SM Logo | Landscape A4 */}
      {/* ============================================================== */}
      <AnimatePresence>
        {showDocModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl max-w-7xl w-full max-h-[96vh] flex flex-col overflow-hidden border border-slate-200"
            >
              
              {/* Modal Top Bar (Unified Single PDF Download + Excel Export) */}
              <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap justify-between items-center gap-2 flex-shrink-0">
                <div className="flex items-center space-x-2.5">
                  <FileSpreadsheet size={18} className="text-orange-400" />
                  <span className="font-bold text-sm">
                    Stoves Manifest — <span className="font-mono text-amber-300">{docNumber}</span>
                  </span>
                </div>

                {/* View Switcher Toggle: Overall Table vs Single Product Per Page */}
                <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700">
                  <button
                    type="button"
                    onClick={() => setManifestViewMode('overall')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      manifestViewMode === 'overall'
                        ? 'bg-orange-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                    }`}
                  >
                    <Table size={13} />
                    <span>Overall Manifest</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setManifestViewMode('single')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      manifestViewMode === 'single'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                    }`}
                  >
                    <Layers size={13} />
                    <span>1 Product / Page</span>
                  </button>
                </div>

                <div className="flex items-center space-x-2">
                  {/* Single Dynamic PDF Button (Dispatches based on active view) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (manifestViewMode === 'overall') {
                        handleDownloadLandscapePDF();
                      } else {
                        handleDownloadSingleProductPDF();
                      }
                    }}
                    disabled={isExportingPdf || (manifestViewMode === 'single' && selectedStoveIds.length === 0)}
                    className={`px-4 py-1.5 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50 ${
                      manifestViewMode === 'overall'
                        ? 'bg-orange-600 hover:bg-orange-500'
                        : 'bg-indigo-600 hover:bg-indigo-500'
                    }`}
                    title={manifestViewMode === 'overall' ? 'Download Overall Manifest PDF' : `Download Single-Product PDF (${selectedStoveIds.length} Selected)`}
                  >
                    {isExportingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    <span>
                      {manifestViewMode === 'overall'
                        ? 'Download PDF'
                        : `Download PDF (${selectedStoveIds.length})`}
                    </span>
                  </button>

                  {/* Excel / CSV Spreadsheet Download Button */}
                  <button
                    type="button"
                    onClick={handleExportStovesCSV}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
                    title="Download Excel spreadsheet with calculated totals"
                  >
                    <FileSpreadsheet size={14} />
                    <span>Download Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDocModal(false)}
                    className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white ml-1"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Stoves Selection Bar (Active in 1 Product / Page mode to select specific stoves only) */}
              {manifestViewMode === 'single' && (
                <div className="w-full bg-slate-800 border-b border-slate-700 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-300">
                      Select Stoves to Include:
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      {selectedStoveIds.length} of {stoveProducts.length} Selected
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectAllStoves}
                      className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 underline ml-2 cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-600">|</span>
                    <button
                      type="button"
                      onClick={handleDeselectAllStoves}
                      className="text-[11px] font-bold text-slate-400 hover:text-slate-300 underline cursor-pointer"
                    >
                      Deselect All
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {stoveProducts.map((p, idx) => {
                      const isSelected = selectedStoveIds.includes(p._id);
                      return (
                        <button
                          key={p._id || idx}
                          type="button"
                          onClick={() => toggleSelectStove(p._id)}
                          className={`px-2 py-1 rounded-md text-[10.5px] font-bold transition-all flex items-center gap-1 ${
                            isSelected
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-slate-700/60 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                          }`}
                          title={p.name}
                        >
                          {isSelected && <Check size={11} />}
                          <span>{`M${idx + 1}`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Printable Landscape Horizontal Document Body (Multi-page: 4 on Page 1, 5 on Page 2+) */}
              <div className="overflow-auto p-4 sm:p-6 flex-1 bg-slate-200 flex flex-col items-center">
                
                <style>{`
                  @media print {
                    @page {
                      size: A4 landscape;
                      margin: 5mm;
                    }
                    html, body {
                      margin: 0 !important;
                      padding: 0 !important;
                      background: #ffffff !important;
                      width: 100% !important;
                      -webkit-print-color-adjust: exact !important;
                      print-color-adjust: exact !important;
                    }
                    body * {
                      visibility: hidden;
                    }
                    .print-active-manifest, .print-active-manifest * {
                      visibility: visible;
                    }
                    .manifest-no-print {
                      display: none !important;
                    }
                    .print-active-manifest {
                      position: absolute !important;
                      left: 0 !important;
                      top: 0 !important;
                      width: 100% !important;
                      max-width: 100% !important;
                      margin: 0 !important;
                      padding: 0 !important;
                      background: #ffffff !important;
                    }
                    .manifest-page, .single-manifest-page {
                      page-break-after: always !important;
                      break-after: page !important;
                      page-break-inside: avoid !important;
                      break-inside: avoid !important;
                      width: 100% !important;
                      min-width: 0 !important;
                      max-width: 100% !important;
                      min-height: 0 !important;
                      height: 100% !important;
                      box-sizing: border-box !important;
                      box-shadow: none !important;
                      border: none !important;
                      padding: 3mm 4mm !important;
                      margin: 0 !important;
                      overflow: hidden !important;
                    }
                    .manifest-page:last-child, .single-manifest-page:last-child {
                      page-break-after: avoid !important;
                      break-after: avoid !important;
                    }
                  }
                `}</style>

                <div 
                  ref={printableDocRef}
                  id="printable-manifest-area"
                  className={`flex flex-col gap-6 ${manifestViewMode === 'overall' ? 'print-active-manifest' : ''}`}
                  style={{ display: manifestViewMode === 'overall' ? 'flex' : 'none' }}
                >
                  {stovePages.map((pageProducts, pageIdx) => {
                    const isFirstPage = pageIdx === 0;
                    const isLastPage = pageIdx === stovePages.length - 1;
                    const startIndex = stovePages.slice(0, pageIdx).reduce((acc, p) => acc + p.length, 0);

                    return (
                      <div 
                        key={pageIdx}
                        className="manifest-page shadow-md border border-slate-300 rounded-xl print:shadow-none print:border-none print:p-0"
                        style={{ 
                          width: '1050px', 
                          minWidth: '1050px', 
                          maxWidth: '1050px', 
                          minHeight: '740px',
                          height: '740px',
                          backgroundColor: '#ffffff', 
                          color: '#0f172a',
                          padding: '16px 20px',
                          boxSizing: 'border-box',
                          display: 'flex',
                          flexDirection: 'column',
                          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
                        }}
                      >
                        {/* Page 1: Full Header */}
                        {isFirstPage ? (
                          <div style={{ borderBottom: '2px solid #0f172a', paddingBottom: '10px', marginBottom: '10px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              
                              {/* Left: Official SM Groups Logo with Address directly below */}
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', maxWidth: '440px' }}>
                                <img 
                                  src="/logo.png" 
                                  alt="The SM Groups Logo" 
                                  crossOrigin="anonymous"
                                  style={{ height: '46px', width: 'auto', objectFit: 'contain' }}
                                  onError={(e) => { e.target.src = '/logo.png'; }}
                                />
                                <div style={{ marginTop: '6px', lineHeight: '1.4' }}>
                                  <p style={{ color: '#334155', fontSize: '9.5px', margin: 0, fontWeight: '500' }}>
                                    2nd Floor, Om Shiva Towers, Fairlands, Salem, Tamil Nadu - 636004
                                  </p>
                                  <p style={{ color: '#64748b', fontSize: '9px', margin: '2px 0 0 0' }}>
                                    GSTIN: <strong style={{ color: '#0f172a' }}>33CGAPR5799F1Z1</strong> | Phone: <strong style={{ color: '#0f172a' }}>+91 9488316728</strong>
                                  </p>
                                </div>
                              </div>

                              {/* Right: Clean, Simple Document Number & Title */}
                              <div style={{ textAlign: 'right' }}>
                                <div style={{ 
                                  color: '#0f172a', 
                                  fontSize: '12px', 
                                  fontWeight: '900', 
                                  letterSpacing: '0.04em',
                                  fontFamily: 'monospace',
                                  border: '1.5px solid #0f172a',
                                  padding: '3px 10px',
                                  borderRadius: '5px',
                                  display: 'inline-block',
                                  backgroundColor: '#f8fafc'
                                }}>
                                  Doc - No : {docNumber}
                                </div>
                                <p style={{ color: '#0f172a', fontSize: '12px', fontWeight: '800', marginTop: '5px', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                                  Rocket Stoves Multichannel Stock Requirement &amp; Dispatch Manifest
                                </p>
                                <p style={{ color: '#64748b', fontSize: '10px', marginTop: '2px' }}>
                                  Date: <strong>{new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</strong>
                                </p>
                              </div>

                            </div>
                          </div>
                        ) : (
                          /* Page 2+: Continuation Header */
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #0f172a', paddingBottom: '10px', marginBottom: '12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <img src="/logo.png" alt="SM Groups" style={{ height: '34px', width: 'auto', objectFit: 'contain' }} />
                              <div>
                                <span style={{ fontWeight: '800', fontSize: '11px', color: '#0f172a', textTransform: 'uppercase' }}>
                                  Rocket Stoves Multichannel Manifest (Continued)
                                </span>
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <span style={{ fontFamily: 'monospace', fontWeight: '900', fontSize: '11px', color: '#0f172a', border: '1px solid #cbd5e1', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#f8fafc' }}>
                                Doc - No : {docNumber}
                              </span>
                              <span style={{ color: '#64748b', fontSize: '9px', marginLeft: '10px' }}>
                                Date: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                              </span>
                            </div>
                          </div>
                        )}

                        {/* Landscape Table for Stoves */}
                        <table style={{ border: '1px solid #cbd5e1', width: '100%', borderCollapse: 'collapse', fontSize: '11px', tableLayout: 'fixed' }}>
                          <colgroup>
                            <col style={{ width: '2.8%' }} />    {/* 1. # */}
                            <col style={{ width: '4.8%' }} />    {/* 2. Photo */}
                            <col style={{ width: '24.4%' }} />   {/* 3. Rocket Stove Model (Wide, orderly, clean) */}
                            <col style={{ width: '7.0%' }} />    {/* 4. SKU Code */}
                            <col style={{ width: '5.0%' }} />    {/* 5. In Ware */}
                            <col style={{ width: '4.4%' }} />    {/* 6. FK-TSMG */}
                            <col style={{ width: '4.4%' }} />    {/* 7. FK-SM */}
                            <col style={{ width: '4.4%' }} />    {/* 8. FK-Sri */}
                            <col style={{ width: '4.8%' }} />    {/* 9. FK Total */}
                            <col style={{ width: '4.4%' }} />    {/* 10. AZ-TSMG */}
                            <col style={{ width: '4.4%' }} />    {/* 11. AZ-SM */}
                            <col style={{ width: '4.4%' }} />    {/* 12. AZ-Sri */}
                            <col style={{ width: '4.8%' }} />    {/* 13. AZ Total */}
                            <col style={{ width: '6.0%' }} />    {/* 14. Marketing Teams */}
                            <col style={{ width: '5.0%' }} />    {/* 15. Total Demand */}
                            <col style={{ width: '5.8%' }} />    {/* 16. Required */}
                            <col style={{ width: '3.2%' }} />    {/* 17. Check / Tick */}
                          </colgroup>
                          <thead>
                            {/* Row 1: Section Headings (Total 17 columns) */}
                            <tr style={{ backgroundColor: '#f8fafc', color: '#1e293b', fontWeight: 'bold', fontSize: '9px' }}>
                              <th colSpan={5} style={{ border: '1px solid #cbd5e1', padding: '6px 8px', textAlign: 'center', backgroundColor: '#f1f5f9', letterSpacing: '0.04em' }}>
                                PRODUCT &amp; WAREHOUSE INVENTORY
                              </th>
                              <th colSpan={4} style={{ border: '1px solid #cbd5e1', backgroundColor: '#e0f2fe', padding: '4px 10px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '30px' }}>
                                  <img 
                                    src="/flipkart-original.svg" 
                                    alt="Flipkart" 
                                    crossOrigin="anonymous" 
                                    style={{ height: '28px', width: 'auto', maxWidth: '140px', objectFit: 'contain' }} 
                                    onError={(e) => { e.target.src = '/flipkart.svg'; }}
                                  />
                                </div>
                              </th>
                              <th colSpan={4} style={{ border: '1px solid #cbd5e1', backgroundColor: '#fef3c7', padding: '4px 10px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '30px' }}>
                                  <img 
                                    src="/amazon-original.svg" 
                                    alt="Amazon" 
                                    crossOrigin="anonymous" 
                                    style={{ height: '26px', width: 'auto', maxWidth: '130px', objectFit: 'contain' }} 
                                    onError={(e) => { e.target.src = '/amazon.svg'; }}
                                  />
                                </div>
                              </th>
                              <th colSpan={4} style={{ border: '1px solid #cbd5e1', padding: '6px 8px', textAlign: 'center', backgroundColor: '#f1f5f9', letterSpacing: '0.04em' }}>
                                ALL-CHANNEL DEMAND &amp; RECONCILIATION
                              </th>
                            </tr>

                            {/* Row 2: 17 Individual Column Headers */}
                            <tr style={{ backgroundColor: '#f8fafc', color: '#1e293b', fontWeight: 'bold', fontSize: '8.5px', textTransform: 'uppercase' }}>
                              <th style={{ border: '1px solid #cbd5e1', padding: '6px 2px', textAlign: 'center' }}>#</th>
                              <th style={{ border: '1px solid #cbd5e1', padding: '6px 2px', textAlign: 'center' }}>Photo</th>
                              <th style={{ border: '1px solid #cbd5e1', padding: '6px 8px', textAlign: 'left' }}>Rocket Stove Model</th>
                              <th style={{ border: '1px solid #cbd5e1', padding: '6px 2px', textAlign: 'center' }}>SKU Code</th>
                              <th style={{ border: '1px solid #cbd5e1', backgroundColor: '#eef2ff', color: '#1e1b4b', padding: '6px 2px', textAlign: 'center', fontWeight: '900' }}>In Ware</th>

                              {/* FK Columns */}
                              <th style={{ border: '1px solid #cbd5e1', padding: '5px 2px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px' }}>
                                  <img src="/icon-tsmg.jpg" alt="TSMG" crossOrigin="anonymous" style={{ height: '18px', width: '18px', objectFit: 'contain' }} onError={(e) => { e.target.src = '/icon-tsmg.png'; }} />
                                  <span>FK-TSMG</span>
                                </div>
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', padding: '5px 2px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px' }}>
                                  <img src="/bull-logo.png" alt="SM" crossOrigin="anonymous" style={{ height: '18px', width: 'auto', objectFit: 'contain' }} onError={(e) => { e.target.src = '/icon-sm.png'; }} />
                                  <span>FK-SM</span>
                                </div>
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', padding: '5px 2px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px' }}>
                                  <img src="/logo-sritech.png" alt="Sri" crossOrigin="anonymous" style={{ height: '18px', width: 'auto', objectFit: 'contain' }} onError={(e) => { e.target.src = '/logo-sritech.png'; }} />
                                  <span>FK-Sri</span>
                                </div>
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '5px 2px', textAlign: 'center', fontWeight: '900' }}>
                                FK Total
                              </th>

                              {/* AZ Columns */}
                              <th style={{ border: '1px solid #cbd5e1', padding: '5px 2px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px' }}>
                                  <img src="/icon-tsmg.jpg" alt="TSMG" crossOrigin="anonymous" style={{ height: '18px', width: '18px', objectFit: 'contain' }} onError={(e) => { e.target.src = '/icon-tsmg.png'; }} />
                                  <span>AZ-TSMG</span>
                                </div>
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', padding: '5px 2px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px' }}>
                                  <img src="/bull-logo.png" alt="SM" crossOrigin="anonymous" style={{ height: '18px', width: 'auto', objectFit: 'contain' }} onError={(e) => { e.target.src = '/icon-sm.png'; }} />
                                  <span>AZ-SM</span>
                                </div>
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', padding: '5px 2px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px' }}>
                                  <img src="/logo-sritech.png" alt="Sri" crossOrigin="anonymous" style={{ height: '18px', width: 'auto', objectFit: 'contain' }} onError={(e) => { e.target.src = '/logo-sritech.png'; }} />
                                  <span>AZ-Sri</span>
                                </div>
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', backgroundColor: '#fef3c7', color: '#92400e', padding: '5px 2px', textAlign: 'center', fontWeight: '900' }}>
                                AZ Total
                              </th>

                              {/* Demand & Reconciliation Columns */}
                              <th style={{ border: '1px solid #cbd5e1', backgroundColor: '#ecfdf5', color: '#065f46', padding: '5px 2px', textAlign: 'center', fontWeight: '800' }}>
                                Marketing Teams
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', padding: '5px 2px', textAlign: 'center', fontWeight: '900' }}>
                                Total Demand
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', backgroundColor: '#ffe4e6', color: '#9f1239', padding: '5px 2px', textAlign: 'center', fontWeight: '900' }}>
                                Required
                              </th>
                              <th style={{ border: '1px solid #cbd5e1', padding: '6px 2px', textAlign: 'center' }} title="Reconciliation Check">
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Check size={14} strokeWidth={3} className="text-slate-800" />
                                </div>
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {pageProducts.map((p, rIdx) => {
                              const globalIdx = startIndex + rIdx + 1;
                              const isShort = p.computedRequired > 0;
                              return (
                                <tr 
                                  key={p._id || globalIdx} 
                                  style={{ 
                                    borderBottom: '1px solid #cbd5e1',
                                    backgroundColor: isShort ? '#fff1f2' : (rIdx % 2 === 0 ? '#ffffff' : '#fcfcfc')
                                  }}
                                >
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 4px', textAlign: 'center', color: '#64748b', fontWeight: 'bold' }}>
                                    {globalIdx}
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'center' }}>
                                    <div style={{ border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', width: '42px', height: '42px', borderRadius: '4px', overflow: 'hidden', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                      {p.image ? (
                                        <img
                                          src={getImageUrl(p.image)}
                                          alt={p.name}
                                          crossOrigin="anonymous"
                                          onError={(e) => { e.target.onerror = null; e.target.src = '/rocket_stove_m1.jpg'; }}
                                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                        />
                                      ) : (
                                        <Flame size={16} className="text-orange-500" />
                                      )}
                                    </div>
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 10px', color: '#0f172a', textAlign: 'left', verticalAlign: 'middle' }}>
                                    <div style={{ fontSize: '11px', fontWeight: '700', color: '#0f172a', lineHeight: '1.35', letterSpacing: '0.01em', wordBreak: 'normal', overflowWrap: 'break-word' }}>
                                      {p.name}
                                    </div>
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 3px', textAlign: 'center', color: '#475569', fontFamily: 'monospace', fontSize: '9.5px', fontWeight: 'bold', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                    {p.barcode || 'N/A'}
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', backgroundColor: '#eef2ff', color: '#312e81', padding: '6px 4px', textAlign: 'center', fontWeight: '900', fontSize: '12px' }}>
                                    {p.computedWare}
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 4px', textAlign: 'center' }}>{p.computedFTsmg}</td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 4px', textAlign: 'center' }}>{p.computedFSm}</td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 4px', textAlign: 'center' }}>{p.computedFSri}</td>
                                  <td style={{ border: '1px solid #cbd5e1', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '6px 4px', textAlign: 'center', fontWeight: '900' }}>
                                    {p.computedFlipkartTotal}
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 4px', textAlign: 'center' }}>{p.computedATsmg}</td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 4px', textAlign: 'center' }}>{p.computedASm}</td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 4px', textAlign: 'center' }}>{p.computedASri}</td>
                                  <td style={{ border: '1px solid #cbd5e1', backgroundColor: '#fef3c7', color: '#92400e', padding: '6px 4px', textAlign: 'center', fontWeight: '900' }}>
                                    {p.computedAmazonTotal}
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', backgroundColor: '#ecfdf5', color: '#065f46', padding: '6px 4px', textAlign: 'center', fontWeight: '700' }}>
                                    {p.computedMarketingTotal}
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', padding: '6px 4px', textAlign: 'center', fontWeight: '900', color: '#0f172a' }}>
                                    {p.computedGrandTotalDemand}
                                  </td>
                                  <td style={{ 
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: isShort ? '#fecdd3' : 'transparent',
                                    color: isShort ? '#be123c' : '#94a3b8',
                                    padding: '6px 4px',
                                    textAlign: 'center',
                                    fontWeight: '900',
                                    fontSize: isShort ? '12px' : '10px'
                                  }}>
                                    {isShort ? `${p.computedRequired} pcs` : '0'}
                                  </td>
                                  <td style={{ border: '1px solid #cbd5e1', padding: '6px 4px', textAlign: 'center' }}>
                                    <div style={{ border: '1.5px solid #94a3b8', width: '13px', height: '13px', borderRadius: '2px', margin: '0 auto' }} />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>

                          {/* Last Page: Totals Row */}
                          {isLastPage && (
                            <tfoot>
                              <tr style={{ backgroundColor: '#f1f5f9', color: '#0f172a', fontWeight: '900', fontSize: '11px' }}>
                                <td colSpan="4" style={{ border: '1px solid #cbd5e1', padding: '8px 10px', textAlign: 'right' }}>
                                  STOVES TOTALS:
                                </td>
                                <td style={{ border: '1px solid #cbd5e1', color: '#312e81', padding: '8px 4px', textAlign: 'center', fontWeight: '900' }}>
                                  {stoveStats.totalWare}
                                </td>
                                <td colSpan="3" style={{ border: '1px solid #cbd5e1', padding: '8px 4px', textAlign: 'center', color: '#64748b' }}>
                                  3 Accounts
                                </td>
                                <td style={{ border: '1px solid #cbd5e1', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '8px 4px', textAlign: 'center', fontWeight: '900' }}>
                                  {stoveStats.totalFlipkart}
                                </td>
                                <td colSpan="3" style={{ border: '1px solid #cbd5e1', padding: '8px 4px', textAlign: 'center', color: '#64748b' }}>
                                  3 Accounts
                                </td>
                                <td style={{ border: '1px solid #cbd5e1', backgroundColor: '#fef3c7', color: '#92400e', padding: '8px 4px', textAlign: 'center', fontWeight: '900' }}>
                                  {stoveStats.totalAmazon}
                                </td>
                                <td style={{ border: '1px solid #cbd5e1', backgroundColor: '#ecfdf5', color: '#065f46', padding: '8px 4px', textAlign: 'center', fontWeight: '900' }}>
                                  {stoveStats.totalMarketing}
                                </td>
                                <td style={{ border: '1px solid #cbd5e1', padding: '8px 4px', textAlign: 'center', fontWeight: '900' }}>
                                  {stoveStats.totalDemand}
                                </td>
                                <td style={{ border: '1px solid #cbd5e1', color: '#be123c', padding: '8px 4px', textAlign: 'center', fontWeight: '900' }}>
                                  {stoveStats.totalRequired} pcs
                                </td>
                                <td style={{ border: '1px solid #cbd5e1', padding: '8px 4px', textAlign: 'center' }}>
                                  <Check size={13} strokeWidth={2.5} className="mx-auto text-slate-500" />
                                </td>
                              </tr>
                            </tfoot>
                          )}
                        </table>

                        {/* Pinned Bottom Footer Section: Signatures & Document Reference */}
                        <div style={{ marginTop: 'auto', paddingTop: '12px' }}>
                          {/* Formal Signatures & Approvals */}
                          {isLastPage && (
                            <div style={{ paddingTop: '8px', marginBottom: '10px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '120px', textAlign: 'center', fontSize: '11px' }}>
                              <div>
                                <div style={{ borderBottom: '1px dashed #94a3b8', height: '22px', marginBottom: '4px' }} />
                                <p style={{ color: '#0f172a', fontWeight: '800', margin: 0, fontSize: '11px' }}>Prepared By</p>
                                <p style={{ color: '#64748b', fontSize: '9.5px', margin: '2px 0 0 0' }}>Inventory &amp; Dispatch Executive</p>
                              </div>
                              <div>
                                <div style={{ borderBottom: '1px dashed #94a3b8', height: '22px', marginBottom: '4px' }} />
                                <p style={{ color: '#0f172a', fontWeight: '800', margin: 0, fontSize: '11px' }}>Marketing Team Head</p>
                                <p style={{ color: '#64748b', fontSize: '9.5px', margin: '2px 0 0 0' }}>Authorized Signatory &amp; Stock Approval</p>
                              </div>
                            </div>
                          )}

                          {/* Document Footer: Page X of Y */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '9px', color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: '6px' }}>
                            <span>Document Reference: <strong>Doc - No : {docNumber}</strong></span>
                            <span>Commercial Rocket Stoves</span>
                            <span style={{ fontWeight: '800', color: '#0f172a', backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: '4px' }}>
                              Page {pageIdx + 1} of {stovePages.length} (Landscape A4)
                            </span>
                          </div>
                        </div>

                      </div>
                    );
                  })}
                </div>

                {/* ── 2. SINGLE PRODUCT PER PAGE MANIFEST CONTAINER (1 Page Per Selected Stove) ── */}
                <div 
                  ref={printableSingleDocRef}
                  id="printable-single-manifest-area"
                  className={`flex flex-col gap-6 ${manifestViewMode === 'single' ? 'print-active-manifest' : ''}`}
                  style={{ display: manifestViewMode === 'single' ? 'flex' : 'none' }}
                >
                  {singleProductsToRender.length === 0 ? (
                    <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-slate-300 w-full max-w-xl my-8">
                      <Layers size={38} className="mx-auto text-slate-300 mb-2" />
                      <p className="text-slate-700 font-extrabold text-sm">No Stoves Selected for Download</p>
                      <p className="text-slate-400 text-xs mt-1">Use the chips above or click below to select stove models.</p>
                      <button
                        type="button"
                        onClick={handleSelectAllStoves}
                        className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg shadow-sm"
                      >
                        Select All ({stoveProducts.length}) Stoves
                      </button>
                    </div>
                  ) : (
                    singleProductsToRender.map((p, pIdx) => (
                      <div 
                        key={p._id || pIdx}
                        className="single-manifest-page shadow-md border border-slate-300 rounded-xl print:shadow-none print:border-none print:p-0"
                        data-selected="true"
                        style={{
                          width: '1050px',
                          minWidth: '1050px',
                          maxWidth: '1050px',
                          height: '740px',
                          minHeight: '740px',
                          maxHeight: '740px',
                          boxSizing: 'border-box',
                          backgroundColor: '#ffffff',
                          padding: '16px 20px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          fontFamily: 'Inter, system-ui, sans-serif'
                        }}
                      >
                        {/* Page Top Header with Official SM Groups Logo */}
                        <div>
                          {/* Interactive exclusion control (removed in print & PDF export) */}
                          <div className="manifest-no-print" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '2px' }}>
                            <button
                              type="button"
                              onClick={() => toggleSelectStove(p._id)}
                              style={{
                                fontSize: '9px',
                                fontWeight: '700',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                border: '1px solid #e2e8f0',
                                backgroundColor: '#f8fafc',
                                color: '#dc2626',
                                cursor: 'pointer'
                              }}
                              title="Exclude this model from download"
                            >
                              ✕ Exclude from Download
                            </button>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: '6px' }}>
                            {/* Official SM Groups Logo & Address Left */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', maxWidth: '440px' }}>
                              <img 
                                src="/logo.png" 
                                alt="The SM Groups Logo" 
                                crossOrigin="anonymous"
                                style={{ height: '42px', width: 'auto', objectFit: 'contain' }}
                                onError={(e) => { e.target.onerror = null; e.target.src = '/bull-logo.png'; }}
                              />
                              <div style={{ marginTop: '4px', lineHeight: '1.3' }}>
                                <p style={{ color: '#334155', fontSize: '9px', margin: 0, fontWeight: '500' }}>
                                  2nd Floor, Om Shiva Towers, Fairlands, Salem, Tamil Nadu - 636004
                                </p>
                                <p style={{ color: '#64748b', fontSize: '8.5px', margin: '2px 0 0 0' }}>
                                  GSTIN: <strong style={{ color: '#0f172a' }}>33CGAPR5799F1Z1</strong> | Phone: <strong style={{ color: '#0f172a' }}>+91 9488316728</strong>
                                </p>
                              </div>
                            </div>

                            {/* Doc Title & Sequence Right */}
                            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                              <div style={{ display: 'inline-block', border: '1px solid #0f172a', padding: '2px 8px', borderRadius: '4px', fontSize: '9.5px', fontWeight: '800', color: '#0f172a', backgroundColor: '#f8fafc', marginBottom: '3px' }}>
                                Doc - No : {docNumber} / P{String(pIdx + 1).padStart(2, '0')}
                              </div>
                              <div style={{ fontSize: '10px', fontWeight: '900', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
                                ROCKET STOVES SINGLE PRODUCT DISPATCH &amp; STOCK SHEET
                              </div>
                              <div style={{ fontSize: '8.5px', fontWeight: '600', color: '#64748b', marginTop: '2px', whiteSpace: 'nowrap' }}>
                                Date: {todayFormatted || getTodayFormatted()}
                              </div>
                            </div>
                          </div>

                          <div style={{ height: '2px', backgroundColor: '#0f172a', width: '100%', marginBottom: '10px' }} />
                        </div>

                        {/* ── Main Single Product Showcase & Details Row ── */}
                        <div style={{ display: 'flex', gap: '16px', flex: 1, minHeight: 0 }}>
                          
                          {/* ── Left Column: Large Product Image Box (Maximized, Clean, Simple & Professional) ── */}
                          <div style={{ width: '370px', flexShrink: 0, display: 'flex', flexDirection: 'column', backgroundColor: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: '12px', padding: '12px', boxSizing: 'border-box' }}>
                            
                            {/* Large Product Image Container */}
                            <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                              {p.image ? (
                                <img
                                  src={getImageUrl(p.image)}
                                  alt={p.name}
                                  crossOrigin="anonymous"
                                  onError={(e) => { e.target.onerror = null; e.target.src = '/rocket_stove_m1.jpg'; }}
                                  style={{ width: '100%', height: '100%', maxHeight: '390px', objectFit: 'contain' }}
                                />
                              ) : (
                                <Flame size={54} className="text-orange-500" />
                              )}
                            </div>

                            {/* Bottom SKU and Stock Status */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', paddingTop: '8px', borderTop: '1px solid #e2e8f0' }}>
                              <div>
                                <span style={{ fontSize: '9px', color: '#64748b', fontWeight: '600' }}>SKU Code: </span>
                                <span style={{ fontFamily: 'monospace', fontWeight: '800', fontSize: '11px', color: '#0f172a' }}>
                                  {p.barcode || 'N/A'}
                                </span>
                              </div>
                              <div>
                                {p.computedRequired > 0 ? (
                                  <span style={{ fontSize: '10px', fontWeight: '800', color: '#be123c', backgroundColor: '#ffe4e6', padding: '2px 8px', borderRadius: '4px' }}>
                                    Shortage: {p.computedRequired} pcs
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '10px', fontWeight: '800', color: '#047857', backgroundColor: '#ecfdf5', padding: '2px 8px', borderRadius: '4px' }}>
                                    Stock Ready
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* ── Right Column: Product Title, Big Stat Cards, Channel Breakdown with Logos & Checkpoints ── */}
                          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                            
                            {/* Product Model Name Banner */}
                            <div style={{ backgroundColor: '#f1f5f9', borderLeft: '4px solid #0f172a', padding: '10px 14px', borderRadius: '0 8px 8px 0', marginBottom: '10px' }}>
                              <div style={{ fontSize: '9px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                Rocket Stove Model
                              </div>
                              <div style={{ fontSize: '13px', fontWeight: '900', color: '#0f172a', lineHeight: '1.3', marginTop: '2px' }}>
                                {p.name}
                              </div>
                            </div>

                            {/* 3 Big Status Metric Cards */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '10px' }}>
                              <div style={{ backgroundColor: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '8px', padding: '8px 10px', textAlign: 'center' }}>
                                <div style={{ fontSize: '9px', fontWeight: '800', color: '#4338ca', letterSpacing: '0.04em' }}>IN-WAREHOUSE</div>
                                <div style={{ fontSize: '18px', fontWeight: '900', color: '#312e81', marginTop: '2px' }}>{p.computedWare} <span style={{ fontSize: '11px', fontWeight: '700' }}>Units</span></div>
                              </div>

                              <div style={{ backgroundColor: '#e0f2fe', border: '1px solid #bae6fd', borderRadius: '8px', padding: '8px 10px', textAlign: 'center' }}>
                                <div style={{ fontSize: '9px', fontWeight: '800', color: '#0369a1', letterSpacing: '0.04em' }}>TOTAL DEMAND</div>
                                <div style={{ fontSize: '18px', fontWeight: '900', color: '#0c4a6e', marginTop: '2px' }}>{p.computedGrandTotalDemand} <span style={{ fontSize: '11px', fontWeight: '700' }}>Units</span></div>
                              </div>

                              <div style={{ backgroundColor: p.computedRequired > 0 ? '#ffe4e6' : '#ecfdf5', border: `1px solid ${p.computedRequired > 0 ? '#fecdd3' : '#a7f3d0'}`, borderRadius: '8px', padding: '8px 10px', textAlign: 'center' }}>
                                <div style={{ fontSize: '9px', fontWeight: '800', color: p.computedRequired > 0 ? '#be123c' : '#047857', letterSpacing: '0.04em' }}>
                                  {p.computedRequired > 0 ? 'REQUIRED DISPATCH' : 'STOCK STATUS'}
                                </div>
                                <div style={{ fontSize: '18px', fontWeight: '900', color: p.computedRequired > 0 ? '#9f1239' : '#065f46', marginTop: '2px' }}>
                                  {p.computedRequired > 0 ? `${p.computedRequired} pcs REQ` : 'SUFFICIENT (0 REQ)'}
                                </div>
                              </div>
                            </div>

                            {/* Multichannel Demand Breakdown Table with Official Logos */}
                            <div style={{ marginBottom: '10px' }}>
                              <div style={{ fontSize: '9.5px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase', marginBottom: '4px', letterSpacing: '0.03em' }}>
                                Multichannel Orders &amp; Demand Reconciliation
                              </div>
                              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
                                <thead>
                                  <tr style={{ backgroundColor: '#f8fafc', color: '#475569', fontSize: '9px', fontWeight: '800', textTransform: 'uppercase' }}>
                                    <th style={{ border: '1px solid #cbd5e1', padding: '6px 8px', textAlign: 'center', width: '26%' }}>Sales Channel</th>
                                    <th style={{ border: '1px solid #cbd5e1', padding: '5px 4px', textAlign: 'center', width: '19%' }}>
                                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                                        <img 
                                          src="/icon-tsmg.jpg" 
                                          alt="TSMG" 
                                          crossOrigin="anonymous" 
                                          style={{ height: '18px', width: '18px', objectFit: 'contain', borderRadius: '2px' }} 
                                          onError={(e) => { e.target.onerror = null; e.target.src = '/icon-tsmg.png'; }} 
                                        />
                                        <span style={{ fontSize: '8px', fontWeight: '800', color: '#334155', letterSpacing: '0.02em' }}>FK-TSMG / AZ-TSMG</span>
                                      </div>
                                    </th>
                                    <th style={{ border: '1px solid #cbd5e1', padding: '5px 4px', textAlign: 'center', width: '19%' }}>
                                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                                        <img 
                                          src="/bull-logo.png" 
                                          alt="SM" 
                                          crossOrigin="anonymous" 
                                          style={{ height: '18px', width: 'auto', objectFit: 'contain' }} 
                                          onError={(e) => { e.target.onerror = null; e.target.src = '/icon-sm.png'; }} 
                                        />
                                        <span style={{ fontSize: '8px', fontWeight: '800', color: '#334155', letterSpacing: '0.02em' }}>FK-SM / AZ-SM</span>
                                      </div>
                                    </th>
                                    <th style={{ border: '1px solid #cbd5e1', padding: '5px 4px', textAlign: 'center', width: '19%' }}>
                                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                                        <img 
                                          src="/logo-sritech.png" 
                                          alt="SriTech" 
                                          crossOrigin="anonymous" 
                                          style={{ height: '18px', width: 'auto', objectFit: 'contain' }} 
                                          onError={(e) => { e.target.onerror = null; e.target.src = '/logo-sritechen.png'; }} 
                                        />
                                        <span style={{ fontSize: '8px', fontWeight: '800', color: '#334155', letterSpacing: '0.02em' }}>FK-SRI / AZ-SRI</span>
                                      </div>
                                    </th>
                                    <th style={{ border: '1px solid #cbd5e1', padding: '6px 8px', textAlign: 'center', width: '17%' }}>Total Demand</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px', backgroundColor: '#f0f9ff', textAlign: 'center' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <img 
                                          src="/flipkart-original.svg" 
                                          alt="Flipkart" 
                                          crossOrigin="anonymous"
                                          style={{ height: '22px', width: 'auto', maxWidth: '105px', objectFit: 'contain' }} 
                                          onError={(e) => { e.target.onerror = null; e.target.src = '/flipkart.svg'; }} 
                                        />
                                      </div>
                                    </td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '700' }}>{p.computedFTsmg}</td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '700' }}>{p.computedFSm}</td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '700' }}>{p.computedFSri}</td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '900', color: '#0369a1', backgroundColor: '#e0f2fe' }}>
                                      {p.computedFlipkartTotal} pcs
                                    </td>
                                  </tr>
                                  <tr>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px', backgroundColor: '#fffbeb', textAlign: 'center' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <img 
                                          src="/amazon-original.svg" 
                                          alt="Amazon" 
                                          crossOrigin="anonymous"
                                          style={{ height: '20px', width: 'auto', maxWidth: '95px', objectFit: 'contain' }} 
                                          onError={(e) => { e.target.onerror = null; e.target.src = '/amazon.svg'; }} 
                                        />
                                      </div>
                                    </td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '700' }}>{p.computedATsmg}</td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '700' }}>{p.computedASm}</td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '700' }}>{p.computedASri}</td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '900', color: '#92400e', backgroundColor: '#fef3c7' }}>
                                      {p.computedAmazonTotal} pcs
                                    </td>
                                  </tr>
                                  <tr>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px', backgroundColor: '#f0fdf4', textAlign: 'center' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                        <div style={{ width: '18px', height: '18px', borderRadius: '4px', backgroundColor: '#059669', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', fontWeight: '900' }}>
                                          M
                                        </div>
                                        <span style={{ fontSize: '10px', fontWeight: '800', color: '#047857' }}>Marketing Teams</span>
                                      </div>
                                    </td>
                                    <td colSpan={3} style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', color: '#64748b', fontSize: '9.5px' }}>
                                      Direct Corporate &amp; Internal Orders
                                    </td>
                                    <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'center', fontWeight: '900', color: '#047857', backgroundColor: '#dcfce7' }}>
                                      {p.computedMarketingTotal} pcs
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>

                            {/* Quality & Dispatch Verification Box */}
                            <div style={{ border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', borderRadius: '8px', padding: '8px 12px', marginBottom: '10px' }}>
                              <div style={{ fontSize: '9px', fontWeight: '800', color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: '4px' }}>
                                Dispatch &amp; Quality Verification Checkpoints
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', fontSize: '9.5px', color: '#334155' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <span style={{ display: 'inline-block', width: '12px', height: '12px', border: '1px solid #94a3b8', borderRadius: '2px', backgroundColor: '#ffffff' }} />
                                  <span>Stove Structure Inspected</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <span style={{ display: 'inline-block', width: '12px', height: '12px', border: '1px solid #94a3b8', borderRadius: '2px', backgroundColor: '#ffffff' }} />
                                  <span>Paint &amp; Finish Verified</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <span style={{ display: 'inline-block', width: '12px', height: '12px', border: '1px solid #94a3b8', borderRadius: '2px', backgroundColor: '#ffffff' }} />
                                  <span>Package &amp; Label Affixed</span>
                                </div>
                              </div>
                            </div>

                            {/* Verification Sign-Off Footer Box */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px dashed #cbd5e1', paddingTop: '8px' }}>
                              <div style={{ fontSize: '9.5px', color: '#475569' }}>
                                <span style={{ fontWeight: '700' }}>Checked &amp; Verified By:</span> _________________________
                              </div>
                              <div style={{ fontSize: '9.5px', color: '#475569' }}>
                                <span style={{ fontWeight: '700' }}>Warehouse Dispatch Auth:</span> _________________________
                              </div>
                            </div>

                          </div>
                        </div>

                        {/* Page Bottom Footer */}
                        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '9px', color: '#64748b' }}>
                          <span>Document Reference: <strong>Doc - No : {docNumber}</strong></span>
                          <span>Commercial Rocket Stoves — Single Product Specification &amp; Dispatch Sheet</span>
                          <span style={{ fontWeight: '800', color: '#0f172a', backgroundColor: '#f1f5f9', padding: '3px 10px', borderRadius: '4px', fontSize: '9px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                            Page {pIdx + 1} of {singleProductsToRender.length}
                          </span>
                        </div>

                      </div>
                    ))
                  )}
                </div>


              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ============================================================== */}
      {/* IMAGE PREVIEW ZOOM MODAL */}
      {/* ============================================================== */}
      <AnimatePresence>
        {previewImage && (
          <div 
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs cursor-pointer"
          >
            <div className="relative max-w-xl max-h-[85vh] bg-white p-2 rounded-2xl overflow-hidden shadow-2xl">
              <button 
                onClick={() => setPreviewImage(null)}
                className="absolute top-4 right-4 bg-black/60 text-white p-1.5 rounded-full hover:bg-black"
              >
                <X size={18} />
              </button>
              <img
                src={previewImage}
                alt="Product Full Preview"
                className="w-full h-auto max-h-[80vh] object-contain rounded-xl"
              />
            </div>
          </div>
        )}
      </AnimatePresence>

    </motion.div>
  );
};

export default FlipkartInventory;
