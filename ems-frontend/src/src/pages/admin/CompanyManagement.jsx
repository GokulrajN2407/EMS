import React, { useState } from 'react';
import { Plus, Edit2, Trash2, X, Save, Building, Image, Upload, UploadCloud, FileText, Percent, Tag, QrCode } from 'lucide-react';
import api from '../../services/api';
import { useCompany } from '../../store/CompanyContext';
import toast from 'react-hot-toast';

const getImageUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('blob:') || path.startsWith('data:')) return path;
  if (path.startsWith('http://') || path.startsWith('https://')) return encodeURI(path);
  const backendUrl = import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5004';
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (cleanPath.startsWith('/uploads')) return `${backendUrl}${encodeURI(cleanPath)}`;
  return encodeURI(import.meta.env.BASE_URL + cleanPath.replace(/^\//, ''));
};

const CompanyManagement = () => {
  const { companies, fetchCompanies } = useCompany();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    gst: '',
    phone: '',
    email: '',
    themeColor: '#d60000',
    defaultHsn: '7321',
    defaultGstRate: 0,
    defaultDiscount: 0,
    bankDetails: {
      accountName: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      branchName: ''
    }
  });

  const [files, setFiles] = useState({
    logo: null,
    signature: null,
    upiQr: null
  });

  const [logoPreview, setLogoPreview] = useState('');
  const [signaturePreview, setSignaturePreview] = useState('');
  const [upiQrPreview, setUpiQrPreview] = useState('');
  const [deleteLogoFlag, setDeleteLogoFlag] = useState(false);
  const [deleteSignatureFlag, setDeleteSignatureFlag] = useState(false);
  const [deleteUpiQrFlag, setDeleteUpiQrFlag] = useState(false);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name.startsWith('bank_')) {
      const field = name.split('_')[1];
      setFormData(prev => ({
        ...prev,
        bankDetails: {
          ...prev.bankDetails,
          [field]: value
        }
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };

  const [dragActive, setDragActive] = useState({ logo: false, signature: false, upiQr: false });

  const processFile = (type, selectedFile) => {
    if (!selectedFile) return;
    if (!selectedFile.type.startsWith('image/')) {
      toast.error('Please upload an image file (PNG, JPG, SVG, WebP)');
      return;
    }
    const previewUrl = URL.createObjectURL(selectedFile);
    if (type === 'logo') {
      setFiles(prev => ({ ...prev, logo: selectedFile }));
      setLogoPreview(previewUrl);
      setDeleteLogoFlag(false);
    } else if (type === 'signature') {
      setFiles(prev => ({ ...prev, signature: selectedFile }));
      setSignaturePreview(previewUrl);
      setDeleteSignatureFlag(false);
    } else if (type === 'upiQr') {
      setFiles(prev => ({ ...prev, upiQr: selectedFile }));
      setUpiQrPreview(previewUrl);
      setDeleteUpiQrFlag(false);
    }
  };

  const handleFileChange = (type, e) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      processFile(type, selectedFile);
    }
  };

  const handleDrag = (type, e, active) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(prev => ({ ...prev, [type]: active }));
  };

  const handleDrop = (type, e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(prev => ({ ...prev, [type]: false }));
    const selectedFile = e.dataTransfer?.files?.[0];
    if (selectedFile) {
      processFile(type, selectedFile);
    }
  };

  const handleRemoveImage = (type) => {
    if (type === 'logo') {
      setFiles(prev => ({ ...prev, logo: null }));
      setLogoPreview('');
      setDeleteLogoFlag(true);
    } else if (type === 'signature') {
      setFiles(prev => ({ ...prev, signature: null }));
      setSignaturePreview('');
      setDeleteSignatureFlag(true);
    } else if (type === 'upiQr') {
      setFiles(prev => ({ ...prev, upiQr: null }));
      setUpiQrPreview('');
      setDeleteUpiQrFlag(true);
    }
  };

  const openModal = (company = null) => {
    if (company) {
      setEditingId(company._id || null);
      setFormData({
        name: company.name || '',
        address: company.address || '',
        gst: company.gst || '',
        phone: company.phone || '',
        email: company.email || '',
        themeColor: company.themeColor || '#d60000',
        defaultHsn: company.defaultHsn || '7321',
        defaultGstRate: company.defaultGstRate !== undefined ? company.defaultGstRate : 0,
        defaultDiscount: company.defaultDiscount !== undefined ? company.defaultDiscount : 0,
        bankDetails: {
          accountName: company.bankDetails?.accountName || '',
          bankName: company.bankDetails?.bankName || '',
          accountNumber: company.bankDetails?.accountNumber || '',
          ifscCode: company.bankDetails?.ifscCode || '',
          branchName: company.bankDetails?.branchName || ''
        }
      });
      setFiles({ logo: null, signature: null, upiQr: null });
      setLogoPreview(company.logo ? getImageUrl(company.logo) : '');
      setSignaturePreview(company.signature ? getImageUrl(company.signature) : '');
      setUpiQrPreview(company.upiQr ? getImageUrl(company.upiQr) : '');
      setDeleteLogoFlag(false);
      setDeleteSignatureFlag(false);
      setDeleteUpiQrFlag(false);
    } else {
      setEditingId(null);
      setFormData({
        name: '',
        address: '',
        gst: '',
        phone: '',
        email: '',
        themeColor: '#d60000',
        defaultHsn: '7321',
        defaultGstRate: 0,
        defaultDiscount: 0,
        bankDetails: {
          accountName: '',
          bankName: '',
          accountNumber: '',
          ifscCode: '',
          branchName: ''
        }
      });
      setFiles({ logo: null, signature: null, upiQr: null });
      setLogoPreview('');
      setSignaturePreview('');
      setUpiQrPreview('');
      setDeleteLogoFlag(false);
      setDeleteSignatureFlag(false);
      setDeleteUpiQrFlag(false);
    }
    setIsModalOpen(true);
  };

  const closeModal = () => setIsModalOpen(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const data = new FormData();
      data.append('name', formData.name);
      data.append('address', formData.address);
      data.append('gst', formData.gst);
      data.append('phone', formData.phone);
      data.append('email', formData.email);
      data.append('themeColor', formData.themeColor);
      data.append('defaultHsn', formData.defaultHsn || '7321');
      data.append('defaultGstRate', formData.defaultGstRate !== undefined && formData.defaultGstRate !== '' ? formData.defaultGstRate : 0);
      data.append('defaultDiscount', formData.defaultDiscount !== undefined && formData.defaultDiscount !== '' ? formData.defaultDiscount : 0);
      data.append('bankDetails', JSON.stringify(formData.bankDetails));

      if (files.logo) {
        data.append('logo', files.logo);
      } else if (deleteLogoFlag || !logoPreview) {
        data.append('deleteLogo', 'true');
        data.append('logo', '');
      }

      if (files.signature) {
        data.append('signature', files.signature);
      } else if (deleteSignatureFlag || !signaturePreview) {
        data.append('deleteSignature', 'true');
        data.append('signature', '');
      }

      if (files.upiQr) {
        data.append('upiQr', files.upiQr);
      } else if (deleteUpiQrFlag || !upiQrPreview) {
        data.append('deleteUpiQr', 'true');
        data.append('upiQr', '');
      }

      if (editingId) {
        await api.put(`/companies/${editingId}`, data, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success("Company updated successfully");
      } else {
        await api.post('/companies', data, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success("Company added successfully");
      }
      
      await fetchCompanies();
      closeModal();
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Operation failed");
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this company?")) {
      try {
        await api.delete(`/companies/${id}`);
        toast.success("Company deleted successfully");
        fetchCompanies();
      } catch (error) {
        toast.error("Failed to delete company");
      }
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Page Header Container — 100% Ultra-Sharp High-Contrast Panel */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#DC2C2B]" />
        <div className="space-y-2 z-10 pl-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[#DC2C2B] text-white shadow-2xs">
              <Building className="w-3.5 h-3.5 text-white" />
              CORPORATE MASTER
            </span>
            <span className="text-slate-300 font-bold">•</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-slate-100 text-slate-800 border border-slate-200 shadow-2xs">
              {companies.length} Registered Entities
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight leading-none">
            Company Management
          </h1>
          <p className="text-xs font-medium text-slate-600 leading-relaxed max-w-2xl">
            Configure registered company profiles, GSTIN details, default tax rules, bank account routing, and invoice branding.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap justify-start md:justify-end shrink-0 z-10">
          <button
            onClick={() => openModal()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#DC2C2B] hover:bg-[#C52221] text-white text-xs font-black rounded-xl shadow-md shadow-[#DC2C2B]/30 border border-[#B91C1C] transition-all hover:scale-[1.02] active:scale-95"
          >
            <Plus className="w-4 h-4 text-white" />
            <span>Add Entity</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {companies.map((company) => (
          <div key={company._id || company.name} className="bg-white rounded-2xl border-2 border-slate-300 hover:border-[#DC2C2B] hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between">
            <div>
              <div className="h-1.5 w-full" style={{ backgroundColor: company.themeColor || '#DC2C2B' }}></div>
              <div className="p-5">
                <div className="flex items-start gap-3.5 mb-4">
                  {company.logo ? (
                    <img src={getImageUrl(company.logo)} alt={company.name} className="h-11 w-11 object-contain rounded-lg p-1 bg-slate-50 border border-slate-200" />
                  ) : (
                    <div className="h-11 w-11 rounded-xl bg-red-50 text-[#DC2C2B] border border-red-200 flex items-center justify-center font-black text-xs shrink-0">
                      {company.name.substring(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 className="font-black text-sm text-slate-950 leading-snug">{company.name}</h3>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">GSTIN: {company.gst || 'UNREGISTERED'}</p>
                  </div>
                </div>
                
                <div className="text-xs text-slate-600 space-y-1.5 mb-4">
                  <p className="line-clamp-2 text-[11px] text-slate-500 font-medium">{company.address || 'No registered address.'}</p>
                  <p className="text-[11px] font-medium"><span className="font-bold text-slate-700">Email:</span> {company.email || '--'}</p>
                  <p className="text-[11px] font-medium"><span className="font-bold text-slate-700">Phone:</span> {company.phone || '--'}</p>
                  
                  {/* Tax & Defaults Badges */}
                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5 text-[10px]">
                    <span className="bg-slate-100 text-slate-800 font-extrabold px-2 py-0.5 rounded-md border border-slate-200 flex items-center gap-1">
                      <Tag size={10} /> HSN: {company.defaultHsn || '7321'}
                    </span>
                    <span className="bg-emerald-50 text-emerald-800 font-extrabold px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1">
                      <Percent size={10} /> GST: {company.defaultGstRate !== undefined ? company.defaultGstRate : 0}%
                    </span>
                    <span className="bg-purple-50 text-purple-800 font-extrabold px-2 py-0.5 rounded-md border border-purple-200 flex items-center gap-1">
                      Disc: {company.defaultDiscount !== undefined ? company.defaultDiscount : 0}%
                    </span>
                    {company.upiQr ? (
                      <span className="bg-emerald-50 text-emerald-800 font-extrabold px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1" title="UPI QR Code is active">
                        <QrCode size={10} /> UPI QR
                      </span>
                    ) : (
                      <span className="bg-slate-50 text-slate-400 font-bold px-2 py-0.5 rounded-md border border-slate-200 flex items-center gap-1" title="No UPI QR Code">
                        <QrCode size={10} /> No QR
                      </span>
                    )}
                  </div>

                  {/* Bank Details section */}
                  <div className="mt-3 pt-3 border-t border-slate-100 bg-slate-50/80 p-3 rounded-xl text-xs space-y-0.5 border border-slate-200/60">
                    <p className="font-black text-slate-900 text-[10px] uppercase tracking-wider mb-1">Settlement Bank</p>
                    <p className="text-[11px]"><span className="font-bold text-slate-700">Bank:</span> {company.bankDetails?.bankName || '--'}</p>
                    <p className="text-[11px]"><span className="font-bold text-slate-700">A/C:</span> {company.bankDetails?.accountNumber || '--'}</p>
                    <p className="text-[11px]"><span className="font-bold text-slate-700">IFSC:</span> {company.bankDetails?.ifscCode || '--'}</p>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="flex gap-2 justify-end px-5 py-3 border-t border-slate-100 bg-slate-50/50">
              <button
                onClick={() => openModal(company)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-900 text-xs font-extrabold rounded-lg border border-slate-300 shadow-2xs transition-all"
              >
                <Edit2 size={13} /> Edit Entity
              </button>
              {company._id && (
                <button
                  onClick={() => handleDelete(company._id)}
                  className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition-colors"
                  title="Delete Company"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b px-6 py-4 flex justify-between items-center z-10">
              <h2 className="text-xl font-bold text-slate-800">{editingId ? 'Edit Company' : 'Add Company'}</h2>
              <button onClick={closeModal} className="text-gray-500 hover:bg-gray-100 p-2 rounded-lg transition">
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Basic Details */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg border-b pb-2 text-slate-800">Basic Details</h3>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Company Name *</label>
                    <input required type="text" name="name" value={formData.name} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                    <textarea name="address" value={formData.address} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" rows="3" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">GST Number</label>
                    <input type="text" name="gst" value={formData.gst} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                      <input type="text" name="phone" value={formData.phone} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                      <input type="email" name="email" value={formData.email} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Theme Color</label>
                    <div className="flex gap-3 items-center">
                      <input type="color" name="themeColor" value={formData.themeColor} onChange={handleInputChange} className="w-10 h-10 border-0 p-0 rounded cursor-pointer" />
                      <span className="text-sm font-mono text-slate-700 font-semibold">{formData.themeColor}</span>
                    </div>
                  </div>

                  {/* ── Tax & Billing Defaults (HSN, GST, Discount) ── */}
                  <div className="pt-3 border-t border-slate-200">
                    <h4 className="font-bold text-sm text-slate-800 mb-2 flex items-center gap-1.5">
                      <FileText size={15} className="text-blue-600" />
                      Tax & Billing Defaults
                    </h4>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1 uppercase tracking-wide">
                          HSN Code
                        </label>
                        <input
                          type="text"
                          name="defaultHsn"
                          value={formData.defaultHsn}
                          onChange={handleInputChange}
                          placeholder="e.g. 7321"
                          className="w-full border rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1 uppercase tracking-wide">
                          GST (%)
                        </label>
                        <input
                          type="number"
                          name="defaultGstRate"
                          value={formData.defaultGstRate}
                          onChange={handleInputChange}
                          min="0"
                          max="100"
                          step="0.01"
                          placeholder="e.g. 18"
                          className="w-full border rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1 uppercase tracking-wide">
                          Discount (%)
                        </label>
                        <input
                          type="number"
                          name="defaultDiscount"
                          value={formData.defaultDiscount}
                          onChange={handleInputChange}
                          min="0"
                          max="100"
                          step="0.01"
                          placeholder="e.g. 5"
                          className="w-full border rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bank Details & Files */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg border-b pb-2 text-slate-800">Bank Details</h3>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Account Name</label>
                    <input type="text" name="bank_accountName" value={formData.bankDetails.accountName} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name</label>
                    <input type="text" name="bank_bankName" value={formData.bankDetails.bankName} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Account Number</label>
                    <input type="text" name="bank_accountNumber" value={formData.bankDetails.accountNumber} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">IFSC Code</label>
                    <input type="text" name="bank_ifscCode" value={formData.bankDetails.ifscCode} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Branch Name</label>
                    <input type="text" name="bank_branchName" value={formData.bankDetails.branchName || ''} onChange={handleInputChange} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                  </div>

                  {/* Modern Logo & Signature Upload Box */}
                  <h3 className="font-semibold text-lg border-b pb-2 mt-6 text-slate-800 flex items-center gap-2">
                    <Image size={18} className="text-blue-600" />
                    Company Logo & Signature
                  </h3>

                  {/* Company Logo Section */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Company Logo</label>
                    {logoPreview ? (
                      <div 
                        onDragOver={(e) => handleDrag('logo', e, true)}
                        onDragLeave={(e) => handleDrag('logo', e, false)}
                        onDrop={(e) => handleDrop('logo', e)}
                        className={`border-2 rounded-xl p-3 flex items-center justify-between shadow-sm transition-all ${
                          dragActive.logo ? 'border-blue-500 bg-blue-50/70 border-dashed scale-[1.01]' : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="h-14 w-20 bg-white rounded-lg border border-slate-200 flex items-center justify-center p-1 shadow-inner overflow-hidden">
                            <img src={logoPreview} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-700">{dragActive.logo ? 'Drop new logo here' : 'Logo Uploaded'}</p>
                            <p className="text-[11px] text-slate-500">{dragActive.logo ? 'Release mouse to replace' : 'Visible on invoices & quotations'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="cursor-pointer px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-sm transition">
                            Change
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange('logo', e)} />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveImage('logo')}
                            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg border border-red-200 transition"
                            title="Delete Logo"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label 
                        onDragOver={(e) => handleDrag('logo', e, true)}
                        onDragLeave={(e) => handleDrag('logo', e, false)}
                        onDrop={(e) => handleDrop('logo', e)}
                        className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition group ${
                          dragActive.logo 
                            ? 'border-blue-500 bg-blue-50 scale-[1.01] shadow-inner text-blue-600' 
                            : 'border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 bg-slate-50/50'
                        }`}
                      >
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange('logo', e)} />
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center transition shadow-sm mb-2 ${
                          dragActive.logo ? 'bg-blue-600 text-white' : 'bg-blue-100 text-blue-600 group-hover:scale-110'
                        }`}>
                          <UploadCloud size={20} className="stroke-[2.5]" />
                        </div>
                        <span className="text-sm font-semibold text-slate-700">
                          {dragActive.logo ? 'Drop Logo Image Here' : 'Upload Company Logo'}
                        </span>
                        <span className="text-xs text-slate-400 mt-0.5">Drag & drop or click to browse (PNG, JPG, SVG, WebP up to 5MB)</span>
                      </label>
                    )}
                  </div>

                  {/* Authorized Signature Section */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Authorized Signature</label>
                    {signaturePreview ? (
                      <div 
                        onDragOver={(e) => handleDrag('signature', e, true)}
                        onDragLeave={(e) => handleDrag('signature', e, false)}
                        onDrop={(e) => handleDrop('signature', e)}
                        className={`border-2 rounded-xl p-3 flex items-center justify-between shadow-sm transition-all ${
                          dragActive.signature ? 'border-blue-500 bg-blue-50/70 border-dashed scale-[1.01]' : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="h-14 w-20 bg-white rounded-lg border border-slate-200 flex items-center justify-center p-1 shadow-inner overflow-hidden">
                            <img src={signaturePreview} alt="Authorized Signature" className="max-h-full max-w-full object-contain" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-700">{dragActive.signature ? 'Drop new signature here' : 'Signature Uploaded'}</p>
                            <p className="text-[11px] text-slate-500">{dragActive.signature ? 'Release mouse to replace' : 'Visible on invoices & quotations'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="cursor-pointer px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-sm transition">
                            Change
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange('signature', e)} />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveImage('signature')}
                            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg border border-red-200 transition"
                            title="Delete Signature"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label 
                        onDragOver={(e) => handleDrag('signature', e, true)}
                        onDragLeave={(e) => handleDrag('signature', e, false)}
                        onDrop={(e) => handleDrop('signature', e)}
                        className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition group ${
                          dragActive.signature 
                            ? 'border-blue-500 bg-blue-50 scale-[1.01] shadow-inner text-blue-600' 
                            : 'border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 bg-slate-50/50'
                        }`}
                      >
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange('signature', e)} />
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center transition shadow-sm mb-2 ${
                          dragActive.signature ? 'bg-blue-600 text-white' : 'bg-blue-100 text-blue-600 group-hover:scale-110'
                        }`}>
                          <UploadCloud size={20} className="stroke-[2.5]" />
                        </div>
                        <span className="text-sm font-semibold text-slate-700">
                          {dragActive.signature ? 'Drop Signature Image Here' : 'Upload Authorized Signature'}
                        </span>
                        <span className="text-xs text-slate-400 mt-0.5">Drag & drop or click to browse (Transparent PNG recommended)</span>
                      </label>
                    )}
                  </div>

                  {/* UPI QR Code Section */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                      <QrCode size={15} className="text-emerald-600" />
                      UPI QR Code
                      <span className="text-[11px] font-normal text-slate-400">(Printed on Invoices & Quotations)</span>
                    </label>
                    {upiQrPreview ? (
                      <div 
                        onDragOver={(e) => handleDrag('upiQr', e, true)}
                        onDragLeave={(e) => handleDrag('upiQr', e, false)}
                        onDrop={(e) => handleDrop('upiQr', e)}
                        className={`border-2 rounded-xl p-3 flex items-center justify-between shadow-sm transition-all ${
                          dragActive.upiQr ? 'border-emerald-500 bg-emerald-50/70 border-dashed scale-[1.01]' : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="h-14 w-14 bg-white rounded-lg border border-slate-200 flex items-center justify-center p-1 shadow-inner overflow-hidden">
                            <img src={upiQrPreview} alt="UPI QR Code" className="max-h-full max-w-full object-contain" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-700">{dragActive.upiQr ? 'Drop new QR code here' : 'UPI QR Uploaded'}</p>
                            <p className="text-[11px] text-slate-500">{dragActive.upiQr ? 'Release mouse to replace' : 'Displayed in Bank Details box for Scan & Pay'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="cursor-pointer px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-sm transition">
                            Change
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange('upiQr', e)} />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveImage('upiQr')}
                            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg border border-red-200 transition"
                            title="Delete UPI QR Code"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label 
                        onDragOver={(e) => handleDrag('upiQr', e, true)}
                        onDragLeave={(e) => handleDrag('upiQr', e, false)}
                        onDrop={(e) => handleDrop('upiQr', e)}
                        className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition group ${
                          dragActive.upiQr 
                            ? 'border-emerald-500 bg-emerald-50 scale-[1.01] shadow-inner text-emerald-600' 
                            : 'border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/40 bg-slate-50/50'
                        }`}
                      >
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChange('upiQr', e)} />
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center transition shadow-sm mb-2 ${
                          dragActive.upiQr ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-600 group-hover:scale-110'
                        }`}>
                          <UploadCloud size={20} className="stroke-[2.5]" />
                        </div>
                        <span className="text-sm font-semibold text-slate-700">
                          {dragActive.upiQr ? 'Drop UPI QR Image Here' : 'Upload UPI QR Code Image'}
                        </span>
                        <span className="text-xs text-slate-400 mt-0.5">Drag & drop or click to browse (Square QR image recommended)</span>
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-6 border-t mt-6">
                <button type="button" onClick={closeModal} className="px-4 py-2 border rounded-lg hover:bg-gray-50 text-slate-700 font-medium transition">
                  Cancel
                </button>
                <button type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 font-medium shadow transition">
                  <Save size={18} /> Save Company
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
