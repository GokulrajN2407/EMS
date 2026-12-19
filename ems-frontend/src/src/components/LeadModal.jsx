import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import API from '../services/api';
import { STOVE_PRODUCTS, findStoveProduct } from '../constants/stoveProducts';
import StoveMediaViewerModal from './StoveMediaViewerModal';
import CityLocationInput from './CityLocationInput';
import { formatPhoneNumber, getPureDigits } from '../utils/phoneUtils';
import { 
  X, 
  User, 
  Phone, 
  MapPin, 
  ShoppingBag, 
  Flame, 
  Tag, 
  FileText, 
  Calendar, 
  AlertCircle, 
  AlertTriangle,
  Loader2,
  Users,
  Truck,
  Upload,
  CheckCircle2
} from 'lucide-react';
import { getLeadBillUrl } from '../utils/stoveMediaUtils';
import { getCachedSriTechProducts, fetchSriTechLiveCached } from '../utils/sritechCache';

export const PURCHASE_PURPOSES = [
  'Home / Personal Use',
  'Hotel / Restaurant',
  'Catering',
  'Commercial Use',
  'Reselling / Dealer',
  'Other'
];

export const LEAD_STATUSES = [
  'New Lead',
  'Contacted',
  'Interested',
  'Follow-up Required',
  'Order Confirmed',
  'Converted',
  'Delivered',
  'Not Interested'
];

export const DELIVERY_METHODS = [
  'Shiprocket',
  'ST Courier',
  'Professional Couriers',
  'VRL Logistics',
  'Direct Pickup / Own Transport',
  'Other Courier / Transport'
];

const getTodayDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const LeadModal = ({ 
  isOpen, 
  onClose, 
  onSaved, 
  lead = null, 
  isAdmin = false,
  currentUser = null 
}) => {
  const isEdit = Boolean(lead?._id);

  const [formData, setFormData] = useState({
    customerName: '',
    phoneNumber: '',
    customerLocation: '',
    purchasePurpose: 'Home / Personal Use',
    stoveModel: '',
    customStovePrice: '',
    isCustomizedStove: false,
    customStoveNote: '',
    status: 'New Lead',
    remarks: '',
    leadDate: getTodayDateString(),
    nextFollowUpDate: '',
    assignedTo: '',
    deliveryMethod: '',
    trackingNumber: '',
    deliveryNotes: '',
    billFile: null,
    existingBill: null
  });

  const [marketingEmployees, setMarketingEmployees] = useState([]);
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [isMediaViewerOpen, setIsMediaViewerOpen] = useState(false);
  const [sriTechStoves, setSriTechStoves] = useState(() => getCachedSriTechProducts());

  useEffect(() => {
    let active = true;
    fetchSriTechLiveCached().then((list) => {
      if (active && list.length > 0) setSriTechStoves(list);
    });
    return () => { active = false; };
  }, []);

  const checkDebounceTimer = useRef(null);

  // Initialize form data when modal opens or lead prop changes
  useEffect(() => {
    if (lead) {
      setFormData({
        customerName: lead.customerName || '',
        phoneNumber: lead.phoneNumber ? getPureDigits(lead.phoneNumber) : '',
        customerLocation: lead.customerLocation || '',
        purchasePurpose: lead.purchasePurpose || 'Home / Personal Use',
        stoveModel: lead.stoveModel || '',
        customStovePrice: lead.customStovePrice != null ? String(lead.customStovePrice) : '',
        isCustomizedStove: Boolean(lead.isCustomizedStove),
        customStoveNote: lead.customStoveNote || '',
        status: lead.status || 'New Lead',
        remarks: lead.remarks || '',
        leadDate: lead.leadDate
          ? new Date(lead.leadDate).toISOString().split('T')[0]
          : (lead.createdAt ? new Date(lead.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
        nextFollowUpDate: lead.nextFollowUpDate
          ? new Date(lead.nextFollowUpDate).toISOString().split('T')[0]
          : '',
        assignedTo: lead.assignedTo?._id || lead.assignedTo || '',
        deliveryMethod: lead.deliveryDetails?.deliveryMethod || '',
        trackingNumber: lead.deliveryDetails?.trackingNumber || '',
        deliveryNotes: lead.deliveryDetails?.deliveryNotes || '',
        billFile: null,
        existingBill: lead.billDocument || null
      });
    } else {
      setFormData({
        customerName: '',
        phoneNumber: '',
        customerLocation: '',
        purchasePurpose: 'Home / Personal Use',
        stoveModel: '',
        customStovePrice: '',
        isCustomizedStove: false,
        customStoveNote: '',
        status: 'New Lead',
        remarks: '',
        leadDate: getTodayDateString(),
        nextFollowUpDate: '',
        assignedTo: isAdmin ? '' : (currentUser?._id || ''),
        deliveryMethod: '',
        trackingNumber: '',
        deliveryNotes: '',
        billFile: null,
        existingBill: null
      });
    }
    setDuplicateWarning(null);
    setError(null);
  }, [lead, isOpen, isAdmin, currentUser]);

  // Load marketing employees list for admin (excluding Dhanush TSMG006)
  useEffect(() => {
    if (isAdmin && isOpen) {
      API.get('/leads/marketing-employees')
        .then(res => setMarketingEmployees((res.data || []).filter(e => e.employeeId !== 'TSMG006')))
        .catch(err => console.error('Failed to load marketing employees', err));
    }
  }, [isAdmin, isOpen]);

  // Debounced duplicate phone checker
  const handlePhoneChange = (e) => {
    // Only accept numeric digits, maximum 10 digits
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
    setFormData(prev => ({ ...prev, phoneNumber: digitsOnly }));
    setDuplicateWarning(null);

    if (checkDebounceTimer.current) {
      clearTimeout(checkDebounceTimer.current);
    }

    if (digitsOnly.length >= 8) {
      checkDebounceTimer.current = setTimeout(async () => {
        try {
          setCheckingDuplicate(true);
          const excludeParam = isEdit ? `&excludeId=${lead._id}` : '';
          const res = await API.get(`/leads/check-duplicate?phone=${encodeURIComponent(digitsOnly)}${excludeParam}`);
          if (res.data?.isDuplicate && res.data.existingLead) {
            setDuplicateWarning(res.data.existingLead);
          } else {
            setDuplicateWarning(null);
          }
        } catch (err) {
          console.error('Duplicate check error:', err);
        } finally {
          setCheckingDuplicate(false);
        }
      }, 500);
    }
  };

  // Quick follow-up date setters
  const setQuickFollowUp = (daysAhead) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    const dateStr = d.toISOString().split('T')[0];
    setFormData(prev => ({
      ...prev,
      nextFollowUpDate: dateStr,
      status: prev.status === 'New Lead' ? 'Follow-up Required' : prev.status
    }));
  };

  // Quick lead inquiry date setter
  const setQuickLeadDate = (daysAgo) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const dateStr = d.toISOString().split('T')[0];
    setFormData(prev => ({
      ...prev,
      leadDate: dateStr
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.customerName.trim()) {
      setError('Customer name is required.');
      return;
    }

    const digitsOnly = getPureDigits(formData.phoneNumber);
    if (!digitsOnly) {
      setError('Customer phone number is required.');
      return;
    }

    if (digitsOnly.length !== 10) {
      setError('Please provide a valid 10-digit mobile number.');
      return;
    }

    const payload = {
      customerName: formData.customerName.trim(),
      phoneNumber: `+91 ${digitsOnly}`,
      customerLocation: formData.customerLocation,
      purchasePurpose: formData.purchasePurpose,
      stoveModel: formData.stoveModel,
      customStovePrice: formData.customStovePrice !== '' ? Number(formData.customStovePrice) : null,
      isCustomizedStove: Boolean(formData.isCustomizedStove),
      customStoveNote: formData.customStoveNote ? formData.customStoveNote.trim() : '',
      status: formData.status,
      remarks: formData.remarks,
      leadDate: formData.leadDate,
      nextFollowUpDate: formData.nextFollowUpDate || null,
      assignedTo: formData.assignedTo,
      deliveryDetails: {
        deliveryMethod: formData.deliveryMethod || '',
        trackingNumber: formData.trackingNumber || '',
        deliveryNotes: formData.deliveryNotes || ''
      }
    };

    setSubmitting(true);
    try {
      let savedLead = null;
      if (isEdit) {
        const res = await API.put(`/leads/${lead._id}`, payload);
        savedLead = res.data.lead;
      } else {
        const res = await API.post('/leads', payload);
        savedLead = res.data.lead;
      }

      // If a bill file was selected, upload it
      if (formData.billFile && savedLead?._id) {
        const billData = new FormData();
        billData.append('bill', formData.billFile);
        try {
          const billRes = await API.post(`/leads/${savedLead._id}/bill`, billData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
          if (billRes.data?.lead) {
            savedLead = billRes.data.lead;
          }
        } catch (billErr) {
          console.warn('Bill upload warning:', billErr);
        }
      }

      onSaved(savedLead, isEdit ? 'updated' : 'created');
      onClose();
    } catch (err) {
      console.error('Submit Lead Error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to save lead.';
      setError(errMsg);
      if (err.response?.data?.isDuplicate && err.response.data.existingLead) {
        setDuplicateWarning(err.response.data.existingLead);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-3xl lg:max-w-4xl my-auto overflow-hidden transition-all flex flex-col max-h-[90vh] text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              {isEdit ? 'Edit Customer Lead' : 'Add New Marketing Lead'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEdit 
                ? 'Update customer details, purchase purpose, and follow-up plans.' 
                : 'Enter customer requirements and schedule the next follow-up.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="lead-modal-form" onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {/* Error Alert */}
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{error}</div>
            </div>
          )}

          {/* Duplicate Lead Alert Warning */}
          {duplicateWarning && (
            <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-300 text-amber-900 text-xs space-y-1.5 animate-slide-up">
              <div className="flex items-center gap-2 font-bold text-amber-800 text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Duplicate Phone Number Detected!</span>
              </div>
              <p className="text-slate-700 leading-relaxed">
                A customer lead with phone number <span className="font-semibold text-slate-900">{formatPhoneNumber(duplicateWarning.phoneNumber)}</span> already exists:
              </p>
              <div className="bg-white/90 p-2.5 rounded-lg border border-amber-200 text-slate-800 space-y-1">
                <div className="flex justify-between">
                  <span><strong>Customer:</strong> {duplicateWarning.customerName}</span>
                  <span className="font-bold text-[#DC2C2B]">{duplicateWarning.status}</span>
                </div>
                <div>
                  <strong>Representative:</strong> {duplicateWarning.createdByName || 'Staff'} ({duplicateWarning.createdByEmployeeId || 'N/A'})
                </div>
                <div className="text-[11px] text-slate-500">
                  Created: {new Date(duplicateWarning.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                </div>
              </div>
              <p className="text-[11px] text-amber-700 italic">
                {duplicateWarning.isOwnedByMe
                  ? 'Tip: You already own this lead. You can update the existing record rather than creating a duplicate.'
                  : 'Note: To preserve customer ownership integrity, duplicate entries for the same phone number are prevented.'}
              </p>
            </div>
          )}

          {/* Row 1: Customer Name & Phone Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Customer Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Kumar"
                  value={formData.customerName}
                  onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                  className="input-saas w-full pl-10 text-sm py-2"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                {checkingDuplicate && (
                  <span className="text-[11px] text-slate-500 flex items-center gap-1 font-medium">
                    <Loader2 className="w-3 h-3 animate-spin text-[#DC2C2B]" /> Checking...
                  </span>
                )}
              </div>
              <div className={`flex rounded-xl overflow-hidden border ${
                duplicateWarning ? 'border-amber-400 ring-2 ring-amber-100' : 'border-slate-300 focus-within:border-[#DC2C2B] focus-within:ring-2 focus-within:ring-[#DC2C2B]/10'
              } transition-all bg-white shadow-2xs`}>
                <span className="inline-flex items-center px-3 bg-slate-100 text-slate-700 font-bold text-xs border-r border-slate-200 select-none tracking-wide">
                  +91
                </span>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="Enter 10-digit mobile number"
                  value={formData.phoneNumber || ''}
                  onChange={handlePhoneChange}
                  className="w-full px-3 py-2 text-sm text-slate-900 font-mono font-medium focus:outline-none bg-white tracking-wide"
                />
              </div>
            </div>
          </div>

          {/* Row 2: Lead Date & Customer Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Column 1: Lead Date (Inquiry Date) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>Lead Date (Inquiry Date) <span className="text-rose-500">*</span></span>
                </label>
                {!isEdit ? (
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                    Auto-captured
                  </span>
                ) : (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickLeadDate(0)}
                      className="text-[10px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded transition-colors"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickLeadDate(1)}
                      className="text-[10px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded transition-colors"
                    >
                      Yesterday
                    </button>
                  </div>
                )}
              </div>
              <input
                type="date"
                required
                disabled={!isEdit}
                readOnly={!isEdit}
                value={formData.leadDate}
                onChange={(e) => setFormData({ ...formData, leadDate: e.target.value })}
                className={`input-saas w-full text-sm py-2 font-medium ${
                  !isEdit ? 'bg-slate-100 text-slate-600 cursor-not-allowed border-slate-200 select-none' : ''
                }`}
              />
              <p className="text-[10px] text-slate-400 mt-1">
                {!isEdit ? "Automatically recorded as today's date (non-editable)." : 'Date inquiry was received.'}
              </p>
            </div>

            {/* Column 2: Customer Location / City */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                <span>Customer Location / City</span>
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <CityLocationInput
                  value={formData.customerLocation}
                  onChange={(val) => setFormData({ ...formData, customerLocation: val })}
                  placeholder="Search or type city (e.g. Salem, Bengaluru)"
                  className="input-saas w-full pl-10 pr-8 text-sm py-2"
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1">Town, city, or district.</p>
            </div>
          </div>

          {/* Admin Assignment (Shown only to Admin) */}
          {isAdmin && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span>Assign Lead To</span>
              </label>
              <select
                value={formData.assignedTo}
                onChange={(e) => setFormData({ ...formData, assignedTo: e.target.value })}
                className="input-saas w-full text-sm py-2 font-medium"
              >
                <option value="">Self (Admin)</option>
                {marketingEmployees.map(emp => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name} ({emp.employeeId}) - {emp.department || 'Marketing'}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Edit-Only or Expanded Fields (Status, Follow-up, Product Model, Purpose) */}
          {(isEdit || showMoreFields) && (
            <div className="space-y-4 pt-2 border-t border-slate-100 animate-fade-in">
              {/* Status & Purchase Purpose */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-slate-500" />
                    <span>Lead Status</span>
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="input-saas w-full text-sm py-2 font-semibold text-slate-800 cursor-pointer"
                  >
                    {LEAD_STATUSES.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-slate-500" />
                    <span>Purchase Purpose</span>
                  </label>
                  <select
                    value={formData.purchasePurpose}
                    onChange={(e) => setFormData({ ...formData, purchasePurpose: e.target.value })}
                    className="input-saas w-full text-sm py-2 font-medium"
                  >
                    {PURCHASE_PURPOSES.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Stove Model & Next Follow-up Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Stove Model / Product Interest
                    </label>
                    {formData.stoveModel && (
                      <button
                        type="button"
                        onClick={() => setIsMediaViewerOpen(true)}
                        className="text-[11px] text-[#DC2C2B] hover:underline font-bold cursor-pointer"
                      >
                        View Photos/Videos
                      </button>
                    )}
                  </div>

                  <select
                    value={formData.stoveModel}
                    onChange={(e) => setFormData({ ...formData, stoveModel: e.target.value })}
                    className="input-saas w-full text-xs sm:text-sm py-2 font-medium cursor-pointer"
                  >
                    <option value="">-- Select Stove Model --</option>
                    {sriTechStoves.length > 0 ? (
                      <optgroup label="SriTech Live Catalog">
                        {sriTechStoves.map((p) => (
                          <option key={p.externalId || p.sku || p.name} value={p.name}>
                            {p.name} — ₹{Number(p.sellingPrice || 0).toLocaleString('en-IN')}
                          </option>
                        ))}
                      </optgroup>
                    ) : (
                      <option disabled value="">Loading SriTech Catalog...</option>
                    )}
                    {formData.stoveModel && !STOVE_PRODUCTS.some(p => p.name === formData.stoveModel) && (
                      <option value={formData.stoveModel}>Current: {formData.stoveModel}</option>
                    )}
                  </select>

                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Stove Price (₹) <span className="font-normal text-slate-500">(Editable)</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={formData.customStovePrice}
                        onChange={(e) => setFormData({ ...formData, customStovePrice: e.target.value })}
                        placeholder={
                          STOVE_PRODUCTS.find((p) => p.name === formData.stoveModel)?.price
                            ? `Default: ₹${STOVE_PRODUCTS.find((p) => p.name === formData.stoveModel).price}`
                            : 'Enter custom price (₹)'
                        }
                        className="input-saas w-full text-xs py-1.5 font-semibold"
                      />
                    </div>
                    <div className="flex flex-col justify-center">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formData.isCustomizedStove}
                          onChange={(e) => setFormData({ ...formData, isCustomizedStove: e.target.checked })}
                          className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-slate-800">Customized Stove</span>
                      </label>
                      {formData.isCustomizedStove && (
                        <input
                          type="text"
                          value={formData.customStoveNote}
                          onChange={(e) => setFormData({ ...formData, customStoveNote: e.target.value })}
                          placeholder="Customization details (e.g. Size / Burner)"
                          className="input-saas w-full text-xs py-1 mt-1.5"
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Next Follow-up Date
                    </label>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQuickFollowUp(1)}
                        className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded hover:bg-indigo-100 transition-colors"
                      >
                        Tomorrow
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickFollowUp(3)}
                        className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded hover:bg-indigo-100 transition-colors"
                      >
                        In 3 Days
                      </button>
                      {formData.nextFollowUpDate && (
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, nextFollowUpDate: '' })}
                          className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded hover:bg-slate-200 transition-colors"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="date"
                    value={formData.nextFollowUpDate}
                    onChange={(e) => setFormData({ ...formData, nextFollowUpDate: e.target.value })}
                    className="input-saas w-full text-sm py-2 font-medium"
                  />
                </div>
              </div>

              {/* Order Delivery & Bill Upload Section */}
              <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-200/90 space-y-3.5 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Truck className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 leading-tight">Order Delivery & Bill Details</h4>
                      <p className="text-[10px] text-slate-500">Specify shipping partner (Shiprocket, ST Courier, etc.) and attach customer bill/invoice.</p>
                    </div>
                  </div>
                  {['Order Confirmed', 'Converted', 'Delivered'].includes(formData.status) && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Order Status: {formData.status}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Delivery Partner */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Delivered / Shipped Via
                    </label>
                    <select
                      value={formData.deliveryMethod}
                      onChange={(e) => setFormData({ ...formData, deliveryMethod: e.target.value })}
                      className="input-saas w-full text-xs sm:text-sm py-2 bg-white"
                    >
                      <option value="">-- Select Courier / Method --</option>
                      {DELIVERY_METHODS.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>

                  {/* Tracking / AWB / LR Number */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Tracking / AWB / LR Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. SR123456789 or LR #9876"
                      value={formData.trackingNumber}
                      onChange={(e) => setFormData({ ...formData, trackingNumber: e.target.value })}
                      className="input-saas w-full text-xs sm:text-sm py-2 bg-white font-mono"
                    />
                  </div>
                </div>

                {/* Bill / Invoice Upload */}
                <div className="pt-2 border-t border-emerald-100/80">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Upload Confirmed Order Bill / Invoice (PDF / Photo)</span>
                  </label>
                  
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <input
                      type="file"
                      id="lead-bill-upload-modal"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setFormData({ ...formData, billFile: file });
                      }}
                      className="hidden"
                    />
                    <label
                      htmlFor="lead-bill-upload-modal"
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors shadow-2xs"
                    >
                      <Upload className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{formData.billFile ? 'Change Bill File' : 'Choose Bill / Invoice File'}</span>
                    </label>

                    {formData.billFile && (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-semibold bg-emerald-100/70 px-3 py-1.5 rounded-xl">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="truncate max-w-[200px]">{formData.billFile.name}</span>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, billFile: null })}
                          className="text-slate-400 hover:text-rose-600 ml-1 p-0.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {!formData.billFile && formData.existingBill?.url && (
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <span className="text-emerald-700">✓ Attached: {formData.existingBill.originalName || 'Bill Document'}</span>
                        <a
                          href={getLeadBillUrl(formData.existingBill.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-indigo-600 hover:underline font-bold"
                        >
                          View Bill
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Toggle for optional extra details when adding lead */}
          {!isEdit && (
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setShowMoreFields(!showMoreFields)}
                className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 transition-colors"
              >
                {showMoreFields ? '− Hide optional details' : '+ Add product interest / stove model (Optional)'}
              </button>
              <span className="text-[11px] text-slate-400">
                Initial Status: <strong className="text-blue-600">New Lead</strong>
              </span>
            </div>
          )}

          {/* Remarks & Discussion Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>{isEdit ? 'Remarks & Discussion Notes' : 'Initial Remarks (Optional)'}</span>
            </label>
            <textarea
              rows={2}
              placeholder={isEdit ? "Record customer discussion..." : "Optional: customer request, source, or initial discussion notes..."}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="input-saas w-full text-sm py-2 resize-none"
            />
          </div>
        </form>

        {/* Sticky Action Footer (Always Visible) */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 rounded-xl transition-colors border border-slate-300 bg-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="lead-modal-form"
            disabled={submitting}
            className="px-5 py-2 text-sm font-semibold text-white bg-[#DC2C2B] hover:bg-[#B91C1C] rounded-xl shadow-sm shadow-[#DC2C2B]/20 transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Lead...</span>
              </>
            ) : (
              <span>{isEdit ? 'Save Changes' : 'Create Customer Lead'}</span>
            )}
          </button>
        </div>
      </div>

      {/* Stove Media Viewer for Staff & Admin */}
      <StoveMediaViewerModal
        isOpen={isMediaViewerOpen}
        onClose={() => setIsMediaViewerOpen(false)}
        stoveNameOrId={formData.stoveModel}
        customerPhone={formData.phone}
        customerName={formData.name}
      />
    </div>,
    document.body
  );
};

export default LeadModal;
