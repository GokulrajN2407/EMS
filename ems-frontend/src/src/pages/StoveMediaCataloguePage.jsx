import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import API from '../services/api';
import {
  Flame,
  Search,
  Download,
  Send,
  FileText,
  Image as ImageIcon,
  Video as VideoIcon,
  Phone,
  User,
  Settings,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Check,
  Eye,
  Plus,
  Loader2,
  CheckCircle2,
  X,
  LayoutGrid,
  List,
  Zap,
  Leaf,
  Layers,
  ArrowRight,
  Calculator,
  Truck
} from 'lucide-react';
import StoveMediaViewerModal from '../components/StoveMediaViewerModal';
import StoveMediaManagerModal from '../components/StoveMediaManagerModal';
import ShippingCalculatorModal from '../components/ShippingCalculatorModal';
import {
  getStoveAssetUrl,
  triggerMediaDownload,
  generateStoveWhatsAppUrl,
  copyImageToClipboard,
  shareStoveToWhatsApp
} from '../utils/stoveMediaUtils';

// Helper to determine feature badge based on model code or name
const getStoveFeatureBadge = (stove) => {
  const code = (stove.modelCode || '').toUpperCase();
  const name = (stove.name || '').toLowerCase();
  
  if (code === 'M1' || code === 'M3' || name.includes('without fan') || name.includes('eco')) {
    return {
      label: 'Eco Draft (No Fan)',
      icon: Leaf,
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    };
  }
  if (name.includes('dual turbo')) {
    return {
      label: 'Dual Turbo',
      icon: Zap,
      className: 'bg-amber-50 text-amber-700 border-amber-200'
    };
  }
  if (code.startsWith('M') || name.includes('turbo') || name.includes('fan')) {
    return {
      label: 'Turbo Fan',
      icon: Zap,
      className: 'bg-orange-50 text-orange-700 border-orange-200'
    };
  }
  if (stove.category === 'Commercial Dosa Tawas' || name.includes('dosa')) {
    return {
      label: 'Commercial Cooking',
      icon: Flame,
      className: 'bg-blue-50 text-blue-700 border-blue-200'
    };
  }
  return null;
};

