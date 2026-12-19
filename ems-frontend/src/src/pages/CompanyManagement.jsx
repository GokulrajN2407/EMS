import React, { useState, useEffect } from 'react';
import API from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { useAuth } from '../context/AuthContext';
import {
  Building2,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  Star,
  CreditCard,
  MapPin,
  Phone,
  Mail,
  FileText,
  X,
  RefreshCw,
  Landmark
} from 'lucide-react';

const CompanyManagement = () => {
  const { user } = useAuth();
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    address: '',
    gst: '',
    phone: '',
    email: '',
    defaultHsn: '7321',
    themeColor: '#d60000',
    isDefault: false,
    bankDetails: {
      accountName: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      branchName: ''
    }
  });

  const fetchCompanies = async () => {
    try {
      setLoading(true);
      const res = await API.get('/companies');
      if (res.data?.data) {
        setCompanies(res.data.data);
      }
    } catch (err) {
      console.error('Error fetching companies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanies();
  }, []);

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormData({
      name: '',
      address: '',
      gst: '',
      phone: '',
      email: '',
      defaultHsn: '7321',
      themeColor: '#d60000',
      isDefault: false,
      bankDetails: {
        accountName: '',
        bankName: '',
        accountNumber: '',
        ifscCode: '',
        branchName: ''
      }
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (comp) => {
    setEditingId(comp._id);
    setFormData({
      name: comp.name || '',
      address: comp.address || '',
      gst: comp.gst || '',
      phone: comp.phone || '',
      email: comp.email || '',
      defaultHsn: comp.defaultHsn || '7321',
      themeColor: comp.themeColor || '#d60000',
      isDefault: Boolean(comp.isDefault),
      bankDetails: {
        accountName: comp.bankDetails?.accountName || comp.name || '',
        bankName: comp.bankDetails?.bankName || '',
        accountNumber: comp.bankDetails?.accountNumber || '',
        ifscCode: comp.bankDetails?.ifscCode || '',
        branchName: comp.bankDetails?.branchName || ''
      }
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      alert('Company name is required');
      return;
    }

    try {
      setSubmitting(true);
      if (editingId) {
        await API.put(`/companies/${editingId}`, formData);
        setActionSuccess('Company profile updated');
      } else {
        await API.post('/companies', formData);
        setActionSuccess('New entity registered');
      }

      setModalOpen(false);
      fetchCompanies();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      alert(err.response?.data?.message || 'Error saving company');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete company profile "${name}"?`)) return;
    try {
      await API.delete(`/companies/${id}`);
      setActionSuccess('Company removed');
      fetchCompanies();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      alert(err.response?.data?.message || 'Error deleting company');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-red-50 text-[#DC2C2B] border border-red-200">
              Corporate Governance
            </span>
            <span className="text-xs text-slate-400 font-medium">9 Registered Entities</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
            Company & Entity Profiles
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure letterheads, bank accounts, GST credentials, and branding for all 9 business entities within The SM Groups.
          </p>
        </div>

        {user?.role === 'admin' && (
          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#DC2C2B] hover:bg-[#b82322] text-white rounded-xl text-xs font-bold shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Entity</span>
          </button>
        )}
      </div>

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Grid of Companies */}
      {loading ? (
        <div className="p-16 flex flex-col items-center justify-center space-y-3">
          <LogoSpinner label="Loading company profiles..." />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {companies.map((comp) => (
            <div
              key={comp._id}
              className={`bg-white rounded-2xl border p-6 shadow-xs flex flex-col justify-between space-y-5 transition-all hover:shadow-md ${
                comp.isDefault ? 'border-[#DC2C2B] ring-1 ring-[#DC2C2B]/30' : 'border-slate-200'
              }`}
            >
              <div className="space-y-4">
                {/* Top Badge & Title */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-800 font-black text-sm">
                      <Building2 className="w-5 h-5 text-slate-700" />
                    </div>
                    <div>
                      <h3 className="font-black text-slate-900 text-base leading-tight">{comp.name}</h3>
                      {comp.gst ? (
                        <span className="text-[11px] font-mono font-bold text-slate-500">GST: {comp.gst}</span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Non-GST Firm</span>
                      )}
                    </div>
                  </div>

                  {comp.isDefault && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-red-100 text-[#DC2C2B] flex items-center gap-1">
                      <Star className="w-3 h-3 fill-current" />
                      <span>Default</span>
                    </span>
                  )}
                </div>

                {/* Contact & Address */}
                <div className="text-xs text-slate-600 space-y-2 border-t border-slate-100 pt-3">
                  {comp.address && (
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2 leading-relaxed">{comp.address}</span>
                    </div>
                  )}
                  {comp.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono">{comp.phone}</span>
                    </div>
                  )}
                  {comp.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{comp.email}</span>
                    </div>
                  )}
                </div>

                {/* Bank Account Snapshot */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 text-[11px] uppercase">
                    <Landmark className="w-3.5 h-3.5 text-slate-500" />
                    <span>Bank Payment Gateway</span>
                  </div>
                  {comp.bankDetails?.bankName ? (
                    <div className="text-[11px] space-y-0.5 text-slate-600 font-mono">
                      <div>Bank: <strong className="text-slate-800">{comp.bankDetails.bankName}</strong></div>
                      <div>A/C: <strong className="text-slate-900">{comp.bankDetails.accountNumber}</strong></div>
                      <div>IFSC: <strong>{comp.bankDetails.ifscCode}</strong> ({comp.bankDetails.branchName})</div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 italic">No bank credentials configured</div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              {user?.role === 'admin' && (
                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    onClick={() => handleOpenEdit(comp)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                  {!comp.isDefault && (
                    <button
                      onClick={() => handleDelete(comp._id, comp.name)}
                      className="p-1.5 text-rose-600 hover:text-rose-800 rounded-lg hover:bg-rose-50 transition-colors"
                      title="Delete Entity"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 animate-scale-up space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-bold text-[#DC2C2B] uppercase tracking-wider">Entity Configuration</span>
                <h3 className="text-lg font-black text-slate-900">
                  {editingId ? 'Edit Entity Profile' : 'Register New Business Entity'}
                </h3>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Company / Firm Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. THE SM GROUPS / SRI TECH"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">GSTIN</label>
                  <input
                    type="text"
                    placeholder="33CGAPR5799F1Z1"
                    value={formData.gst}
                    onChange={(e) => setFormData({ ...formData, gst: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Official Phone</label>
                  <input
                    type="text"
                    placeholder="+91 9488316728"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Registered Address</label>
                <textarea
                  rows="2"
                  placeholder="2nd Floor, Om Shiva Towers, Fairlands, Salem - 636004"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              {/* Bank Details */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">Official Bank Details</span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Bank Name</label>
                    <input
                      type="text"
                      placeholder="e.g. CITY UNION BANK"
                      value={formData.bankDetails.bankName}
                      onChange={(e) => setFormData({
                        ...formData,
                        bankDetails: { ...formData.bankDetails, bankName: e.target.value }
                      })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Account Number</label>
                    <input
                      type="text"
                      placeholder="510909010317651"
                      value={formData.bankDetails.accountNumber}
                      onChange={(e) => setFormData({
                        ...formData,
                        bankDetails: { ...formData.bankDetails, accountNumber: e.target.value }
                      })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">IFSC Code</label>
                    <input
                      type="text"
                      placeholder="CIUB0000188"
                      value={formData.bankDetails.ifscCode}
                      onChange={(e) => setFormData({
                        ...formData,
                        bankDetails: { ...formData.bankDetails, ifscCode: e.target.value }
                      })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Branch Name</label>
                    <input
                      type="text"
                      placeholder="FAIRLANDS"
                      value={formData.bankDetails.branchName}
                      onChange={(e) => setFormData({
                        ...formData,
                        bankDetails: { ...formData.bankDetails, branchName: e.target.value }
                      })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isDefault"
                  checked={formData.isDefault}
                  onChange={(e) => setFormData({ ...formData, isDefault: e.target.checked })}
                  className="rounded border-slate-300 text-[#DC2C2B] focus:ring-[#DC2C2B]"
                />
                <label htmlFor="isDefault" className="text-xs font-bold text-slate-700 cursor-pointer">
                  Set as Primary / Default Billing Entity
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-[#DC2C2B] hover:bg-[#b82322] text-white rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Entity</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CompanyManagement;
