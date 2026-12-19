import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import API from '../services/api';
import LeadStatusBadge from './LeadStatusBadge';
import FollowUpBadge from './FollowUpBadge';
import StoveMediaViewerModal from './StoveMediaViewerModal';
import CityLocationInput from './CityLocationInput';
import ForwardLeadModal from './ForwardLeadModal';
import { STOVE_PRODUCTS, findStoveProduct } from '../constants/stoveProducts';
import { formatPhoneNumber } from '../utils/phoneUtils';
import { generateStoveWhatsAppUrl } from '../utils/stoveMediaUtils';
import { getCachedSriTechProducts, fetchSriTechLiveCached } from '../utils/sritechCache';
import { 
  X, 
  Phone, 
  MapPin, 
  ShoppingBag, 
  Flame, 
  Calendar, 
  User, 
  MessageSquare, 
  Send, 
  History, 
  Clock, 
  CheckCircle2, 
  Copy, 
  Check, 
  Edit,
  AlertCircle, 
  Loader2, 
  CalendarDays, 
  Tag, 
  Truck, 
  Upload, 
  Download, 
  ExternalLink,
  CreditCard,
  Receipt,
  ArrowRightLeft,
  FileCheck,
  DollarSign,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { getLeadBillUrl, getLeadPaymentProofUrl } from '../utils/stoveMediaUtils';
import { DELIVERY_METHODS } from './LeadModal';

const LEAD_STATUSES = [
  'New Lead',
  'Contacted',
  'Interested',
  'Follow-up Required',
  'Order Confirmed',
  'Converted',
  'Delivered',
  'Not Interested'
];

const PURCHASE_PURPOSES = [
  'Home / Personal Use',
  'Hotel / Restaurant',
  'Catering',
  'Commercial Use',
  'Reselling / Dealer',
  'Other'
];

const LeadDetailsModal = ({ 
  isOpen, 
  onClose, 
  leadId, 
  onLeadUpdated, 
  onEditClick, 
  isAdmin = false 
}) => {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedPhone, setCopiedPhone] = useState(false);

  // New discussion interaction form state
  const [discussionRemarks, setDiscussionRemarks] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [purchasePurpose, setPurchasePurpose] = useState('Home / Personal Use');
  const [stoveModel, setStoveModel] = useState('');
  const [customStoveInput, setCustomStoveInput] = useState('');
  const [customStovePrice, setCustomStovePrice] = useState('');
  const [isCustomizedStove, setIsCustomizedStove] = useState(false);
  const [customStoveNote, setCustomStoveNote] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [billFile, setBillFile] = useState(null);
  const [uploadingBill, setUploadingBill] = useState(false);
  const [savingInteraction, setSavingInteraction] = useState(false);
  const [interactionSuccess, setInteractionSuccess] = useState(false);
  const [isMediaViewerOpen, setIsMediaViewerOpen] = useState(false);
  const [sriTechStoves, setSriTechStoves] = useState(() => getCachedSriTechProducts());

  useEffect(() => {
    let active = true;
    fetchSriTechLiveCached().then((list) => {
      if (active && list.length > 0) setSriTechStoves(list);
    });
    return () => { active = false; };
  }, []);
  const [isForwardOpen, setIsForwardOpen] = useState(false);
  const [copiedOfficeMap, setCopiedOfficeMap] = useState(false);

  const OFFICE_MAPS_URL = 'https://maps.app.goo.gl/NxP117QnMtWrWHtS8';

  const handleCopyOfficeMap = async () => {
    try {
      await navigator.clipboard.writeText(OFFICE_MAPS_URL);
      setCopiedOfficeMap(true);
      setTimeout(() => setCopiedOfficeMap(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleWhatsAppOfficeMap = () => {
    const digits = String(lead?.phoneNumber || lead?.normalizedPhone || '').replace(/\D/g, '');
    const waPhone = digits.length === 10 ? `91${digits}` : digits;
    const msg = `Hello ${lead?.customerName || ''},\n\nHere is our *THE SM GROUPS* Office Google Maps Location:\n${OFFICE_MAPS_URL}`;
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  // Payment confirmation & proof state
  const [paymentStatus, setPaymentStatus] = useState('Unpaid / Pending');
  const [totalAmount, setTotalAmount] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMode, setPaymentMode] = useState('Google Pay / UPI');
  const [transactionId, setTransactionId] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentProofFile, setPaymentProofFile] = useState(null);
  const [uploadingPaymentProof, setUploadingPaymentProof] = useState(false);
  const [showPaymentSection, setShowPaymentSection] = useState(false);
  const [isEditingPayment, setIsEditingPayment] = useState(false);
  const [savingPaymentDirect, setSavingPaymentDirect] = useState(false);
  const [directPaymentSuccess, setDirectPaymentSuccess] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [customerLocation, setCustomerLocation] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState('Tamil Nadu');
  const [pincode, setPincode] = useState('');
  const [orderQuantity, setOrderQuantity] = useState('1');
  const [requirementDate, setRequirementDate] = useState('');
  const [generateInvoice, setGenerateInvoice] = useState(true);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [shippingLabelFile, setShippingLabelFile] = useState(null);
  const [uploadingLabel, setUploadingLabel] = useState(false);
  const [markingDelivered, setMarkingDelivered] = useState(false);
  const [checkingInvoice, setCheckingInvoice] = useState(false);
  const [existingInvoiceMatch, setExistingInvoiceMatch] = useState(null);

  const fetchLeadDetails = async () => {
    if (!leadId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await API.get(`/leads/${leadId}`);
      setLead(res.data);
      setCustomerName(res.data.customerName || '');
      setPhoneNumber(res.data.phoneNumber || '');
      setCustomerLocation(res.data.customerLocation || '');
      setDeliveryAddress(res.data.deliveryAddress || '');
      setPlaceOfSupply(res.data.placeOfSupply || 'Tamil Nadu');
      setPincode(res.data.pincode || '');
      setOrderQuantity(res.data.orderQuantity ? String(res.data.orderQuantity) : '1');
      setRequirementDate(
        res.data.requirementDate
          ? new Date(res.data.requirementDate).toISOString().split('T')[0]
          : ''
      );
      setGenerateInvoice(res.data.generateInvoice !== undefined ? Boolean(res.data.generateInvoice) : true);
      setInvoiceNumber(res.data.invoiceNumber || '');
      setShippingLabelFile(null);
      setExistingInvoiceMatch(null);
      setNewStatus(res.data.status || 'Contacted');
      setPurchasePurpose(res.data.purchasePurpose || 'Home / Personal Use');
      setStoveModel(res.data.stoveModel || '');
      setCustomStovePrice(res.data.customStovePrice != null ? String(res.data.customStovePrice) : '');
      setIsCustomizedStove(Boolean(res.data.isCustomizedStove));
      setCustomStoveNote(res.data.customStoveNote || '');
      setDeliveryMethod(res.data.deliveryDetails?.deliveryMethod || '');
      setTrackingNumber(res.data.deliveryDetails?.trackingNumber || '');
      setBillFile(null);
      setPaymentProofFile(null);

      const pay = res.data.paymentDetails || {};
      const stoveProd = findStoveProduct(res.data.stoveModel);
      const defaultTotal = pay.totalAmount || (stoveProd ? stoveProd.price : '');
      setPaymentStatus(pay.paymentStatus || (res.data.status === 'Order Confirmed' ? 'Advance Paid' : 'Unpaid / Pending'));
      setTotalAmount(defaultTotal ? String(defaultTotal) : '');
      setAmountPaid(pay.amountPaid !== undefined && pay.amountPaid !== null && pay.amountPaid !== 0 ? String(pay.amountPaid) : '');
      setPaymentMode(pay.paymentMode || 'Google Pay / UPI');
      setTransactionId(pay.transactionId || '');
      setPaymentNotes(pay.paymentNotes || '');
      setShowPaymentSection(
        ['Order Confirmed', 'Converted', 'Delivered'].includes(res.data.status) || 
        (pay.amountPaid > 0) || 
        Boolean(pay.paymentProofUrl)
      );

      setNextFollowUpDate(
        res.data.nextFollowUpDate 
          ? new Date(res.data.nextFollowUpDate).toISOString().split('T')[0] 
          : ''
      );
    } catch (err) {
      console.error('Fetch Lead Details Error:', err);
      setError(err.response?.data?.message || 'Failed to load lead details.');
    } finally {
      setLoading(false);
    }
  };

  const handleStoveChange = (newModel) => {
    setStoveModel(newModel);
    const prod = findStoveProduct(newModel);
    if (prod && prod.price && (!totalAmount || Number(totalAmount) === 0)) {
      setTotalAmount(String(prod.price));
    }
  };

  const handleStatusChange = (statusVal) => {
    setNewStatus(statusVal);
    if (['Order Confirmed', 'Converted', 'Delivered'].includes(statusVal)) {
      setShowPaymentSection(true);
      if (paymentStatus === 'Unpaid / Pending') {
        setPaymentStatus('Advance Paid');
      }
      if (!totalAmount && (stoveModel || lead?.stoveModel)) {
        const prod = findStoveProduct(stoveModel || lead?.stoveModel);
        if (prod && prod.price) setTotalAmount(String(prod.price));
      }
    }
  };

  const handleAmountPaidChange = (val) => {
    setAmountPaid(val);
    const paidNum = Number(val) || 0;
    const totalNum = Number(totalAmount) || 0;
    if (paidNum > 0) {
      if (totalNum > 0 && paidNum >= totalNum) {
        setPaymentStatus('Fully Paid');
      } else {
        setPaymentStatus('Advance Paid');
      }
    } else if (paidNum === 0 && paymentStatus !== 'Cash on Delivery (COD)') {
      setPaymentStatus('Unpaid / Pending');
    }
  };

  const handleSaveDirectPayment = async (e) => {
    if (e) e.preventDefault();
    if (!leadId) return;
    try {
      setSavingPaymentDirect(true);
      const parsedTotal = Number(totalAmount) || 0;
      const parsedPaid = Number(amountPaid) || 0;
      const parsedBalance = Math.max(0, parsedTotal - parsedPaid);

      let updatedPaymentStatus = paymentStatus;
      if (parsedPaid > 0) {
        if (parsedTotal > 0 && parsedPaid >= parsedTotal) {
          updatedPaymentStatus = 'Fully Paid';
        } else if (updatedPaymentStatus === 'Unpaid / Pending') {
          updatedPaymentStatus = 'Advance Paid';
        }
      } else if (parsedPaid === 0 && updatedPaymentStatus !== 'Cash on Delivery (COD)') {
        updatedPaymentStatus = 'Unpaid / Pending';
      }

      const payload = {
        paymentDetails: {
          paymentStatus: updatedPaymentStatus,
          totalAmount: parsedTotal,
          amountPaid: parsedPaid,
          balanceDue: parsedBalance,
          paymentMode,
          transactionId: transactionId.trim(),
          paymentNotes: paymentNotes.trim(),
          paymentDate: parsedPaid > 0 ? (lead?.paymentDetails?.paymentDate || new Date()) : null
        }
      };

      const res = await API.put(`/leads/${leadId}`, payload);
      let updatedLead = res.data.lead;

      // Upload staged payment proof file if any
      if (paymentProofFile) {
        const payFormData = new FormData();
        payFormData.append('paymentProof', paymentProofFile);
        payFormData.append('amountPaid', parsedPaid);
        payFormData.append('totalAmount', parsedTotal);
        payFormData.append('paymentMode', paymentMode);
        payFormData.append('transactionId', transactionId.trim());
        payFormData.append('paymentStatus', updatedPaymentStatus);
        payFormData.append('paymentNotes', paymentNotes.trim());
        const proofRes = await API.post(`/leads/${leadId}/payment-proof`, payFormData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        if (proofRes.data?.lead) {
          updatedLead = proofRes.data.lead;
        }
        setPaymentProofFile(null);
      }

      setLead(updatedLead);
      setIsEditingPayment(false);
      setDirectPaymentSuccess(true);
      setTimeout(() => setDirectPaymentSuccess(false), 3000);

      if (onLeadUpdated) {
        onLeadUpdated(updatedLead);
      }
      if (onClose) {
        onClose();
      }
    } catch (err) {
      console.error('Save Direct Payment Error:', err);
      alert(err.response?.data?.message || 'Failed to update payment details.');
    } finally {
      setSavingPaymentDirect(false);
    }
  };

  const handleDirectPaymentProofUpload = async (file) => {
    if (!file) return;
    try {
      setUploadingPaymentProof(true);
      const formData = new FormData();
      formData.append('paymentProof', file);
      formData.append('amountPaid', amountPaid || (lead?.paymentDetails?.amountPaid || 0));
      formData.append('totalAmount', totalAmount || (lead?.paymentDetails?.totalAmount || 0));
      formData.append('paymentMode', paymentMode || (lead?.paymentDetails?.paymentMode || 'Google Pay / UPI'));
      formData.append('transactionId', transactionId || (lead?.paymentDetails?.transactionId || ''));
      formData.append('paymentStatus', paymentStatus || (lead?.paymentDetails?.paymentStatus || 'Advance Paid'));
      formData.append('paymentNotes', paymentNotes || '');

      const res = await API.post(`/leads/${leadId}/payment-proof`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setLead(res.data.lead);
      setPaymentProofFile(null);
      if (onLeadUpdated) onLeadUpdated(res.data.lead);
    } catch (err) {
      console.error('Upload payment proof error:', err);
      alert(err.response?.data?.message || 'Failed to upload payment proof.');
    } finally {
      setUploadingPaymentProof(false);
    }
  };

  const handleDeletePaymentProof = async () => {
    if (!window.confirm('Are you sure you want to remove this attached payment proof?')) return;
    try {
      setUploadingPaymentProof(true);
      const res = await API.delete(`/leads/${leadId}/payment-proof`);
      setLead(res.data.lead);
      if (onLeadUpdated) onLeadUpdated(res.data.lead);
    } catch (err) {
      console.error('Delete payment proof error:', err);
      alert(err.response?.data?.message || 'Failed to remove payment proof.');
    } finally {
      setUploadingPaymentProof(false);
    }
  };

  const handleDirectBillUpload = async (file) => {
    if (!file) return;
    try {
      setUploadingBill(true);
      const formData = new FormData();
      formData.append('bill', file);
      const res = await API.post(`/leads/${leadId}/bill`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setLead(res.data.lead);
      if (onLeadUpdated) onLeadUpdated(res.data.lead);
    } catch (err) {
      console.error('Upload bill error:', err);
      alert(err.response?.data?.message || 'Failed to upload customer bill.');
    } finally {
      setUploadingBill(false);
    }
  };

  const handleDeleteBill = async () => {
    if (!window.confirm('Are you sure you want to remove this attached customer bill?')) return;
    try {
      setUploadingBill(true);
      const res = await API.delete(`/leads/${leadId}/bill`);
      setLead(res.data.lead);
      if (onLeadUpdated) onLeadUpdated(res.data.lead);
    } catch (err) {
      console.error('Delete bill error:', err);
      alert(err.response?.data?.message || 'Failed to remove bill.');
    } finally {
      setUploadingBill(false);
    }
  };

  useEffect(() => {
    if (isOpen && leadId) {
      fetchLeadDetails();
      setDiscussionRemarks('');
      setInteractionSuccess(false);
    }
  }, [isOpen, leadId]);

  const copyPhoneNumber = () => {
    if (!lead?.phoneNumber) return;
    navigator.clipboard.writeText(formatPhoneNumber(lead.phoneNumber));
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  const buildNewInvoiceUrl = () => {
    return isAdmin ? '/admin/invoices' : '/employee/invoices';
  };

  const handleOpenGenerateInvoice = async () => {
    const phoneDigits = String(phoneNumber || lead?.phoneNumber || '').replace(/\D/g, '').slice(-10);
    const nameTrim = (customerName || lead?.customerName || '').trim().toLowerCase();
    try {
      setCheckingInvoice(true);
      const res = await API.get('/invoices', { params: { search: phoneDigits || nameTrim } });
      const list = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.invoices) ? res.data.invoices : []);
      const match = list.find((inv) => {
        const invPhone = String(inv.customerPhone || '').replace(/\D/g, '').slice(-10);
        const invName = String(inv.customerName || '').trim().toLowerCase();
        return (phoneDigits && invPhone && invPhone === phoneDigits) || (nameTrim && invName === nameTrim);
      });
      if (match) {
        setExistingInvoiceMatch(match);
        return;
      }
      window.open(buildNewInvoiceUrl(), '_blank', 'noopener,noreferrer');
    } catch {
      window.open(buildNewInvoiceUrl(), '_blank', 'noopener,noreferrer');
    } finally {
      setCheckingInvoice(false);
    }
  };

  const handleAddInteraction = async (e) => {
    e.preventDefault();

    const isConfirming = ['Order Confirmed', 'Converted'].includes(newStatus);
    if (isConfirming) {
      if (!customerName.trim() || !phoneNumber.trim() || !deliveryAddress.trim() || !placeOfSupply.trim() || !stoveModel.trim() || !requirementDate) {
        alert('For Order Confirmed, please fill Customer Name, Phone Number, Delivery Address, Place of Supply, Stove Model, and Requirement Date.');
        return;
      }
    }

    setSavingInteraction(true);
    try {
      const parsedTotal = Number(totalAmount) || 0;
      const parsedPaid = Number(amountPaid) || 0;
      const parsedBalance = Math.max(0, parsedTotal - parsedPaid);

      const effectiveRemarks = discussionRemarks.trim() || 
        (newStatus === 'Order Confirmed' || newStatus === 'Converted'
          ? (parsedPaid > 0 
              ? `Order Confirmed: ₹${Number(parsedPaid).toLocaleString('en-IN')} paid via ${paymentMode}${transactionId ? ` (UTR: ${transactionId})` : ''}. Balance due: ₹${Number(parsedBalance).toLocaleString('en-IN')}`
              : `Order Confirmed (Requirement: ${requirementDate})`)
          : (newStatus && newStatus !== lead.status 
              ? `Status changed from "${lead.status}" to "${newStatus}"` 
              : (stoveModel && stoveModel !== lead.stoveModel 
                  ? `Stove model updated to ${stoveModel}` 
                  : 'Lead details updated')));

      const res = await API.post(`/leads/${leadId}/interactions`, {
        customerName: customerName.trim() || lead.customerName,
        phoneNumber: phoneNumber.trim() || lead.phoneNumber,
        customerLocation: customerLocation.trim(),
        deliveryAddress: deliveryAddress.trim(),
        placeOfSupply: placeOfSupply.trim(),
        pincode: pincode.trim(),
        orderQuantity: Math.max(1, Number(orderQuantity || 1)),
        requirementDate: requirementDate || null,
        generateInvoice: Boolean(generateInvoice),
        invoiceNumber: invoiceNumber.trim(),
        discussionRemarks: effectiveRemarks,
        newStatus: newStatus || lead.status,
        purchasePurpose: purchasePurpose || lead.purchasePurpose,
        stoveModel: stoveModel !== undefined ? stoveModel.trim() : lead.stoveModel,
        customStovePrice: customStovePrice !== '' ? Number(customStovePrice) : null,
        isCustomizedStove: Boolean(isCustomizedStove),
        customStoveNote: customStoveNote ? customStoveNote.trim() : '',
        nextFollowUpDate: nextFollowUpDate || null,
        deliveryDetails: {
          deliveryMethod: deliveryMethod || lead.deliveryDetails?.deliveryMethod || '',
          trackingNumber: trackingNumber || lead.deliveryDetails?.trackingNumber || ''
        },
        paymentDetails: {
          paymentStatus,
          totalAmount: parsedTotal,
          amountPaid: parsedPaid,
          balanceDue: parsedBalance,
          paymentMode,
          transactionId: transactionId.trim(),
          paymentNotes: paymentNotes.trim(),
          paymentDate: parsedPaid > 0 ? (lead.paymentDetails?.paymentDate || new Date()) : null
        }
      });

      let updatedLead = res.data.lead;

      // Upload Payment Proof file if staged
      if (paymentProofFile) {
        try {
          const payFormData = new FormData();
          payFormData.append('paymentProof', paymentProofFile);
          payFormData.append('amountPaid', parsedPaid);
          payFormData.append('totalAmount', parsedTotal);
          payFormData.append('paymentMode', paymentMode);
          payFormData.append('transactionId', transactionId.trim());
          payFormData.append('paymentStatus', paymentStatus);
          payFormData.append('paymentNotes', paymentNotes.trim());
          const payRes = await API.post(`/leads/${leadId}/payment-proof`, payFormData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
          if (payRes.data?.lead) {
            updatedLead = payRes.data.lead;
          }
        } catch (payErr) {
          console.error('Payment proof upload failed:', payErr);
        }
      }

      // Upload bill if staged
      if (billFile) {
        try {
          const formData = new FormData();
          formData.append('bill', billFile);
          const billRes = await API.post(`/leads/${leadId}/bill`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
          if (billRes.data?.lead) {
            updatedLead = billRes.data.lead;
          }
        } catch (billErr) {
          console.error('Bill upload inside interaction failed:', billErr);
        }
      }

      setLead(updatedLead);
      setBillFile(null);
      setPaymentProofFile(null);
      setDiscussionRemarks('');
      setInteractionSuccess(true);
      if (onLeadUpdated) {
        onLeadUpdated(updatedLead);
      }
      setTimeout(() => {
        setInteractionSuccess(false);
        if (onClose) {
          onClose();
        }
      }, 900);
    } catch (err) {
      console.error('Add interaction error:', err);
      alert(err.response?.data?.message || 'Failed to save interaction.');
    } finally {
      setSavingInteraction(false);
    }
  };

  const setQuickFollowUp = (daysAhead) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    setNextFollowUpDate(d.toISOString().split('T')[0]);
    if (newStatus === 'New Lead') {
      setNewStatus('Follow-up Required');
    }
  };

  const handleQuickWhatsAppStoveShare = () => {
    const currentModel = stoveModel || lead?.stoveModel;
    if (!currentModel) return;
    const product = findStoveProduct(currentModel);
    const url = generateStoveWhatsAppUrl({
      stove: product || { name: currentModel },
      customerPhone: lead?.phoneNumber || lead?.normalizedPhone || lead?.phone,
      customerName: lead?.customerName || lead?.name
    });
    window.open(url, '_blank');
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto animate-fade-in">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-4xl lg:max-w-5xl my-auto overflow-hidden transition-all flex flex-col h-[90vh] max-h-[92vh] text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-300 bg-slate-100 shrink-0">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
                {lead?.customerName || 'Customer Details'}
              </h2>
              {lead?.status && (
                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border ${
                  {
                    'Interested': 'bg-blue-100 text-blue-900 border-blue-300',
                    'Order Confirmed': 'bg-emerald-100 text-emerald-900 border-emerald-300',
                    'Converted': 'bg-emerald-100 text-emerald-900 border-emerald-300',
                    'Delivered': 'bg-teal-100 text-teal-900 border-teal-300',
                    'Follow-up Required': 'bg-indigo-100 text-indigo-900 border-indigo-300',
                    'New Lead': 'bg-sky-100 text-sky-900 border-sky-300',
                    'Not Interested': 'bg-rose-100 text-rose-800 border-rose-300'
                  }[lead.status] || 'bg-slate-100 text-slate-800 border-slate-300'
                }`}>
                  {lead.status}
                </span>
              )}
            </div>
            <p className="text-xs font-semibold text-slate-700 mt-0.5">
              {lead?.leadDate
                ? new Date(lead.leadDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                : (lead?.createdAt ? new Date(lead.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A')}
              {' · '}
              Assigned to {lead?.assignedTo?.name || lead?.createdByName || 'Representative'}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {lead && (
              <button
                type="button"
                onClick={() => setIsForwardOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#DC2C2B] hover:bg-red-50 rounded-md transition-colors border border-red-200 cursor-pointer"
                title="Forward lead to another colleague (language transfer)"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Forward</span>
              </button>
            )}
            {lead && onEditClick && (
              <button
                onClick={() => {
                  onClose();
                  onEditClick(lead);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors border border-slate-200"
                title="Edit Lead Information"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#DC2C2B]" />
            <p className="text-xs font-semibold">Loading customer interaction history...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-sm space-y-3">
            <AlertCircle className="w-8 h-8 mx-auto opacity-80" />
            <p className="font-semibold">{error}</p>
            <button
              onClick={fetchLeadDetails}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !lead ? null : (
          <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-white">
            {/* Customer Summary */}
            <div className="pb-5 border-b border-slate-200 grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4 text-sm">
              <div>
                <span className="text-slate-500 block text-xs mb-0.5">Phone</span>
                <div className="flex items-center gap-1.5 font-medium text-slate-900">
                  <a
                    href={`tel:${lead.phoneNumber}`}
                    className="hover:text-[#DC2C2B] hover:underline tabular-nums"
                  >
                    {formatPhoneNumber(lead.phoneNumber)}
                  </a>
                  <button
                    onClick={copyPhoneNumber}
                    className="p-0.5 text-slate-400 hover:text-slate-700 transition-colors"
                    title="Copy phone"
                  >
                    {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopyOfficeMap}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    title="Copy Office Google Maps link"
                  >
                    {copiedOfficeMap ? <Check className="w-3 h-3 text-emerald-600" /> : <MapPin className="w-3 h-3 text-[#DC2C2B]" />}
                    <span>{copiedOfficeMap ? 'Map Copied' : 'Copy Office Map'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleWhatsAppOfficeMap}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-800 cursor-pointer"
                    title="Send Office Google Maps link on WhatsApp"
                  >
                    <Send className="w-3 h-3 text-emerald-600" />
                    <span>WhatsApp Map</span>
                  </button>
                </div>
              </div>

              <div>
                <span className="text-slate-700 font-bold block text-xs mb-0.5">Location</span>
                <span className="font-semibold text-blue-700 block">
                  {lead.customerLocation || 'Not specified'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-xs mb-0.5">Purpose</span>
                <span className="font-medium text-slate-900 block">
                  {lead.purchasePurpose || 'General'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-xs mb-0.5">Product</span>
                {lead.stoveModel ? (() => {
                  const matchedProduct = findStoveProduct(lead.stoveModel);
                  return (
                    <div>
                      <span className="font-medium text-slate-900 block">
                        {matchedProduct ? matchedProduct.shortName : lead.stoveModel}
                      </span>
                      {matchedProduct && (
                        <div className="flex flex-wrap items-center gap-2.5 mt-1 text-xs">
                          <span className="font-medium text-slate-600 tabular-nums">
                            {matchedProduct.formattedPrice}
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsMediaViewerOpen(true)}
                            className="text-[#DC2C2B] hover:underline font-medium cursor-pointer"
                          >
                            Photos
                          </button>
                          <button
                            type="button"
                            onClick={handleQuickWhatsAppStoveShare}
                            className="text-slate-700 hover:text-emerald-700 hover:underline font-medium cursor-pointer"
                          >
                            WhatsApp
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })() : (
                  <span className="text-slate-400">Not specified</span>
                )}
              </div>

              <div>
                <span className="text-slate-500 block text-xs mb-0.5">Inquiry Date</span>
                <span className="font-medium text-slate-900">
                  {lead.leadDate
                    ? new Date(lead.leadDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                    : (lead.createdAt ? new Date(lead.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A')}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-xs mb-0.5">Next Follow-up</span>
                <FollowUpBadge 
                  date={lead.nextFollowUpDate} 
                  isTerminal={['Converted', 'Not Interested'].includes(lead.status)} 
                />
              </div>

              <div className="col-span-2">
                <span className="text-slate-500 block text-xs mb-0.5">Assigned To</span>
                <span className="font-medium text-slate-900">
                  {lead.assignedTo?.name || lead.createdByName || 'Staff Member'} 
                  {lead.assignedTo?.employeeId ? ` (${lead.assignedTo.employeeId})` : ''}
                </span>
              </div>
            </div>

            {/* Update Status & Call Notes */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">
                  Update Status & Call Notes
                </h3>
                {interactionSuccess && (
                  <span className="text-xs font-medium text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Saved
                  </span>
                )}
              </div>

              <form id="lead-update-form" onSubmit={handleAddInteraction} className="space-y-4">
                {/* 1-Click Status Buttons */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-2">
                    Lead Status
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { value: 'New Lead', label: '🆕 New Lead' },
                      { value: 'Direct Visit', label: '🏢 Direct Visit', vip: true },
                      { value: 'Call Not Attended', label: '📵 Call Not Attended', soft: 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200' },
                      { value: 'Interested', label: '⭐ Interested', soft: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100' },
                      { value: 'Follow-up Required', label: '🔔 Follow-up Required', soft: 'bg-orange-50 text-orange-900 border-orange-200 hover:bg-orange-100' },
                      { value: 'Converted', label: '✅ Converted / Order Confirmed', soft: 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100' },
                      { value: 'Delivered', label: '🚚 Delivered', soft: 'bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100' },
                      { value: 'Not Interested', label: '❌ Not Interested', soft: 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100' }
                    ].map((opt) => {
                      const active =
                        newStatus === opt.value ||
                        (opt.value === 'Converted' && newStatus === 'Order Confirmed');
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleStatusChange(opt.value)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? opt.vip
                                ? 'bg-purple-700 text-white border-purple-800 shadow-xs'
                                : 'bg-[#DC2C2B] text-white border-[#DC2C2B] shadow-xs'
                              : opt.vip
                              ? 'bg-purple-50 text-purple-900 border-purple-300 hover:bg-purple-100'
                              : opt.soft || 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Customer Name
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Enter customer name"
                      className="input-saas w-full text-xs sm:text-sm py-2 font-medium text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Location / City
                    </label>
                    <CityLocationInput
                      value={customerLocation}
                      onChange={(val) => setCustomerLocation(val)}
                      placeholder="Search or type city (e.g. Salem, Bengaluru)"
                      className="input-saas w-full text-xs sm:text-sm py-2 pr-8 font-medium text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Purchase Purpose
                    </label>
                    <select
                      value={purchasePurpose}
                      onChange={(e) => setPurchasePurpose(e.target.value)}
                      className="input-saas w-full text-xs sm:text-sm py-2 font-medium"
                    >
                      {PURCHASE_PURPOSES.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Stove Model(s)
                    </label>
                    <select
                      value=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        const current = stoveModel ? stoveModel.split(',').map(s => s.trim()).filter(Boolean) : [];
                        if (!current.includes(val)) {
                          handleStoveChange([...current, val].join(', '));
                        }
                      }}
                      className="input-saas w-full text-xs sm:text-sm py-2 font-medium cursor-pointer"
                    >
                      <option value="">-- Add Stove Model --</option>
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
                    </select>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <input
                        type="text"
                        value={customStoveInput}
                        onChange={(e) => setCustomStoveInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const val = customStoveInput.trim();
                            if (!val) return;
                            const current = stoveModel ? stoveModel.split(',').map(s => s.trim()).filter(Boolean) : [];
                            if (!current.includes(val)) {
                              handleStoveChange([...current, val].join(', '));
                            }
                            setCustomStoveInput('');
                          }
                        }}
                        placeholder="Or type custom stove / model manually..."
                        className="input-saas flex-1 text-xs py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = customStoveInput.trim();
                          if (!val) return;
                          const current = stoveModel ? stoveModel.split(',').map(s => s.trim()).filter(Boolean) : [];
                          if (!current.includes(val)) {
                            handleStoveChange([...current, val].join(', '));
                          }
                          setCustomStoveInput('');
                        }}
                        className="px-3 py-1.5 text-xs font-bold bg-slate-900 text-white hover:bg-[#DC2C2B] rounded-lg transition-colors cursor-pointer shrink-0"
                      >
                        + Add
                      </button>
                    </div>
                    {stoveModel && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {stoveModel.split(',').map(s => s.trim()).filter(Boolean).map((m) => {
                          const prod = findStoveProduct(m);
                          return (
                            <span key={m} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs font-medium text-slate-800">
                              <span>{prod ? prod.shortName : m}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const remaining = stoveModel.split(',').map(s => s.trim()).filter(s => s && s !== m);
                                  handleStoveChange(remaining.join(', '));
                                }}
                                className="text-slate-500 hover:text-[#DC2C2B] cursor-pointer font-bold"
                                title="Remove"
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Stove Price (₹) <span className="font-normal text-slate-500">(Editable)</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={customStovePrice}
                          onChange={(e) => setCustomStovePrice(e.target.value)}
                          placeholder={
                            findStoveProduct(stoveModel)?.price
                              ? `Default: ₹${findStoveProduct(stoveModel).price}`
                              : 'Enter custom price (₹)'
                          }
                          className="input-saas w-full text-xs py-1.5 font-semibold"
                        />
                      </div>
                      <div className="flex flex-col justify-center">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isCustomizedStove}
                            onChange={(e) => setIsCustomizedStove(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                          />
                          <span className="text-xs font-bold text-slate-800">Customized Stove</span>
                        </label>
                        {isCustomizedStove && (
                          <input
                            type="text"
                            value={customStoveNote}
                            onChange={(e) => setCustomStoveNote(e.target.value)}
                            placeholder="Customization details (e.g. Size / Burner)"
                            className="input-saas w-full text-xs py-1 mt-1.5"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {['Order Confirmed', 'Converted', 'Delivered'].includes(newStatus) && (
                    <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-emerald-900 uppercase tracking-wider">
                          Order Confirmation &amp; Invoice Details (Required)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={savingInteraction || interactionSuccess}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <span>{savingInteraction ? 'Raising...' : 'Raise Requirement'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={checkingInvoice}
                            onClick={handleOpenGenerateInvoice}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <span>{checkingInvoice ? 'Checking...' : 'Open Invoices Portal'}</span>
                          </button>
                        </div>
                      </div>

                      {existingInvoiceMatch && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-3 flex-wrap">
                          <div className="text-xs text-amber-950">
                            <p className="font-extrabold">
                              Invoice {existingInvoiceMatch.invoiceNumber} already exists for {existingInvoiceMatch.customerName} ({existingInvoiceMatch.customerPhone})!
                            </p>
                            <p className="text-[11px] text-amber-800 mt-0.5">
                              Do you want to open the existing invoice or generate a new invoice for this customer?
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={`${isAdmin ? '/admin' : '/employee'}/invoices/edit/${existingInvoiceMatch._id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded-lg bg-white border border-amber-400 text-amber-900 text-[11px] font-bold hover:bg-amber-100"
                            >
                              Open Existing ({existingInvoiceMatch.invoiceNumber})
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setExistingInvoiceMatch(null);
                                window.open(buildNewInvoiceUrl(), '_blank', 'noopener,noreferrer');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800 cursor-pointer"
                            >
                              Generate New Anyway
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Phone Number *</label>
                          <input
                            type="text"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="Customer phone"
                            className="input-saas w-full text-xs py-1.5 font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Place of Supply *</label>
                          <select
                            value={placeOfSupply}
                            onChange={(e) => setPlaceOfSupply(e.target.value)}
                            className="input-saas w-full text-xs py-1.5 font-semibold bg-white"
                          >
                            {['Tamil Nadu', 'Kerala', 'Karnataka', 'Andhra Pradesh', 'Telangana', 'Maharashtra', 'Puducherry', 'Gujarat', 'Delhi', 'Other State'].map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Requirement Date *</label>
                          <input
                            type="date"
                            value={requirementDate}
                            onChange={(e) => setRequirementDate(e.target.value)}
                            className="input-saas w-full text-xs py-1.5 font-semibold"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Full Delivery Address *</label>
                          <input
                            type="text"
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="Door no, street, area, landmark..."
                            className="input-saas w-full text-xs py-1.5"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Pincode</label>
                            <input
                              type="text"
                              value={pincode}
                              onChange={(e) => setPincode(e.target.value)}
                              placeholder="600001"
                              className="input-saas w-full text-xs py-1.5"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Qty</label>
                            <input
                              type="number"
                              min="1"
                              value={orderQuantity}
                              onChange={(e) => setOrderQuantity(e.target.value)}
                              className="input-saas w-full text-xs py-1.5 font-bold"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={generateInvoice}
                            onChange={(e) => setGenerateInvoice(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600 cursor-pointer"
                          />
                          <span>Send Requirement to Inventory &amp; Generate Invoice</span>
                        </label>
                        <input
                          type="text"
                          value={invoiceNumber}
                          onChange={(e) => setInvoiceNumber(e.target.value)}
                          placeholder="Invoice # (optional)"
                          className="input-saas text-xs py-1 px-2.5 w-44"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        Next Follow-up Date
                      </label>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button type="button" onClick={() => setQuickFollowUp(1)} className="text-slate-500 hover:text-slate-900">
                          Tomorrow
                        </button>
                        <span className="text-slate-300">·</span>
                        <button type="button" onClick={() => setQuickFollowUp(3)} className="text-slate-500 hover:text-slate-900">
                          3 days
                        </button>
                        <span className="text-slate-300">·</span>
                        <button type="button" onClick={() => setQuickFollowUp(7)} className="text-slate-500 hover:text-slate-900">
                          1 week
                        </button>
                        {nextFollowUpDate && (
                          <>
                            <span className="text-slate-300">·</span>
                            <button type="button" onClick={() => setNextFollowUpDate('')} className="text-[#DC2C2B] hover:underline">
                              Clear
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    <input
                      type="date"
                      value={nextFollowUpDate}
                      onChange={(e) => setNextFollowUpDate(e.target.value)}
                      className="input-saas w-full text-xs sm:text-sm py-2 font-medium"
                    />
                  </div>
                </div>


                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Call Notes <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Add notes from your call with the customer..."
                    value={discussionRemarks}
                    onChange={(e) => setDiscussionRemarks(e.target.value)}
                    className="input-saas w-full text-xs sm:text-sm py-2 resize-none"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  {['Order Confirmed', 'Converted', 'Delivered'].includes(newStatus) ? (
                    <span className="text-xs text-slate-500">
                      Order confirmed — you can add payment & delivery details at the bottom.
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={savingInteraction || interactionSuccess}
                    className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-white transition-colors flex items-center gap-2 disabled:opacity-90 cursor-pointer shrink-0 ${
                      interactionSuccess
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-[#DC2C2B] hover:bg-[#B91C1C]'
                    }`}
                  >
                    {savingInteraction ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : interactionSuccess ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Updated!</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Save Update</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Live Order Fulfillment & Courier Label Tracker (For Confirmed Leads) */}
            {lead?.fulfillmentStatus && lead.fulfillmentStatus !== 'None' && lead?.channelOrderId && (
              <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/30 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                    Inventory &amp; Courier Dispatch Status
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    lead.fulfillmentStatus === 'Delivered'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : lead.fulfillmentStatus === 'InTransit'
                        ? 'bg-purple-100 text-purple-800 border-purple-300'
                        : lead.fulfillmentStatus === 'ProofUploaded'
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-sky-100 text-sky-800 border-sky-300'
                  }`}>
                    {lead.fulfillmentStatus === 'Requirement'
                      ? '1. Waiting Inventory Proof Photo'
                      : lead.fulfillmentStatus === 'ProofUploaded'
                        ? '2. Proof Uploaded — Ready to Upload Courier Label'
                        : lead.fulfillmentStatus === 'InTransit'
                          ? '3. In Transit (Label Uploaded)'
                          : '4. Delivered'}
                  </span>
                </div>

                {lead.proofStockPhoto && (
                  <div className="flex items-center gap-3 p-2.5 bg-white rounded-lg border border-slate-200">
                    <img
                      src={lead.proofStockPhoto.startsWith('http') ? lead.proofStockPhoto : `${import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || ''}${lead.proofStockPhoto}`}
                      alt="Stock Proof"
                      className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                    />
                    <div className="text-xs">
                      <p className="font-bold text-slate-800">Inventory Proof Stock Photo Uploaded</p>
                      <p className="text-slate-500">By {lead.proofUploadedBy || 'Inventory Team'}</p>
                    </div>
                  </div>
                )}

                {lead.fulfillmentStatus === 'ProofUploaded' && (
                  <div className="p-3 bg-white rounded-lg border border-amber-200 space-y-2.5">
                    <p className="text-xs font-bold text-slate-800">Upload Courier Shipping Label to Dispatch (Moves Stock to Transit)</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={deliveryMethod}
                        onChange={(e) => setDeliveryMethod(e.target.value)}
                        placeholder="Courier (e.g. ST Courier, Delhivery)"
                        className="input-saas text-xs py-1.5"
                      />
                      <input
                        type="text"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="AWB / Tracking No."
                        className="input-saas text-xs py-1.5"
                      />
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={(e) => setShippingLabelFile(e.target.files?.[0] || null)}
                        className="text-xs file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-900 file:text-white file:font-bold"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={uploadingLabel || !shippingLabelFile}
                      onClick={async () => {
                        try {
                          setUploadingLabel(true);
                          const fd = new FormData();
                          fd.append('shippingLabel', shippingLabelFile);
                          fd.append('courierPartner', deliveryMethod || 'Courier');
                          fd.append('awbNumber', trackingNumber || '');
                          await API.post(`/commerce/orders/${lead.channelOrderId}/shipping-label`, fd, {
                            headers: { 'Content-Type': 'multipart/form-data' }
                          });
                          fetchLeadDetails();
                          if (onLeadUpdated) onLeadUpdated();
                        } catch (err) {
                          alert(err.response?.data?.message || 'Failed to upload shipping label');
                        } finally {
                          setUploadingLabel(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {uploadingLabel ? 'Uploading Label...' : 'Upload Label & Move to Transit'}
                    </button>
                  </div>
                )}

                {lead.fulfillmentStatus === 'InTransit' && (
                  <div className="flex items-center justify-between gap-3 p-3 bg-white rounded-lg border border-purple-200 flex-wrap">
                    <div className="text-xs">
                      <p className="font-bold text-slate-800">
                        In Transit via {lead.deliveryDetails?.deliveryMethod || 'Courier'}
                        {lead.deliveryDetails?.trackingNumber ? ` (${lead.deliveryDetails.trackingNumber})` : ''}
                      </p>
                      {lead.shippingLabelUrl && (
                        <a
                          href={lead.shippingLabelUrl.startsWith('http') ? lead.shippingLabelUrl : `${import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || ''}${lead.shippingLabelUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-700 font-bold hover:underline"
                        >
                          View Uploaded Shipping Label
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={markingDelivered}
                      onClick={async () => {
                        try {
                          setMarkingDelivered(true);
                          await API.post(`/commerce/orders/${lead.channelOrderId}/deliver`);
                          fetchLeadDetails();
                          if (onLeadUpdated) onLeadUpdated();
                        } catch (err) {
                          alert(err.response?.data?.message || 'Failed to mark delivered');
                        } finally {
                          setMarkingDelivered(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {markingDelivered ? 'Updating...' : 'Mark Delivered (Reached Customer)'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Interaction History Timeline */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Customer Discussion History
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-medium">
                  {lead.interactionHistory?.length || 0} activities recorded
                </span>
              </div>

              {!lead.interactionHistory || lead.interactionHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No interactions recorded yet. Add your first discussion note above.
                </div>
              ) : (
                <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                  {lead.interactionHistory.map((item, idx) => {
                    const activityDate = new Date(item.activityDate);
                    const formattedDate = activityDate.toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    });
                    const formattedTime = activityDate.toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit'
                    });

                    return (
                      <div key={item._id || idx} className="relative group">
                        {/* Timeline Bullet */}
                        <div className="absolute -left-6 top-1 w-5 h-5 rounded-full bg-white border-2 border-indigo-500 flex items-center justify-center shadow-xs">
                          <div className="w-2 h-2 rounded-full bg-indigo-600" />
                        </div>

                        {/* Card Content */}
                        <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 hover:border-slate-300 transition-all text-xs space-y-1.5">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="font-bold text-slate-900">
                              {item.performedBy || 'Representative'}
                            </span>
                            <span className="text-xs text-slate-800 font-semibold">
                              {formattedDate} at {formattedTime}
                            </span>
                          </div>

                          {/* Status Transition Badge */}
                          <div className="flex items-center gap-2 flex-wrap">
                            {item.previousStatus && item.previousStatus !== 'None' ? (
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-500 line-through text-[11px] font-medium">{item.previousStatus}</span>
                                <span className="text-slate-400">➔</span>
                                <LeadStatusBadge status={item.newStatus} size="sm" showIcon={false} />
                              </div>
                            ) : (
                              <LeadStatusBadge status={item.newStatus} size="sm" showIcon={false} />
                            )}

                            {item.nextFollowUpDate && (
                              <span className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-bold flex items-center gap-1 ml-auto">
                                <CalendarDays className="w-3.5 h-3.5 text-amber-700" />
                                <span>Next: {new Date(item.nextFollowUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                              </span>
                            )}
                          </div>

                          {/* Discussion Notes */}
                          <p className="text-slate-700 leading-relaxed font-normal pt-1 whitespace-pre-wrap">
                            {item.discussionRemarks}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Order, Payment & Delivery */}
            <div className="border border-slate-200 rounded-lg bg-white">
              <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Order, Payment & Delivery
                  </h3>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded border ${
                    lead.paymentDetails?.paymentStatus === 'Fully Paid'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : lead.paymentDetails?.paymentStatus === 'Advance Paid'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}>
                    {lead.paymentDetails?.paymentStatus || 'Unpaid'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const pay = lead.paymentDetails || {};
                    const stoveProd = findStoveProduct(lead.stoveModel || stoveModel);
                    const defaultTotal = pay.totalAmount || (stoveProd ? stoveProd.price : '');
                    setTotalAmount(defaultTotal ? String(defaultTotal) : '');
                    setAmountPaid(pay.amountPaid ? String(pay.amountPaid) : '');
                    setPaymentStatus(pay.paymentStatus || (lead.status === 'Order Confirmed' ? 'Advance Paid' : 'Unpaid / Pending'));
                    setPaymentMode(pay.paymentMode || 'Google Pay / UPI');
                    setTransactionId(pay.transactionId || '');
                    setPaymentNotes(pay.paymentNotes || '');
                    setIsEditingPayment(!isEditingPayment);
                  }}
                  className="px-3 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  {isEditingPayment ? 'Cancel' : 'Edit'}
                </button>
              </div>

              {directPaymentSuccess && (
                <div className="mx-4 mt-3 px-3 py-2 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Payment details saved.</span>
                </div>
              )}

              {/* Clean Key-Value Summary */}
              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Total Amount</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ₹{Number(lead.paymentDetails?.totalAmount || 0).toLocaleString('en-IN')}
                  </span>
                </div>

                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Amount Paid</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ₹{Number(lead.paymentDetails?.amountPaid || 0).toLocaleString('en-IN')}
                  </span>
                  {lead.paymentDetails?.paymentMode && (
                    <span className="text-xs text-slate-500 block mt-0.5">
                      {lead.paymentDetails.paymentMode}
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Balance Due</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ₹{Number(lead.paymentDetails?.balanceDue || 0).toLocaleString('en-IN')}
                  </span>
                </div>

                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Payment Proof</span>
                  {lead.paymentDetails?.paymentProofUrl ? (
                    <div className="flex items-center gap-3 text-xs">
                      <a
                        href={getLeadPaymentProofUrl(lead.paymentDetails.paymentProofUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-slate-900 hover:text-[#DC2C2B] underline"
                      >
                        View Proof
                      </a>
                      <button
                        type="button"
                        onClick={handleDeletePaymentProof}
                        disabled={uploadingPaymentProof}
                        className="text-slate-500 hover:text-[#DC2C2B] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2C2B] hover:underline">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingPaymentProof ? 'Uploading...' : 'Upload proof'}</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            handleDirectPaymentProofUpload(e.target.files[0]);
                          }
                        }}
                        disabled={uploadingPaymentProof}
                      />
                    </label>
                  )}
                  {lead.paymentDetails?.transactionId && (
                    <span className="text-xs text-slate-500 block mt-0.5 truncate" title={lead.paymentDetails.transactionId}>
                      Ref: {lead.paymentDetails.transactionId}
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Bill / Invoice</span>
                  {lead.billDocument?.url ? (
                    <div className="flex items-center gap-3 text-xs">
                      <a
                        href={getLeadBillUrl(lead.billDocument.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-slate-900 hover:text-[#DC2C2B] underline"
                      >
                        View Invoice
                      </a>
                      <button
                        type="button"
                        onClick={handleDeleteBill}
                        disabled={uploadingBill}
                        className="text-slate-500 hover:text-[#DC2C2B] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2C2B] hover:underline">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingBill ? 'Uploading...' : 'Upload bill'}</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            handleDirectBillUpload(e.target.files[0]);
                          }
                        }}
                        disabled={uploadingBill}
                      />
                    </label>
                  )}
                </div>

                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Delivery</span>
                  <span className="text-sm font-medium text-slate-900 block">
                    {lead.deliveryDetails?.deliveryMethod
                      ? `${lead.deliveryDetails.deliveryMethod}${lead.deliveryDetails.trackingNumber ? ` (${lead.deliveryDetails.trackingNumber})` : ''}`
                      : 'Not set'}
                  </span>
                </div>
              </div>

              {/* INLINE PAYMENT DETAILS EDITOR PANEL (Opens when clicking Edit Payment or Metric Cards) */}
              {isEditingPayment && (
                <div className="mt-4 pt-4 border-t border-emerald-300/80 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-emerald-200 animate-fade-in space-y-4">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                        <DollarSign className="w-4 h-4 text-emerald-700" />
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-tight">
                          Edit Payment Received & Proof
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Update how much the customer paid, total price, payment method, and proof
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsEditingPayment(false)}
                      className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Payment Status Buttons */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                      Payment Type / Status
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { id: 'Advance Paid', label: '⚡ Advance Paid', activeClass: 'bg-amber-500 text-white border-amber-600' },
                        { id: 'Fully Paid', label: '✅ Fully Paid', activeClass: 'bg-emerald-600 text-white border-emerald-700' },
                        { id: 'Cash on Delivery (COD)', label: '🚚 Cash on Delivery (COD)', activeClass: 'bg-blue-600 text-white border-blue-700' },
                        { id: 'Unpaid / Pending', label: '⏳ Unpaid / Pending', activeClass: 'bg-slate-700 text-white border-slate-800' }
                      ].map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setPaymentStatus(t.id)}
                          className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-all text-center cursor-pointer ${
                            paymentStatus === t.id
                              ? `${t.activeClass} shadow-2xs`
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Amounts Grid with Real-time Balance Calculation */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                        <span>Total Order Price (₹)</span>
                        {(stoveModel || lead.stoveModel) && (
                          <button
                            type="button"
                            onClick={() => {
                              const prod = findStoveProduct(stoveModel || lead.stoveModel);
                              if (prod?.price) setTotalAmount(String(prod.price));
                            }}
                            className="text-[10px] text-indigo-600 hover:underline font-semibold"
                          >
                            Auto-fill Price
                          </button>
                        )}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                        <input
                          type="number"
                          placeholder="e.g. 10000"
                          value={totalAmount}
                          onChange={(e) => setTotalAmount(e.target.value)}
                          className="input-saas w-full pl-7 text-xs sm:text-sm py-1.5 font-mono font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-emerald-800 mb-1 flex items-center justify-between">
                        <span>Amount Paid by Customer (₹) *</span>
                        {Number(amountPaid) > 0 && (
                          <span className="text-[10px] text-emerald-600 font-bold">Received</span>
                        )}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600 font-bold text-sm">₹</span>
                        <input
                          type="number"
                          placeholder="e.g. 5000"
                          value={amountPaid}
                          onChange={(e) => handleAmountPaidChange(e.target.value)}
                          className="input-saas w-full pl-7 text-xs sm:text-sm py-1.5 font-mono font-black text-emerald-700 border-emerald-300 ring-1 ring-emerald-400/30 bg-emerald-50/50"
                          autoFocus
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Remaining Balance Due (₹)
                      </label>
                      <div className="h-[34px] px-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between font-mono font-bold text-xs">
                        <span className={(Math.max(0, (Number(totalAmount) || 0) - (Number(amountPaid) || 0))) > 0 ? 'text-amber-700 font-black' : 'text-emerald-700 font-black'}>
                          ₹{Math.max(0, (Number(totalAmount) || 0) - (Number(amountPaid) || 0)).toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {(Number(amountPaid) || 0) >= (Number(totalAmount) || 0) && (Number(totalAmount) > 0)
                            ? '✅ Zero Balance' 
                            : 'To collect on delivery'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Payment Mode & Reference Number */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Payment Method / Mode
                      </label>
                      <select
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value)}
                        className="input-saas w-full text-xs py-1.5 font-medium cursor-pointer"
                      >
                        <option value="Google Pay / UPI">Google Pay / UPI</option>
                        <option value="PhonePe">PhonePe</option>
                        <option value="Paytm">Paytm</option>
                        <option value="Bank Transfer (IMPS / NEFT)">Bank Transfer (IMPS / NEFT)</option>
                        <option value="Cash">Cash</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Other">Other Mode</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Transaction Reference / UTR Number
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 431289123891 or GPay UPI Ref"
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        className="input-saas w-full text-xs py-1.5 font-mono"
                      />
                    </div>
                  </div>

                  {/* Payment Proof File Attachment */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Payment Screenshot / Receipt Document (PNG, JPG, PDF)
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 transition-colors">
                        <Upload className="w-3.5 h-3.5 text-slate-600" />
                        <span>{paymentProofFile ? 'Change Selected File' : '+ Select Payment Proof'}</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.[0]) setPaymentProofFile(e.target.files[0]);
                          }}
                        />
                      </label>

                      {paymentProofFile && (
                        <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-xl text-xs font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate max-w-[200px]">{paymentProofFile.name}</span>
                          <button
                            type="button"
                            onClick={() => setPaymentProofFile(null)}
                            className="text-rose-600 hover:text-rose-800 ml-1 font-bold"
                          >
                            ×
                          </button>
                        </div>
                      )}

                      {lead.paymentDetails?.paymentProofUrl && !paymentProofFile && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-500">Currently:</span>
                          <a
                            href={getLeadPaymentProofUrl(lead.paymentDetails.paymentProofUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-emerald-700 font-bold hover:underline inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Existing Proof Attached</span>
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Editor Action Buttons */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsEditingPayment(false)}
                      className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                      disabled={savingPaymentDirect}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveDirectPayment}
                      disabled={savingPaymentDirect}
                      className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {savingPaymentDirect ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving Payment...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Save Payment Details</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Sticky Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>Customer ID: <strong className="font-mono text-slate-700">{lead?._id?.slice(-8).toUpperCase()}</strong></span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              form="lead-update-form"
              disabled={savingInteraction || interactionSuccess}
              className={`px-4 py-1.5 rounded-lg text-white font-medium transition-colors flex items-center gap-1.5 disabled:opacity-90 cursor-pointer ${
                interactionSuccess
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#DC2C2B] hover:bg-[#B91C1C]'
              }`}
            >
              {savingInteraction ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : interactionSuccess ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Updated!</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Save Update</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Stove Photos & Videos Viewer */}
      <StoveMediaViewerModal
        isOpen={isMediaViewerOpen}
        onClose={() => setIsMediaViewerOpen(false)}
        stoveNameOrId={stoveModel || lead?.stoveModel}
        customerPhone={lead?.phoneNumber || lead?.normalizedPhone || lead?.phone}
        customerName={lead?.customerName || lead?.name}
      />

      {/* Forward Lead Modal */}
      <ForwardLeadModal
        isOpen={isForwardOpen}
        onClose={() => setIsForwardOpen(false)}
        lead={lead}
        onForwarded={(updated) => {
          if (onLeadUpdated) onLeadUpdated(updated);
          if (onClose) onClose();
        }}
      />
    </div>,
    document.body
  );
};

export default LeadDetailsModal;