const StoveMediaCataloguePage = ({ isAdmin = false }) => {
  const [stoves, setStoves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters & View Mode
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

  // Customer Target for WhatsApp
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');

  // Master Catalogue state
  const [catalogue, setCatalogue] = useState(null);
  const [uploadingCatalogue, setUploadingCatalogue] = useState(false);
  const [catalogueProgress, setCatalogueProgress] = useState(null);
  const [catalogueSuccess, setCatalogueSuccess] = useState(null);
  const [whatsappToast, setWhatsappToast] = useState(null);
  const [showCataloguePreview, setShowCataloguePreview] = useState(false);

  // Modals
  const [viewerModalOpen, setViewerModalOpen] = useState(false);
  const [selectedStoveForViewer, setSelectedStoveForViewer] = useState(null);
  const [managerModalOpen, setManagerModalOpen] = useState(false);
  const [selectedStoveForManager, setSelectedStoveForManager] = useState(null);
  const [calcModalOpen, setCalcModalOpen] = useState(false);
  const [calcInitialStoveId, setCalcInitialStoveId] = useState('TSMG_RS_M1');

  const fetchCatalogueAndStoves = async () => {
    try {
      setLoading(true);
      setError(null);
      const [stovesRes, catRes] = await Promise.all([
        API.get('/stoves'),
        API.get('/stoves/catalogue').catch(() => ({ data: { exists: false } }))
      ]);

      setStoves(stovesRes.data?.stoves || []);
      if (catRes.data?.exists) {
        setCatalogue(catRes.data.catalogue);
      } else {
        setCatalogue(null);
      }
    } catch (err) {
      console.error('Fetch Stoves & Catalogue Error:', err);
      setError('Failed to load stove catalogue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalogueAndStoves();
  }, []);

  // Handle master catalogue PDF upload (Admin only)
  const handleCatalogueUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('catalogue', file);

    try {
      setUploadingCatalogue(true);
      setCatalogueProgress({ percent: 0, status: 'Starting upload...' });

      const res = await API.post('/stoves/catalogue', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.min(99, Math.round((progressEvent.loaded * 100) / progressEvent.total));
            setCatalogueProgress({
              percent,
              status: percent >= 99 ? 'Saving PDF document to server disk...' : `Uploading (${percent}%)`
            });
          }
        }
      });
      if (res.data?.catalogue) {
        setCatalogue(res.data.catalogue);
        setCatalogueProgress({ percent: 100, status: 'Catalogue uploaded successfully!' });
        setCatalogueSuccess('Master Catalogue PDF uploaded successfully!');
        setTimeout(() => {
          setCatalogueProgress(null);
          setCatalogueSuccess(null);
        }, 3500);
      }
    } catch (err) {
      console.error('Catalogue Upload Error:', err);
      setCatalogueProgress(null);
      alert(err.response?.data?.message || 'Failed to upload catalogue PDF.');
    } finally {
      setUploadingCatalogue(false);
      e.target.value = '';
    }
  };

  // Filter stoves
  const filteredStoves = useMemo(() => {
    return stoves.filter((s) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.shortName && s.shortName.toLowerCase().includes(q)) ||
        (s.modelCode && s.modelCode.toLowerCase().includes(q)) ||
        (s.description && s.description.toLowerCase().includes(q)) ||
        (s.formattedPrice && s.formattedPrice.toLowerCase().includes(q));

      const matchesCategory = categoryFilter === 'All' || s.category === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  }, [stoves, search, categoryFilter]);

  // Overall counts for quick stats
  const totalPhotosCount = useMemo(() => {
    return stoves.reduce((sum, s) => sum + (s.images?.length || 0), 0);
  }, [stoves]);

  const totalVideosCount = useMemo(() => {
    return stoves.reduce((sum, s) => sum + (s.videos?.length || 0), 0);
  }, [stoves]);

  const categoryCounts = useMemo(() => {
    return {
      All: stoves.length,
      'Rocket Stoves': stoves.filter((s) => s.category === 'Rocket Stoves').length,
      'Commercial Dosa Tawas': stoves.filter((s) => s.category === 'Commercial Dosa Tawas').length
    };
  }, [stoves]);

  const categories = ['All', 'Rocket Stoves', 'Commercial Dosa Tawas'];

  const handleShareStove = async (stove) => {
    let phone = customerPhone;
    if (!phone) {
      phone = window.prompt('Enter customer WhatsApp mobile number (e.g. 9487627000):', '');
      if (!phone) return;
      setCustomerPhone(phone);
    }
    await shareStoveToWhatsApp({
      stove,
      customerPhone: phone,
      customerName,
      onStatus: (msg) => {
        setWhatsappToast(msg);
        setTimeout(() => setWhatsappToast(null), 4500);
      }
    });
  };

  const handleShareMasterCatalogueWhatsApp = () => {
    let phone = customerPhone;
    if (!phone) {
      phone = window.prompt('Enter customer WhatsApp mobile number (e.g. 9487627000):', '');
      if (!phone) return;
      setCustomerPhone(phone);
    }
    let cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.length === 10) cleanPhone = '91' + cleanPhone;
    else if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) cleanPhone = '91' + cleanPhone.slice(1);

    const downloadLink = catalogue?.downloadUrl
      ? getStoveAssetUrl(catalogue.downloadUrl)
      : `${getStoveAssetUrl('/stoves/catalogue/download')}`;

    let msg = `🔥 *THE SM GROUPS - COMPLETE PRODUCT CATALOGUE (PDF)* 🔥\n\n`;
    if (customerName) {
      msg += `Hello *${customerName}*,\n`;
    }
    msg += `Please download our complete official 2026 Product Catalogue containing all domestic and commercial rocket stoves, dosa tawas, specifications, and prices:\n\n`;
    msg += `📄 *Download Official Catalogue PDF:*\n${downloadLink}\n\n`;
    msg += `🌐 *Official Website:* https://sritechengg.in/ | https://thesmgroups.com`;

    const encoded = encodeURIComponent(msg);
    const isMobile = typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent || '');
    const waUrl = cleanPhone
      ? isMobile
        ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encoded}`
        : `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encoded}`
      : isMobile
      ? `https://api.whatsapp.com/send?text=${encoded}`
      : `https://web.whatsapp.com/send?text=${encoded}`;
    window.open(waUrl, '_blank');
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6 text-left relative">
      {/* WhatsApp Share Status Toast */}
      {whatsappToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-slide-up max-w-md">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="text-xs">
            <span className="font-bold block text-white">{whatsappToast}</span>
            <span className="text-slate-400 text-[11px]">Stove image copied to clipboard. Press Ctrl+V in WhatsApp Web.</span>
          </div>
          <button
            type="button"
            onClick={() => setWhatsappToast(null)}
            className="ml-auto text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Banner (Modern SaaS Clean Card) */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-rose-50 text-[#DC2C2B] text-xs font-bold border border-rose-200">
              <Flame className="w-3.5 h-3.5 text-[#DC2C2B]" />
              <span>Official Product Catalogue & Media Vault</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
              Stove Photos, Videos & Marketing Hub
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              Browse all 15 models, view high-definition WebP photos, and share directly to WhatsApp.
            </p>

            {/* Quick Metrics Bar */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200/80">
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <span>{stoves.length} Models</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
                <ImageIcon className="w-3.5 h-3.5 text-rose-500" />
                <span>{totalPhotosCount} Photos</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
                <VideoIcon className="w-3.5 h-3.5 text-amber-500" />
                <span>{totalVideosCount} Demo Videos</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStoveForManager(null);
                  setManagerModalOpen(true);
                }}
                className="px-4 py-2.5 bg-[#DC2C2B] hover:bg-[#b82322] text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Upload Photos / Manage Media</span>
              </button>
            )}

            <button
              type="button"
              onClick={fetchCatalogueAndStoves}
              className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors cursor-pointer border border-slate-200"
              title="Refresh catalogue list"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Complete Master Catalogue PDF Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col gap-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#DC2C2B]/10 text-[#DC2C2B] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Complete Product Catalogue (Master PDF)
                </h2>
                {catalogue ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Active ({catalogue.formattedSize || 'PDF'})
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    Not Uploaded Yet
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Official complete brochure covering all Rocket Stoves & Commercial Dosa Tawas. Download or share directly with leads.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to={isAdmin ? '/admin/calculator' : '/employee/calculator'}
              className="px-3.5 py-2 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white text-xs font-black rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Open Full-Page Shiprocket Delivery Charge Calculator"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Delivery Calculator</span>
            </Link>
            {catalogue && (
              <>
                <button
                  type="button"
                  onClick={() => triggerMediaDownload('/stoves/catalogue/download', catalogue.originalName || 'The_SM_Groups_Product_Catalogue.pdf')}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Download complete PDF catalogue"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCataloguePreview(!showCataloguePreview)}
                  className={`px-3 py-2 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer ${
                    showCataloguePreview
                      ? 'bg-rose-50 text-[#DC2C2B] border border-rose-200'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                  title={showCataloguePreview ? 'Hide PDF preview' : 'Preview PDF inline'}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showCataloguePreview ? 'Hide Preview' : 'Preview'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareMasterCatalogueWhatsApp}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Share master catalogue PDF link with customer on WhatsApp"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>WhatsApp Catalogue</span>
                </button>
              </>
            )}

            {isAdmin && (
              <label className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-[#DC2C2B] text-xs font-bold rounded-xl border border-rose-200 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                {uploadingCatalogue ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{uploadingCatalogue ? 'Uploading PDF...' : catalogue ? 'Replace PDF' : 'Upload Master PDF'}</span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  disabled={uploadingCatalogue}
                  onChange={handleCatalogueUpload}
                />
              </label>
            )}
          </div>
        </div>

        {/* Upload Progress Bar */}
        {catalogueProgress && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
            <div className="flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
              <span className="text-xs font-bold text-blue-900">
                Uploading Catalogue PDF: {catalogueProgress.percent}% ({catalogueProgress.status})
              </span>
            </div>
            <div className="w-full sm:w-44 bg-blue-200 rounded-full h-2.5 overflow-hidden shrink-0 border border-blue-300">
              <div
                className="bg-blue-600 h-2.5 rounded-full transition-all duration-200"
                style={{ width: `${catalogueProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Success Alert */}
        {catalogueSuccess && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-emerald-800 text-xs font-bold animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{catalogueSuccess}</span>
          </div>
        )}

        {/* Inline PDF Preview */}
        {catalogue && showCataloguePreview && (
          <div className="mt-3 pt-3 border-t border-slate-200 w-full animate-fadeIn">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#DC2C2B]" />
                <span>Product Catalogue ({catalogue.originalName || 'Master PDF'})</span>
              </span>
              <a
                href={getStoveAssetUrl('/stoves/catalogue/file')}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-[#DC2C2B] hover:underline flex items-center gap-1"
              >
                <span>Open in full window</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="w-full h-[580px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-inner relative">
              <object
                data={`${getStoveAssetUrl('/stoves/catalogue/file')}#toolbar=1&navpanes=0`}
                type="application/pdf"
                className="w-full h-full"
              >
                <iframe
                  src={`${getStoveAssetUrl('/stoves/catalogue/file')}#toolbar=1&navpanes=0`}
                  title="Catalogue PDF Preview"
                  className="w-full h-full border-0"
                />
              </object>
            </div>
          </div>
        )}
      </div>

      {/* Customer WhatsApp Quick Target Bar */}
      <div className="bg-slate-50/80 rounded-2xl border border-slate-200/90 p-3 sm:p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Send className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="font-bold text-slate-900 block">Customer WhatsApp Quick-Share Target:</span>
            <span className="text-[11px] text-slate-500">
              Type customer phone number once — clicking "WhatsApp" on any model instantly opens chat with photo & specs.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-52">
            <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="e.g. 9487627000"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-400 focus:outline-none"
            />
          </div>
          {customerPhone && (
            <button
              type="button"
              onClick={() => setCustomerPhone('')}
              className="px-2 py-1.5 text-[11px] text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-xl cursor-pointer"
              title="Clear customer phone"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Search, Filter & View Toggle Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Category Pills with Counts */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          {categories.map((cat) => {
            const count = categoryCounts[cat] || 0;
            const isSelected = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          {/* Search Box */}
          <div className="relative flex-1 lg:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search M1, Turbo, Dosa, price..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-slate-300 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* View Mode Switcher (Grid vs List) */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Grid View (Visual Cards)"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="List View (Compact Table)"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Grid View or List View */}
      {loading ? (
        <div className="p-16 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">
          <Flame className="w-8 h-8 text-[#DC2C2B] animate-pulse mx-auto mb-2" />
          Loading stove catalogue and media files...
        </div>
      ) : filteredStoves.length === 0 ? (
        <div className="p-12 text-center text-slate-500 text-xs bg-white rounded-2xl border border-slate-200">
          <p className="font-bold text-slate-700 mb-1">No stove models match your search.</p>
          <p className="text-slate-400">Try adjusting your keyword or category filter.</p>
        </div>
      ) : viewMode === 'grid' ? (
        /* ==================== 1. MODERN GRID CARDS VIEW ==================== */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredStoves.map((stove) => {
            const firstImage = stove.images?.[0];
            const thumbUrl = firstImage ? getStoveAssetUrl(firstImage.thumbnailUrl || firstImage.url) : null;
            const photoCount = stove.images?.length || 0;
            const videoCount = stove.videos?.length || 0;
            const featureBadge = getStoveFeatureBadge(stove);
            const FeatureIcon = featureBadge?.icon;

            return (
              <div
                key={stove._id || stove.productId}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-lg hover:border-slate-300 transition-all duration-200 flex flex-col overflow-hidden group"
              >
                {/* Product Image Frame */}
                <div
                  className="relative h-60 sm:h-64 bg-slate-50/70 border-b border-slate-100 flex items-center justify-center p-4 cursor-pointer overflow-hidden select-none"
                  onClick={() => {
                    setSelectedStoveForViewer(stove.productId || stove._id);
                    setViewerModalOpen(true);
                  }}
                  title="Click to view full photo gallery and demo videos"
                >
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={stove.name}
                      loading="lazy"
                      className="max-h-full max-w-full object-contain filter drop-shadow-sm transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-300">
                      <Flame className="w-10 h-10 mb-2 text-slate-300 stroke-1" />
                      <span className="text-xs font-semibold text-slate-400">No photos uploaded yet</span>
                      <span className="text-[10px] text-slate-400/80 mt-0.5">Click to view model details</span>
                    </div>
                  )}

                  {/* Top-Left: Model Code + Feature Pill */}
                  <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-10 max-w-[70%]">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-black bg-slate-900 text-white shadow-xs">
                      {stove.modelCode || 'Model'}
                    </span>
                    {featureBadge && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border backdrop-blur-xs shadow-2xs ${featureBadge.className}`}
                      >
                        {FeatureIcon && <FeatureIcon className="w-3 h-3" />}
                        <span>{featureBadge.label}</span>
                      </span>
                    )}
                  </div>

                  {/* Top-Right: Price Tag */}
                  <div className="absolute top-3 right-3 z-10">
                    <span className="px-2.5 py-1 rounded-lg text-xs sm:text-sm font-black bg-emerald-600 text-white shadow-xs">
                      {stove.formattedPrice}
                    </span>
                  </div>

                  {/* Bottom-Left: Media Counter Pill */}
                  <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white/95 text-slate-800 backdrop-blur-xs border border-slate-200/90 shadow-2xs flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#DC2C2B]" />
                      <span>{photoCount} {photoCount === 1 ? 'photo' : 'photos'}</span>
                    </span>
                    {videoCount > 0 && (
                      <span className="px-2 py-1 rounded-lg text-[10px] font-bold bg-white/95 text-amber-700 backdrop-blur-xs border border-amber-200/90 shadow-2xs flex items-center gap-1">
                        <VideoIcon className="w-3.5 h-3.5 text-amber-500" />
                        <span>{videoCount} {videoCount === 1 ? 'video' : 'videos'}</span>
                      </span>
                    )}
                  </div>

                  {/* Bottom-Right: Quick View Hint on Hover */}
                  <div className="absolute bottom-3 right-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-900/80 text-white backdrop-blur-xs shadow-2xs flex items-center gap-1">
                      <Eye className="w-3 h-3 text-rose-300" />
                      <span>Preview</span>
                    </span>
                  </div>
                </div>

                {/* Card Info Body */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3.5">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                      {stove.category}
                    </span>
                    <h3
                      className="text-sm font-bold text-slate-900 group-hover:text-[#DC2C2B] transition-colors line-clamp-1"
                      title={stove.name}
                    >
                      {stove.shortName || stove.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-1 leading-relaxed">
                      {stove.description || 'Fuel-efficient wood-burning rocket stove by The SM Groups.'}
                    </p>
                  </div>

                  {/* Action Buttons Bar */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      {/* View & Download Media Button */}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStoveForViewer(stove.productId || stove._id);
                          setViewerModalOpen(true);
                        }}
                        className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                        title="View high-resolution photos and demo videos"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-rose-400" />
                        <span>View Media ({photoCount})</span>
                      </button>

                      {/* WhatsApp Direct Share Button */}
                      <button
                        type="button"
                        onClick={() => handleShareStove(stove)}
                        className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs shrink-0"
                        title="Share stove specs and photo to WhatsApp"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>
                    </div>

                    {/* Admin quick manage photos/videos link */}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStoveForManager(stove._id);
                          setManagerModalOpen(true);
                        }}
                        className="w-full py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Settings className="w-3 h-3 text-slate-400" />
                        <span>Manage Photos & Videos for {stove.modelCode}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ==================== 2. MODERN COMPACT LIST VIEW ==================== */
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs divide-y divide-slate-100 overflow-hidden">
          {filteredStoves.map((stove) => {
            const firstImage = stove.images?.[0];
            const thumbUrl = firstImage ? getStoveAssetUrl(firstImage.thumbnailUrl || firstImage.url) : null;
            const photoCount = stove.images?.length || 0;
            const videoCount = stove.videos?.length || 0;
            const featureBadge = getStoveFeatureBadge(stove);
            const FeatureIcon = featureBadge?.icon;

            return (
              <div
                key={stove._id || stove.productId}
                className="p-3.5 sm:p-4 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4 text-left"
              >
                {/* Left: Thumbnail & Model Information */}
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  <div
                    className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-200/80 p-1 flex items-center justify-center shrink-0 cursor-pointer overflow-hidden group"
                    onClick={() => {
                      setSelectedStoveForViewer(stove.productId || stove._id);
                      setViewerModalOpen(true);
                    }}
                    title="Click to view photos"
                  >
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={stove.name}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <Flame className="w-6 h-6 text-slate-300" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="px-2 py-0.5 rounded-md text-xs font-mono font-black bg-slate-900 text-white">
                        {stove.modelCode || 'Model'}
                      </span>
                      {featureBadge && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${featureBadge.className}`}
                        >
                          {FeatureIcon && <FeatureIcon className="w-3 h-3" />}
                          <span>{featureBadge.label}</span>
                        </span>
                      )}
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {stove.category}
                      </span>
                    </div>

                    <h3
                      className="text-xs sm:text-sm font-bold text-slate-900 truncate hover:text-[#DC2C2B] cursor-pointer"
                      onClick={() => {
                        setSelectedStoveForViewer(stove.productId || stove._id);
                        setViewerModalOpen(true);
                      }}
                    >
                      {stove.shortName || stove.name}
                    </h3>

                    {/* Media Count Pills */}
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                        <ImageIcon className="w-3 h-3 text-[#DC2C2B]" />
                        <span>{photoCount} {photoCount === 1 ? 'photo' : 'photos'}</span>
                      </span>
                      {videoCount > 0 && (
                        <span className="text-[11px] font-semibold text-amber-600 flex items-center gap-1">
                          <VideoIcon className="w-3 h-3 text-amber-500" />
                          <span>{videoCount} {videoCount === 1 ? 'video' : 'videos'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Price & Action Buttons */}
                <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                  <span className="text-sm sm:text-base font-black text-emerald-600 font-mono">
                    {stove.formattedPrice}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStoveForViewer(stove.productId || stove._id);
                        setViewerModalOpen(true);
                      }}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-rose-400" />
                      <span>Media</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShareStove(stove)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStoveForManager(stove._id);
                          setManagerModalOpen(true);
                        }}
                        className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        title={`Manage ${stove.modelCode}`}
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Stove Media Viewer Modal for Staff/Customers */}
      <StoveMediaViewerModal
        isOpen={viewerModalOpen}
        onClose={() => setViewerModalOpen(false)}
        stoveNameOrId={selectedStoveForViewer}
        customerPhone={customerPhone}
        customerName={customerName}
      />

      {/* Stove Media Manager Modal (Admin Only) */}
      {isAdmin && (
        <StoveMediaManagerModal
          isOpen={managerModalOpen}
          onClose={() => {
            setManagerModalOpen(false);
            fetchCatalogueAndStoves();
          }}
          initialStoveId={selectedStoveForManager}
        />
      )}
    </div>
  );
};

export default StoveMediaCataloguePage;
