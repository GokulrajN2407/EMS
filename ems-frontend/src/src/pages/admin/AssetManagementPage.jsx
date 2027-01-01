import React, { useState, useEffect, useCallback } from 'react';
import API from '../../services/api';
import toast from 'react-hot-toast';
import {
  QrCode,
  Plus,
  Search,
  Download,
  Printer,
  Pencil,
  Trash2,
  X,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import AssetStickerCard, {
  downloadAssetStickerPng,
  printAssetStickers,
  formatStickerDate
} from '../../components/AssetStickerCard';
import {
  ASSET_BRANDS,
  DEFAULT_ASSET_BRAND,
  resolveAssetBranding
} from '../../utils/assetBrands';
import { Upload } from 'lucide-react';

const CATEGORIES = [
  'Laptop / PC',
  'Monitor / TV',
  'Printer / Scanner',
  'Furniture',
  'AC / Electrical',
  'Networking',
  'Tools / Machinery',
  'Mobile / Tablet',
  'Other'
];

const STATUSES = ['Active', 'In Use', 'Spare', 'Under Maintenance', 'Retired / Disposed'];
const CONDITIONS = ['Excellent', 'Good', 'Needs Repair', 'Damaged'];

const STATUS_BADGE = {
  Active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'In Use': 'bg-blue-50 text-blue-800 border-blue-200',
  Spare: 'bg-slate-100 text-slate-700 border-slate-300',
  'Under Maintenance': 'bg-amber-50 text-amber-800 border-amber-200',
  'Retired / Disposed': 'bg-rose-50 text-rose-700 border-rose-200'
};

const todayInput = () => new Date().toISOString().slice(0, 10);

const emptyForm = (nextId = 'TSMG-AS-001') => ({
  assetId: nextId,
  name: '',
  category: 'Laptop / PC',
  brand: '',
  model: '',
  serialNumber: '',
  purchaseDate: todayInput(),
  purchaseValue: '',
  vendor: '',
  warrantyUntil: '',
  location: 'Salem Office',
  assignedTo: '',
  department: '',
  condition: 'Good',
  status: 'Active',
  companyKey: DEFAULT_ASSET_BRAND.key,
  companyName: DEFAULT_ASSET_BRAND.name,
  companyLogo: DEFAULT_ASSET_BRAND.logo,
  footerText: DEFAULT_ASSET_BRAND.footerText,
  notes: ''
});

export default function AssetManagementPage() {
  const [assets, setAssets] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, maintenance: 0, spare: 0, totalValue: 0 });
  const [nextAssetId, setNextAssetId] = useState('TSMG-AS-001');
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Add / Edit Modal (with live Sticker Preview!)
  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [form, setForm] = useState(emptyForm('TSMG-AS-001'));
  const [saving, setSaving] = useState(false);

  // Full Sticker Preview Modal
  const [stickerAsset, setStickerAsset] = useState(null);

  const loadAssets = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (catFilter) params.category = catFilter;
      if (statusFilter) params.status = statusFilter;

      const res = await API.get('/assets', { params, headers: { 'x-skip-cache': 'true' } });
      setAssets(res.data?.data || []);
      if (res.data?.stats) setStats(res.data.stats);
      if (res.data?.nextAssetId) setNextAssetId(res.data.nextAssetId);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load office assets');
    } finally {
      setLoading(false);
    }
  }, [search, catFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => loadAssets(), 180);
    return () => clearTimeout(t);
  }, [loadAssets]);

  const openAddModal = () => {
    setEditingAsset(null);
    setForm(emptyForm(nextAssetId));
    setFormOpen(true);
  };

  const openEditModal = (asset) => {
    const branding = resolveAssetBranding(asset);
    setEditingAsset(asset);
    setForm({
      assetId: asset.assetId || '',
      name: asset.name || '',
      category: asset.category || 'Laptop / PC',
      brand: asset.brand || '',
      model: asset.model || '',
      serialNumber: asset.serialNumber || '',
      purchaseDate: asset.purchaseDate ? String(asset.purchaseDate).slice(0, 10) : todayInput(),
      purchaseValue: asset.purchaseValue ?? '',
      vendor: asset.vendor || '',
      warrantyUntil: asset.warrantyUntil ? String(asset.warrantyUntil).slice(0, 10) : '',
      location: asset.location || 'Salem Office',
      assignedTo: asset.assignedTo || '',
      department: asset.department || '',
      condition: asset.condition || 'Good',
      status: asset.status || 'Active',
      companyKey: branding.companyKey,
      companyName: branding.companyName,
      companyLogo: branding.companyLogo,
      footerText: branding.footerText,
      notes: asset.notes || ''
    });
    setFormOpen(true);
  };

  // Switching company logo auto-updates Footer Text + next Asset ID for that brand prefix!
  const handleSelectBrand = async (brandObj) => {
    setForm((prev) => ({
      ...prev,
      companyKey: brandObj.key,
      companyName: brandObj.name,
      companyLogo: brandObj.logo,
      footerText: brandObj.footerText
    }));
    try {
      const res = await API.get('/assets/next-id', {
        params: { prefix: brandObj.prefix },
        headers: { 'x-skip-cache': 'true' }
      });
      if (res.data?.nextAssetId) {
        setForm((prev) => ({ ...prev, assetId: res.data.nextAssetId }));
      }
    } catch {
      setForm((prev) => ({ ...prev, assetId: `${brandObj.prefix}001` }));
    }
  };

  const handleCustomLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file (PNG, JPG, WebP)');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo image must be under 2 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        companyKey: 'custom',
        companyLogo: String(reader.result || '')
      }));
      toast.success('Custom logo loaded into sticker preview!');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Please enter Asset Name');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        purchaseValue: Number(form.purchaseValue) || 0,
        warrantyUntil: form.warrantyUntil || null
      };

      if (editingAsset) {
        const res = await API.put(`/assets/${editingAsset._id}`, payload);
        toast.success(res.data?.message || 'Asset updated');
        setFormOpen(false);
        loadAssets();
      } else {
        const res = await API.post('/assets', payload);
        toast.success(res.data?.message || 'Asset added & QR sticker ready!');
        setFormOpen(false);
        setStickerAsset(res.data?.data || null);
        loadAssets();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save asset');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (asset) => {
    if (!window.confirm(`Delete asset ${asset.assetId} (${asset.name}) permanently?`)) return;
    try {
      await API.delete(`/assets/${asset._id}`);
      toast.success(`Deleted ${asset.assetId}`);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(asset._id);
        return next;
      });
      loadAssets();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete asset');
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === assets.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(assets.map((a) => a._id)));
    }
  };

  const handleBulkPrint = async () => {
    const chosen = assets.filter((a) => selectedIds.has(a._id));
    if (!chosen.length) {
      toast.error('Select at least one asset to print stickers');
      return;
    }
    try {
      await printAssetStickers(chosen);
    } catch {
      toast.error('Failed to prepare sticker print sheet');
    }
  };

  const handleDownloadOne = async (asset) => {
    try {
      await downloadAssetStickerPng(asset);
      toast.success(`Downloaded ${asset.assetId}_Sticker.png`);
    } catch {
      toast.error('Failed to generate sticker PNG');
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <QrCode className="w-6 h-6 text-[#DC2C2B]" />
            Office Assets &amp; QR Stickers
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Add any office asset — auto-generates unique <strong>TSMG-AS-XXX</strong> ID, scannable QR code &amp; printable SM Groups sticker.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleBulkPrint}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Selected ({selectedIds.size})
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Asset
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Assets', value: stats.total, cls: 'text-slate-900' },
          { label: 'Active / In Use', value: stats.active, cls: 'text-emerald-700' },
          { label: 'Under Maintenance', value: stats.maintenance, cls: 'text-amber-700' },
          { label: 'Total Value', value: `₹${(Number(stats.totalValue) || 0).toLocaleString('en-IN')}`, cls: 'text-blue-700' }
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-slate-600">{k.label}</div>
            <div className={`text-2xl font-bold mt-1 tabular-nums ${k.cls}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Asset ID, name, serial no, location, assigned staff..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-500"
          />
        </div>
        <div className="md:col-span-3">
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
            <option value="">All Statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="md:col-span-2 flex gap-2">
          <button type="button" onClick={loadAssets} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Assets Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading office assets...</div>
        ) : assets.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-base font-semibold text-slate-800">No office assets added yet</p>
            <p className="text-sm text-slate-500">Click <strong>Add Asset</strong> to register your first item and generate its QR sticker automatically.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                <tr>
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={assets.length > 0 && selectedIds.size === assets.length}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300"
                    />
                  </th>
                  <th className="px-4 py-3">Asset ID</th>
                  <th className="px-4 py-3">Asset Name &amp; Details</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Location / Assigned</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Sticker &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assets.map((asset) => (
                  <tr key={asset._id} className="hover:bg-slate-50/70 align-middle">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(asset._id)}
                        onChange={() => toggleSelect(asset._id)}
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="px-4 py-3 font-extrabold text-slate-900 whitespace-nowrap">
                      <div>{asset.assetId}</div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <img
                          src={resolveAssetBranding(asset).companyLogo}
                          alt=""
                          className="h-4 max-w-[54px] object-contain"
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{asset.name}</div>
                      <div className="text-xs text-slate-500">
                        {asset.category}
                        {asset.brand || asset.model ? ` · ${[asset.brand, asset.model].filter(Boolean).join(' ')}` : ''}
                        {asset.serialNumber ? ` · S/N: ${asset.serialNumber}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {formatStickerDate(asset.purchaseDate)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-800">{asset.location || '—'}</div>
                      {asset.assignedTo && <div className="text-slate-500">{asset.assignedTo}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full border text-xs font-semibold ${STATUS_BADGE[asset.status] || STATUS_BADGE.Active}`}>
                        {asset.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setStickerAsset(asset)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" /> Sticker
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadOne(asset)}
                          title="Download Sticker PNG"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(asset)}
                          title="Edit Asset"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(asset)}
                          title="Delete Asset"
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Add / Edit Asset Modal with LIVE Real-Time QR Sticker Preview */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setFormOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between z-10">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingAsset ? `Edit Asset (${editingAsset.assetId})` : 'Add New Office Asset'}
                </h2>
                <p className="text-xs text-slate-500">Live QR sticker updates automatically as you type.</p>
              </div>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Form */}
              <div className="lg:col-span-7 space-y-4">
                {/* Company / Sticker Logo Switcher */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      Sticker Company Logo (Auto-updates Asset ID &amp; Footer)
                    </span>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                      <Upload className="w-3 h-3" /> Upload Logo
                      <input type="file" accept="image/*" onChange={handleCustomLogoUpload} className="hidden" />
                    </label>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {ASSET_BRANDS.map((b) => {
                      const active = form.companyKey === b.key;
                      return (
                        <button
                          key={b.key}
                          type="button"
                          onClick={() => handleSelectBrand(b)}
                          className={`flex flex-col items-center justify-center p-2 rounded-xl border bg-white transition cursor-pointer ${
                            active
                              ? 'border-[#DC2C2B] ring-2 ring-red-100'
                              : 'border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <img src={b.logo} alt={b.shortName} className="h-7 max-w-full object-contain" />
                          <span className="text-[10px] font-semibold text-slate-700 mt-1 truncate max-w-full">
                            {b.shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Sticker Footer Text</label>
                    <input
                      type="text"
                      value={form.footerText}
                      onChange={(e) => setForm({ ...form, footerText: e.target.value.toUpperCase() })}
                      placeholder="PROPERTY OF THE SM GROUPS®"
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold uppercase bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Asset ID (Auto by Brand)</label>
                    <input
                      type="text"
                      value={form.assetId}
                      onChange={(e) => setForm({ ...form, assetId: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold"
                    />
                    {editingAsset && form.assetId !== editingAsset.assetId && (
                      <p className="text-[10px] text-amber-700 mt-0.5">ID changed — reprint old sticker after saving.</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Asset Name *</label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Laptop, HP Printer, Office Chair"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Date (Printed on Sticker)</label>
                    <input
                      type="date"
                      value={form.purchaseDate}
                      onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                    <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Brand</label>
                    <input type="text" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="e.g. Dell, HP, Lenovo" className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Model</label>
                    <input type="text" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="e.g. Latitude 5420" className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Serial Number</label>
                    <input type="text" value={form.serialNumber} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} placeholder="Optional S/N" className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Purchase Value (₹)</label>
                    <input type="number" min="0" value={form.purchaseValue} onChange={(e) => setForm({ ...form, purchaseValue: e.target.value })} placeholder="e.g. 45000" className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Location</label>
                    <input type="text" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Salem Office - IT Bay" className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Assigned To</label>
                    <input type="text" value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} placeholder="Staff name or room" className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                    <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Condition</label>
                    <select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                      {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Notes (Optional)</label>
                  <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Warranty details, vendor contact, accessories..." className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                </div>
              </div>

              {/* Right Live Sticker Preview */}
              <div className="lg:col-span-5 flex flex-col justify-between bg-[#F4F3EF] border border-slate-200 rounded-2xl p-4 space-y-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">
                    Live Sticker Preview (Auto QR)
                  </div>
                  <AssetStickerCard asset={form} />
                  <p className="text-xs text-slate-500 mt-2.5">
                    Scanning this QR opens: <strong className="text-slate-700">/asset/{(form.assetId || 'TSMG-AS-001').toUpperCase()}</strong>
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-300">
                  <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">
                    {saving ? 'Saving...' : editingAsset ? 'Update Asset' : 'Save & Generate Sticker'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Sticker Preview / Download / Print Modal */}
      {stickerAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setStickerAsset(null)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Asset Sticker Ready — {stickerAsset.assetId}</h3>
                <p className="text-xs text-slate-500">{stickerAsset.name} · High-resolution 1600×800 PNG for clean sticker printing</p>
              </div>
              <button type="button" onClick={() => setStickerAsset(null)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="bg-[#F4F3EF] p-5 rounded-xl border border-slate-200">
              <AssetStickerCard asset={stickerAsset} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <a
                href={`/asset/${encodeURIComponent(stickerAsset.assetId)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Test QR Scan Page
              </a>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => printAssetStickers([stickerAsset])}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Print Sticker
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadOne(stickerAsset)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-sm font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Download PNG
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
