import { useState, useEffect, useRef, forwardRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Plus, Trash2, FileText, Loader2, ArrowLeft, Download, Save, Eye, 
  Edit2, Search, CheckCircle, Clock, XCircle, X, Calendar, LayoutDashboard, UploadCloud
} from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { socket } from '../../services/socket';
import CompanyDropdown from '../../components/CompanyDropdown';
import { companies as staticCompanies, defaultBankDetails } from '../../data/companyConfig';
import { useCompany } from '../../store/CompanyContext';
import useAuthStore from '../../store/authStore';
import InvoiceA4Template, { numberToWords, formatDate, buildInvoiceTemplateProps } from '../../components/InvoiceA4Template';
import './InvoiceTemplateEditor.css';

// ═══════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════
const InvoiceTemplateEditor = ({ isQuotation = false }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const email = (user?.email || '').trim().toLowerCase();
  const staffId = (user?.staffId || '').trim().toUpperCase();
  const name = (user?.name || '').trim().toLowerCase();
  const isAdmin = user?.role === 'admin' || user?.role === 'administrator' || email === 'admin@company.com' || staffId === 'SM4024' || name === 'admin user';
  const topRef = useRef(null);
  const templateRef = useRef(null);
  const listPdfTemplateRef = useRef(null);

  // Editing state (either via URL /:id or clicking inline edit in list below)
  const [editingDocId, setEditingDocId] = useState(id || null);
  const isEditMode = !!editingDocId;

  // ── Document Core State ───────────────────────────────────────
  const [documentType, setDocumentType] = useState(isQuotation ? 'quotation' : 'invoice');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [challanNumber, setChallanNumber] = useState('');
  const [challanDate, setChallanDate] = useState('');
  const [qtyLabel, setQtyLabel] = useState('Qty');
  const [createdAtTime, setCreatedAtTime] = useState(new Date());
  const [approvalPhoto, setApprovalPhoto] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Customer State
  const [customerName, setCustomerName] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerIdNumber, setCustomerIdNumber] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState('');
  const [showInvoiceDetails, setShowInvoiceDetails] = useState(false);
  const [showBankDetails, setShowBankDetails] = useState(false);

  const INDIAN_STATES = [
    'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam',
    'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu',
    'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
    'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh',
    'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
    'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
    'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
  ];

  // Company State
  const { companies: contextCompanies, fetchCompanies, selectedCompany: layoutCompany } = useCompany();
  const companiesList = contextCompanies && contextCompanies.length > 0 ? contextCompanies : Object.values(staticCompanies);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');

  const [companyPhone, setCompanyPhone] = useState('');
  const [bankDetails, setBankDetails] = useState({
    accountName: defaultBankDetails.accountName,
    bankName: defaultBankDetails.bankName,
    accountNumber: defaultBankDetails.accountNumber,
    ifscCode: defaultBankDetails.ifscCode,
    branchName: defaultBankDetails.branchName
  });

  // Amount In Words
  const [customAmountInWords, setCustomAmountInWords] = useState('');
  const [isCustomWords, setIsCustomWords] = useState(false);

  // Discount
  const [discountInput, setDiscountInput] = useState('');
  const [advanceInput, setAdvanceInput] = useState('');
  const [remainingLabel, setRemainingLabel] = useState('Remaining Unpaid');
  const [courierName, setCourierName] = useState('');
  const [trackingId, setTrackingId] = useState('');
  const [discountType, setDiscountType] = useState('percentage');

  // Items
  const [items, setItems] = useState([
    { productName: '', hsnCode: '7321', qty: 1, rate: 0, gstPercent: 0 }
  ]);
  const [availableProducts, setAvailableProducts] = useState([]);

  // UI / Status States
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [generatingPDF, setGeneratingPDF] = useState(false);

  // Modal Preview States
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewDocData, setPreviewDocData] = useState(null); // If viewing an existing doc from list, or null for current editor
  const [modalScale, setModalScale] = useState(1);
  const modalPreviewWrapperRef = useRef(null);

  // On-Page Live Preview & View Mode States - Default to Split View (Editor & Live Preview)
  const [viewMode, setViewMode] = useState('split'); // 'form' | 'split' | 'preview'
  const [onPageScale, setOnPageScale] = useState(0.82);
  const [customZoom, setCustomZoom] = useState(null);
  const onPagePreviewWrapperRef = useRef(null);

  // PDF Generation from List
  const [docForPdfDownload, setDocForPdfDownload] = useState(null);

  // ── Invoices / Quotations List State (Shown Below Editor) ──────
  const [documentsList, setDocumentsList] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'yesterday' | 'this_week' | 'this_month' | 'previous_month' | 'custom_date' | 'custom_range'
  const [customDate, setCustomDate] = useState('');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  // Determine active company object
  const selectedCompany = companiesList.find(c => 
    (c._id && c._id === selectedCompanyId) || 
    (c.id && c.id === selectedCompanyId) || 
    c.name === selectedCompanyId ||
    c.name?.toLowerCase().replace(/\s+/g, '') === String(selectedCompanyId)?.toLowerCase().replace(/\s+/g, '')
  ) || companiesList[0];

  // Helper to get company config for any list item
  const getCompanyConfigForDoc = (companyObjOrId) => {
    if (!companyObjOrId) return staticCompanies.smgroups;
    let compName = typeof companyObjOrId === 'object' ? companyObjOrId.name : '';
    let compId = typeof companyObjOrId === 'object' ? (companyObjOrId._id || companyObjOrId.id) : companyObjOrId;
    
    if (compName) {
      const found = companiesList.find(c => c.name?.toLowerCase() === compName.toLowerCase());
      if (found) return { ...found, ...companyObjOrId };
    }
    const foundById = companiesList.find(c => c._id === compId || c.id === compId);
    if (foundById) return foundById;
    if (typeof companyObjOrId === 'object') return companyObjOrId;
    return staticCompanies.smgroups;
  };

  // Sync documentType with prop
  useEffect(() => {
    setDocumentType(isQuotation ? 'quotation' : 'invoice');
  }, [isQuotation]);

  // Sync selected company from layout header or defaults
  useEffect(() => {
    if (layoutCompany) {
      setSelectedCompanyId(layoutCompany._id || layoutCompany.id || layoutCompany.name);
    } else if (!selectedCompanyId && companiesList.length > 0) {
      setSelectedCompanyId(companiesList[0]._id || companiesList[0].id || 'smgroups');
    }
  }, [layoutCompany, companiesList]);

  // Sync bank details and defaults when company changes
  useEffect(() => {
    if (!isEditMode && selectedCompany) {
      setCompanyPhone(selectedCompany.phone || '');
      const compBank = (selectedCompany.bankDetails && selectedCompany.bankDetails.accountNumber)
        ? selectedCompany.bankDetails
        : (staticCompanies[selectedCompany.id]?.bankDetails || defaultBankDetails);

      setBankDetails({
        accountName: compBank.accountName || defaultBankDetails.accountName,
        bankName: compBank.bankName || defaultBankDetails.bankName,
        accountNumber: compBank.accountNumber || defaultBankDetails.accountNumber,
        ifscCode: compBank.ifscCode || defaultBankDetails.ifscCode,
        branchName: compBank.branchName || defaultBankDetails.branchName
      });

      const compHsn = selectedCompany.defaultHsn || '7321';
      const compGst = selectedCompany.defaultGstRate !== undefined ? selectedCompany.defaultGstRate : 0;
      const compDiscount = selectedCompany.defaultDiscount !== undefined ? selectedCompany.defaultDiscount : 0;

      setItems(prevItems => prevItems.map(item => ({
        ...item,
        hsnCode: (!item.productName && (!item.hsnCode || item.hsnCode === '7321')) ? compHsn : (item.hsnCode || compHsn),
        gstPercent: (!item.productName && item.gstPercent === 0) ? compGst : (item.gstPercent !== undefined ? item.gstPercent : compGst)
      })));

      if (compDiscount > 0 && !discountInput) {
        setDiscountInput(String(compDiscount));
      }
    }
  }, [selectedCompany, isEditMode]);

  // Auto-fetch next sequential document number for new docs
  const fetchNextDocNumber = async () => {
    try {
      const res = await api.get(`/invoices/next-number?type=${documentType}`);
      if (res.data?.nextNumber) {
        setInvoiceNumber(res.data.nextNumber);
      }
    } catch (err) {
      console.error('Failed to fetch next document number:', err);
    }
  };

  useEffect(() => {
    if (!isEditMode) {
      fetchNextDocNumber();
    }
  }, [isEditMode, documentType]);

  // ── Fetch Invoices / Quotations List for Bottom Section ─────────
  const fetchDocumentsList = async () => {
    try {
      setListLoading(true);
      const url = isQuotation ? '/invoices?type=quotation' : '/invoices';
      const res = await api.get(url);
      const rawDocs = res.data;
      const docsArray = Array.isArray(rawDocs)
        ? rawDocs
        : Array.isArray(rawDocs?.data)
        ? rawDocs.data
        : Array.isArray(rawDocs?.invoices)
        ? rawDocs.invoices
        : [];
      setDocumentsList(docsArray);
    } catch {
      toast.error(`Failed to load ${isQuotation ? 'quotations' : 'invoices'} list`);
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanies?.();
    fetchDocumentsList();
    // Sync live SriTech products first, then load inventory products for billing suggestions
    api.post('/products/sync-sritech')
      .catch(() => {})
      .finally(() => {
        api.get('/products')
          .then(res => {
            const raw = res.data;
            const prods = Array.isArray(raw)
              ? raw
              : Array.isArray(raw?.products)
              ? raw.products
              : Array.isArray(raw?.data)
              ? raw.data
              : [];
            setAvailableProducts(prods);
          })
          .catch(() => {});
      });
  }, [isQuotation]);

  // Real-time socket listeners for list and company sync
  useEffect(() => {
    const handleListUpdate = () => {
      fetchDocumentsList();
    };

    const handleCompanySync = () => {
      fetchCompanies?.();
    };

    socket.on('invoiceCreated', handleListUpdate);
    socket.on('invoiceUpdated', handleListUpdate);
    socket.on('invoiceDeleted', handleListUpdate);
    socket.on('paymentApproved', handleListUpdate);
    socket.on('paymentRejected', handleListUpdate);
    socket.on('company_updated', handleCompanySync);
    socket.on('company_created', handleCompanySync);
    socket.on('company_deleted', handleCompanySync);

    return () => {
      socket.off('invoiceCreated', handleListUpdate);
      socket.off('invoiceUpdated', handleListUpdate);
      socket.off('invoiceDeleted', handleListUpdate);
      socket.off('paymentApproved', handleListUpdate);
      socket.off('paymentRejected', handleListUpdate);
      socket.off('company_updated', handleCompanySync);
      socket.off('company_created', handleCompanySync);
      socket.off('company_deleted', handleCompanySync);
    };
  }, [isQuotation]);

  // ── Load document in edit mode ────────────────────────────────
  const loadDocumentForEdit = async (docId) => {
    if (!isAdmin) {
      toast.error('Only administrators are authorized to edit existing documents.');
      return;
    }
    try {
      setLoading(true);
      const res = await api.get(`/invoices/${docId}`);
      const inv = res.data?.data || res.data?.invoice || res.data;
      if (!inv || (!inv._id && !inv.invoiceNumber)) {
        throw new Error('Invalid invoice payload');
      }
      setEditingDocId(docId);
      setDocumentType(inv.type || (isQuotation ? 'quotation' : 'invoice'));
      setCustomerName(inv.customerName || '');
      setCustomerPhone(inv.customerPhone || '');
      setCustomerAddress(inv.customerAddress || '');
      setCustomerIdNumber(inv.customerIdNumber || '');
      setPlaceOfSupply(inv.placeOfSupply || '');
      setInvoiceNumber(inv.invoiceNumber || '');
      if (inv.invoiceDate || inv.createdAt) {
        setInvoiceDate(new Date(inv.invoiceDate || inv.createdAt).toISOString().split('T')[0]);
      }
      if (inv.createdAt) {
        setCreatedAtTime(new Date(inv.createdAt));
      }
      if (inv.companyPhone) setCompanyPhone(inv.companyPhone);
      if (inv.bankDetails) setBankDetails(inv.bankDetails);
      if (inv.challanNumber) setChallanNumber(inv.challanNumber);
      if (inv.challanDate) setChallanDate(inv.challanDate);
      if (inv.amountInWords) {
        setCustomAmountInWords(inv.amountInWords);
        setIsCustomWords(true);
      } else {
        setIsCustomWords(false);
        setCustomAmountInWords('');
      }
      setQtyLabel(inv.qtyLabel || 'Qty');
      setApprovalPhoto(inv.approvalPhoto || '');
      if (inv.discount) {
        setDiscountInput(String(inv.discount));
        setDiscountType('amount');
      } else {
        setDiscountInput('');
        setDiscountType('percentage');
      }
      if (inv.companyId) {
        const compName = typeof inv.companyId === 'object' ? inv.companyId.name : '';
        const compIdStr = typeof inv.companyId === 'object' ? inv.companyId._id : inv.companyId;
        const foundComp = companiesList.find(
          c => (compName && c.name?.toLowerCase() === compName.toLowerCase()) || 
               c._id === compIdStr || 
               c.id === compIdStr
        );
        if (foundComp) {
          setSelectedCompanyId(foundComp._id || foundComp.id);
        }
      }
      if (inv.items?.length > 0) {
        setItems(inv.items.map(item => ({
          productName: item.name || item.productName || '',
          hsnCode: item.hsnCode || inv.hsnCode || '7321',
          qty: item.qty || 1,
          rate: item.price || item.rate || 0,
          gstPercent: item.gstPercent ?? inv.taxRate ?? 0
        })));
      }

      // Smooth scroll to top editor
      if (topRef.current) {
        topRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    } catch {
      toast.error('Failed to load document details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      if (!isAdmin) {
        toast.error('Only administrators are authorized to edit existing documents.');
        navigate(isQuotation ? '/employee/quotations' : '/employee/invoices');
        return;
      }
      loadDocumentForEdit(id);
    }
  }, [id, isAdmin]);

  // Reset Form to Fresh State
  const handleResetForm = () => {
    setEditingDocId(null);
    setCustomerName('');
    setCustomerAddress('');
    setCustomerPhone('');
    setCustomerIdNumber('');
    setPlaceOfSupply('');
    setChallanNumber('');
    setChallanDate('');
    setApprovalPhoto('');
    setIsCustomWords(false);
    setCustomAmountInWords('');
    setDiscountInput('');
    setCreatedAtTime(new Date());
    setInvoiceDate(new Date().toISOString().split('T')[0]);
    setItems([
      { 
        productName: '', 
        hsnCode: selectedCompany?.defaultHsn || '7321', 
        qty: 1, 
        rate: 0, 
        gstPercent: selectedCompany?.defaultGstRate !== undefined ? selectedCompany.defaultGstRate : 0 
      }
    ]);
    fetchNextDocNumber();
    setViewMode('split');
  };

  // ── Calculations (GST is included in product price) ──────────
  const calculateItemTotal = (item) => {
    return (Number(item.rate) || 0) * (Number(item.qty) || 0);
  };

  const calculateItemTaxableValue = (item) => {
    const total = calculateItemTotal(item);
    const gstRate = Number(item.gstPercent) || 0;
    if (gstRate <= 0) return total;
    return Number((total / (1 + gstRate / 100)).toFixed(2));
  };

  const calculateItemGST = (item) => {
    const total = calculateItemTotal(item);
    const taxable = calculateItemTaxableValue(item);
    return Number((total - taxable).toFixed(2));
  };

  const discountValParsed = parseFloat(discountInput) || 0;
  const itemsTotal = items.reduce((sum, item) => sum + calculateItemTotal(item), 0);
  const discountAmount = discountType === 'percentage'
    ? (itemsTotal * discountValParsed / 100)
    : discountValParsed;

  const grandTotal = Number(Math.max(0, itemsTotal - discountAmount).toFixed(2));
  const netRatio = itemsTotal > 0 ? (grandTotal / itemsTotal) : 0;
  const totalTaxableAmount = Number(items.reduce((sum, item) => {
    const lineNet = calculateItemTotal(item) * netRatio;
    const gstRate = Number(item.gstPercent) || 0;
    return sum + (gstRate > 0 ? (lineNet / (1 + gstRate / 100)) : lineNet);
  }, 0).toFixed(2));
  const totalGSTAmount = Number((grandTotal - totalTaxableAmount).toFixed(2));
  const halfGST = Number((totalGSTAmount / 2).toFixed(2));
  const isInterState = Boolean(placeOfSupply && placeOfSupply.trim().toLowerCase() !== 'tamil nadu');
  const advanceAmount = Math.min(grandTotal, Math.max(0, parseFloat(advanceInput) || 0));
  const codAmount = Math.max(0, grandTotal - advanceAmount);
  const autoAmountInWords = numberToWords(grandTotal);
  const displayAmountInWords = isCustomWords ? customAmountInWords : autoAmountInWords;

  // ── Item Handlers ─────────────────────────────────────────────
  const handleAddItem = () => {
    if (items.length >= 10) {
      toast.error('Maximum 10 items allowed on template');
      return;
    }
    setItems([
      ...items, 
      { 
        productName: '', 
        hsnCode: selectedCompany?.defaultHsn || '7321', 
        qty: 1, 
        rate: 0, 
        gstPercent: selectedCompany?.defaultGstRate !== undefined ? selectedCompany.defaultGstRate : 0 
      }
    ]);
  };

  const handleRemoveItem = (index) => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (index, field, value) => {
    setItems(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  // ── Photo Upload ──────────────────────────────────────────────
  const [photoDragActive, setPhotoDragActive] = useState(false);

  const processPhotoFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file (PNG, JPG, JPEG, WEBP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Photo exceeds 5MB limit');
      return;
    }

    const formData = new FormData();
    formData.append('photo', file);

    setUploadingPhoto(true);
    try {
      const res = await api.post('/invoices/upload-approval-photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setApprovalPhoto(res.data.photoPath);
      toast.success('Photo proof uploaded successfully!');
    } catch {
      toast.error('Failed to upload proof photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) processPhotoFile(file);
  };

  const handlePhotoDrag = (e, active) => {
    e.preventDefault();
    e.stopPropagation();
    setPhotoDragActive(active);
  };

  const handlePhotoDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setPhotoDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) processPhotoFile(file);
  };

  // ── Save / Update to Database ─────────────────────────────────
  const handleSave = async () => {
    if (!customerName || !customerName.trim()) {
      toast.error('Please enter Customer Name');
      return;
    }
    if (!customerAddress || !customerAddress.trim()) {
      toast.error('Please enter Customer Address');
      return;
    }
    if (!customerPhone || !customerPhone.trim()) {
      toast.error('Please enter Customer Phone Number');
      return;
    }
    if (!placeOfSupply || !placeOfSupply.trim()) {
      toast.error('Please select Place Of Supply (State)');
      return;
    }
    if (items.some(item => !item.productName || !item.rate)) {
      toast.error('Please fill all product names and rates');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerName,
        customerPhone,
        customerAddress,
        customerIdNumber,
        placeOfSupply,
        invoiceNumber: invoiceNumber ? invoiceNumber.trim() : undefined,
        invoiceDate: invoiceDate ? new Date(invoiceDate).toISOString() : undefined,
        type: documentType,
        items: items.map(item => ({
          name: item.productName,
          productName: item.productName,
          category: 'General',
          price: Number(item.rate),
          rate: Number(item.rate),
          qty: Number(item.qty),
          hsnCode: item.hsnCode || '7321',
          gstPercent: Number(item.gstPercent) || 0
        })),
        hsnCode: items[0]?.hsnCode || '7321',
        taxRate: Number(items[0]?.gstPercent) || 0,
        tax: totalGSTAmount,
        taxableValue: totalTaxableAmount,
        discount: discountAmount,
        advanceAmount,
        codAmount,
        courierName: courierName.trim(),
        trackingId: trackingId.trim(),
        companyId: selectedCompany?._id || selectedCompany?.id,
        companyPhone,
        bankDetails,
        challanNumber,
        challanDate,
        qtyLabel,
        approvalPhoto,
        amountInWords: displayAmountInWords
      };

      if (isEditMode) {
        if (!isAdmin) {
          toast.error('Only administrators are authorized to edit existing documents.');
          return;
        }
        await api.put(`/invoices/${editingDocId}`, payload);
        toast.success(`${documentType === 'quotation' ? 'Quotation' : 'Invoice'} updated successfully!`);
        handleResetForm();
        fetchDocumentsList();
      } else {
        const res = await api.post('/invoices', payload);
        toast.success(res.data.message || `${documentType === 'quotation' ? 'Quotation' : 'Invoice'} created successfully!`);
        handleResetForm();
        fetchDocumentsList();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Delete Document from List ─────────────────────────────────
  const handleDeleteDoc = async (docId) => {
    if (!isAdmin) {
      toast.error('Only administrators are authorized to delete documents.');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete this ${isQuotation ? 'quotation' : 'invoice'} permanently?`)) return;
    try {
      await api.delete(`/invoices/${docId}`);
      toast.success(`${isQuotation ? 'Quotation' : 'Invoice'} deleted successfully`);
      if (editingDocId === docId) {
        handleResetForm();
      }
      fetchDocumentsList();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete');
    }
  };

  // ── Client PDF Generation for Editor Draft (Save first, then download exact preview) ──
  const handleGeneratePDF = async () => {
    if (!customerName || !customerName.trim()) {
      toast.error('Please enter Customer Name');
      return;
    }
    if (!customerAddress || !customerAddress.trim()) {
      toast.error('Please enter Customer Address');
      return;
    }
    if (!customerPhone || !customerPhone.trim()) {
      toast.error('Please enter Customer Phone Number');
      return;
    }
    if (!placeOfSupply || !placeOfSupply.trim()) {
      toast.error('Please select Place Of Supply (State)');
      return;
    }
    if (!items || items.length === 0) {
      toast.error('Please add at least one product item before downloading PDF');
      return;
    }
    if (items.some(item => !item.productName || !item.rate)) {
      toast.error('Please fill all product names and rates');
      return;
    }

    setGeneratingPDF(true);
    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        customerIdNumber: customerIdNumber ? customerIdNumber.trim() : '',
        placeOfSupply: placeOfSupply.trim(),
        invoiceNumber: invoiceNumber ? invoiceNumber.trim() : undefined,
        invoiceDate: invoiceDate ? new Date(invoiceDate).toISOString() : undefined,
        type: documentType,
        items: items.map(item => ({
          name: item.productName,
          productName: item.productName,
          category: 'General',
          price: Number(item.rate),
          rate: Number(item.rate),
          qty: Number(item.qty),
          hsnCode: item.hsnCode || '7321',
          gstPercent: Number(item.gstPercent) || 0
        })),
        hsnCode: items[0]?.hsnCode || '7321',
        taxRate: Number(items[0]?.gstPercent) || 0,
        tax: totalGSTAmount,
        taxableValue: totalTaxableAmount,
        discount: discountAmount,
        advanceAmount,
        codAmount,
        courierName: courierName.trim(),
        trackingId: trackingId.trim(),
        companyId: selectedCompany?._id || selectedCompany?.id,
        companyPhone: companyPhone || selectedCompany?.phone || '+91 9488316728',
        bankDetails,
        challanNumber,
        challanDate,
        qtyLabel,
        approvalPhoto,
        amountInWords: displayAmountInWords
      };

      // 1. Save / Update to Database first
      let currentDocNum = invoiceNumber;
      try {
        if (isEditMode && editingDocId) {
          if (!isAdmin) {
            toast.error('Only administrators are authorized to edit existing documents.');
            setGeneratingPDF(false);
            return;
          }
          const res = await api.put(`/invoices/${editingDocId}`, payload);
          if (res.data?.invoice?.invoiceNumber) {
            currentDocNum = res.data.invoice.invoiceNumber;
            setInvoiceNumber(res.data.invoice.invoiceNumber);
          }
          toast.success(`${documentType === 'quotation' ? 'Quotation' : 'Invoice'} updated in database!`);
        } else {
          const res = await api.post('/invoices', payload);
          if (res.data?.invoice) {
            if (res.data.invoice.invoiceNumber) {
              currentDocNum = res.data.invoice.invoiceNumber;
              setInvoiceNumber(res.data.invoice.invoiceNumber);
            }
            if (res.data.invoice._id) {
              setEditingDocId(res.data.invoice._id);
            }
          }
          toast.success(`${documentType === 'quotation' ? 'Quotation' : 'Invoice'} saved to database!`);
        }
        fetchDocumentsList();
      } catch (saveErr) {
        console.error("Save before PDF download failed:", saveErr);
        toast.error(saveErr.response?.data?.message || 'Failed to save document to database');
        setGeneratingPDF(false);
        return;
      }

      // 2. Allow DOM to flush updated state / invoiceNumber
      await new Promise((resolve) => setTimeout(resolve, 200));

      const element = templateRef.current || document.getElementById('invoice-template-render');
      if (!element) {
        throw new Error('Invoice template element not found');
      }

      // Wait for all images in template to finish loading
      const images = Array.from(element.querySelectorAll('img'));
      await Promise.all(
        images.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
            setTimeout(resolve, 600);
          });
        })
      );

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        scrollX: 0,
        scrollY: 0,
        x: 0,
        y: 0,
        width: 794,
        windowWidth: 794
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgHeightInMm = (canvas.height * pdfWidth) / canvas.width;

      const isSinglePage = (items?.length || 0) <= 6 || imgHeightInMm <= pdfHeight * 1.15;

      if (isSinglePage) {
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      } else {
        let heightLeft = imgHeightInMm;
        let position = 0;
        pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, imgHeightInMm);
        heightLeft -= pdfHeight;

        while (heightLeft > 10) {
          position -= pdfHeight;
          pdf.addPage();
          pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, imgHeightInMm);
          heightLeft -= pdfHeight;
        }
      }

      const docNum = (currentDocNum || invoiceNumber || '').trim() || (documentType === 'quotation' ? 'Quotation' : 'Invoice');
      const cleanCust = (customerName || '').replace(/[\\/:*?"<>|]/g, '').trim();
      const fileName = cleanCust ? `${docNum} - ${cleanCust}.pdf` : `${docNum}.pdf`;
      pdf.save(fileName);
      toast.success('PDF downloaded successfully!');
    } catch (err) {
      console.error("PDF generation failed:", err);
      toast.error(err.message || 'Failed to generate PDF');
    } finally {
      setGeneratingPDF(false);
    }
  };

  // ── Client PDF Generation for Any Document from Table ─────────
  const handleDownloadDocPdf = (doc) => {
    setDocForPdfDownload(doc);
    setGeneratingPDF(true);
  };

  useEffect(() => {
    if (!docForPdfDownload) return;

    const timer = setTimeout(async () => {
      const element = listPdfTemplateRef.current;
      if (!element) {
        setGeneratingPDF(false);
        setDocForPdfDownload(null);
        return;
      }

      try {
        const images = Array.from(element.querySelectorAll('img'));
        await Promise.all(
          images.map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
              setTimeout(resolve, 500);
            });
          })
        );

        const canvas = await html2canvas(element, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          x: 0,
          y: 0,
          width: 794,
          windowWidth: 794
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4',
        });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const imgHeightInMm = (canvas.height * pdfWidth) / canvas.width;

        const isSinglePage = (docForPdfDownload.items?.length || 0) <= 6 || imgHeightInMm <= pdfHeight * 1.15;

        if (isSinglePage) {
          pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
        } else {
          let heightLeft = imgHeightInMm;
          let position = 0;
          pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, imgHeightInMm);
          heightLeft -= pdfHeight;

          while (heightLeft > 10) {
            position -= pdfHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, imgHeightInMm);
            heightLeft -= pdfHeight;
          }
        }

        const docTypeLabel = docForPdfDownload.type === 'quotation' ? 'Quotation' : 'Invoice';
        const docNum = (docForPdfDownload.invoiceNumber || '').trim() || docTypeLabel;
        const cleanCust = (docForPdfDownload.customerName || '').replace(/[\\/:*?"<>|]/g, '').trim();
        const fileName = cleanCust ? `${docNum} - ${cleanCust}.pdf` : `${docNum}.pdf`;
        pdf.save(fileName);
        toast.success('PDF downloaded successfully!');
      } catch (err) {
        console.error("PDF generation failed:", err);
        toast.error('Failed to generate PDF');
      } finally {
        setGeneratingPDF(false);
        setDocForPdfDownload(null);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [docForPdfDownload]);

  // ── Export CSV for List Below ─────────────────────────────────
  const handleExportCSV = () => {
    if (filteredDocuments.length === 0) {
      toast.error(`No ${isQuotation ? 'quotations' : 'invoices'} to export`);
      return;
    }
    const headers = [
      isQuotation ? 'Quotation No' : 'Invoice No',
      'Customer Name',
      'Customer Phone',
      'Date',
      'Time',
      'Total Amount',
      'Status',
      'Created By',
      'Products'
    ];
    const csvRows = [headers.join(',')];

    filteredDocuments.forEach(doc => {
      const date = new Date(doc.createdAt).toLocaleDateString('en-IN');
      const time = new Date(doc.createdAt).toLocaleTimeString('en-IN');
      const products = doc.items?.map(i => `${i.name || i.productName} (Qty: ${i.qty})`).join(' | ') || '';

      const row = [
        doc.invoiceNumber || '',
        `"${(doc.customerName || '').replace(/"/g, '""')}"`,
        doc.customerPhone || '',
        date,
        time,
        doc.grandTotal || 0,
        doc.paymentStatus || '',
        `"${(doc.createdBy?.name || 'System').replace(/"/g, '""')}"`,
        `"${products.replace(/"/g, '""')}"`
      ];
      csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${isQuotation ? 'MyQuotations' : 'MyInvoices'}_Export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ── Filtered List Items (by Search & Date Filter) ─────────────
  const filteredDocuments = documentsList.filter(doc => {
    // Search match
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch = !term ||
      (doc.invoiceNumber?.toLowerCase().includes(term)) ||
      (doc.customerName?.toLowerCase().includes(term)) ||
      (doc.customerPhone?.toLowerCase().includes(term));

    // Company filter (if company selected)
    let matchesCompany = true;
    if (selectedCompany) {
      const selCompId = selectedCompany._id || selectedCompany.id;
      const docCompId = typeof doc.companyId === 'object' ? (doc.companyId?._id || doc.companyId?.id) : doc.companyId;
      const docCompName = typeof doc.companyId === 'object' ? doc.companyId?.name : '';

      matchesCompany = !docCompId || 
        docCompId === selCompId || 
        (docCompName && selectedCompany.name && docCompName.toLowerCase() === selectedCompany.name.toLowerCase()) ||
        (typeof doc.companyId === 'string' && selectedCompany.name && doc.companyId.toLowerCase() === selectedCompany.name.toLowerCase());
    }

    // Date filter
    let matchesDate = true;
    if (dateFilter !== 'all') {
      const rawDate = doc.createdAt || doc.invoiceDate;
      if (!rawDate) return false;
      const docDate = new Date(rawDate);
      if (isNaN(docDate.getTime())) return false;

      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const docDateStr = `${docDate.getFullYear()}-${pad(docDate.getMonth()+1)}-${pad(docDate.getDate())}`;
      const todayStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;

      if (dateFilter === 'today') {
        matchesDate = docDateStr === todayStr;
      } else if (dateFilter === 'yesterday') {
        const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        const yestStr = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;
        matchesDate = docDateStr === yestStr;
      } else if (dateFilter === 'this_week') {
        const dayOfWeek = (now.getDay() + 6) % 7;
        const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek, 0, 0, 0, 0);
        const endOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek + 6, 23, 59, 59, 999);
        matchesDate = docDate >= startOfWeek && docDate <= endOfWeek;
      } else if (dateFilter === 'this_month') {
        matchesDate = docDate.getFullYear() === now.getFullYear() && docDate.getMonth() === now.getMonth();
      } else if (dateFilter === 'previous_month') {
        const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        matchesDate = docDate.getFullYear() === prevMonthDate.getFullYear() && docDate.getMonth() === prevMonthDate.getMonth();
      } else if (dateFilter === 'custom_date') {
        if (!customDate) return true;
        matchesDate = docDateStr === customDate;
      } else if (dateFilter === 'custom_range') {
        if (customStartDate) {
          const [sy, sm, sd] = customStartDate.split('-').map(Number);
          const start = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
          if (docDate < start) return false;
        }
        if (customEndDate) {
          const [ey, em, ed] = customEndDate.split('-').map(Number);
          const end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
          if (docDate > end) return false;
        }
        return true;
      }
    }

    return matchesSearch && matchesCompany && matchesDate;
  });

  // Modal scale observer
  useEffect(() => {
    if (!showPreviewModal || !modalPreviewWrapperRef.current) return;
    const updateModalScale = () => {
      const wrapperWidth = modalPreviewWrapperRef.current.getBoundingClientRect().width;
      const targetWidth = 794;
      if (wrapperWidth < targetWidth) {
        setModalScale((wrapperWidth - 16) / targetWidth);
      } else {
        setModalScale(1);
      }
    };

    updateModalScale();
    const timer = setTimeout(updateModalScale, 50);
    window.addEventListener('resize', updateModalScale);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateModalScale);
    };
  }, [showPreviewModal]);

  // On-page Live Preview scale observer
  useEffect(() => {
    const el = onPagePreviewWrapperRef.current;
    if (!el) return;

    const updateOnPageScale = () => {
      if (customZoom !== null) {
        setOnPageScale(customZoom);
        return;
      }
      const width = el.clientWidth;
      if (width > 0) {
        const computed = Math.min(1.0, Math.max(0.35, (width - 36) / 794));
        setOnPageScale(Number(computed.toFixed(2)));
      }
    };

    updateOnPageScale();
    const timer = setTimeout(updateOnPageScale, 50);

    const ro = new ResizeObserver(updateOnPageScale);
    ro.observe(el);

    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, [viewMode, customZoom]);

  return (
    <div ref={topRef} className="space-y-8 pb-12">
      {/* PDF Generating Overlay */}
      {generatingPDF && (
        <div className="pdf-loading-overlay">
          <div className="spinner" />
          <p>Generating PDF...</p>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* TOP SECTION: CREATE / EDIT INVOICE / QUOTATION FORM          */}
      {/* ═════════════════════════════════════════════════════════════ */}
      <div>
        {/* Page Header */}
        <div className="editor-page-header">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 text-primary rounded-xl">
              <FileText size={24} />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-black text-slate-800 tracking-tight">
                {isEditMode ? 'Edit' : 'Create'} {documentType === 'quotation' ? 'Quotation' : 'Invoice'}
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                {isEditMode 
                  ? `Updating record for ${invoiceNumber || 'Document'}`
                  : `Fill the details below to generate a new ${documentType === 'quotation' ? 'quotation' : 'invoice'}`}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {isEditMode && (
              <button
                type="button"
                onClick={handleResetForm}
                className="bg-amber-500 hover:bg-amber-600 text-white flex items-center text-xs md:text-sm font-bold px-3 py-2 rounded-xl transition-all shadow-sm"
              >
                <X size={16} className="mr-1" /> Cancel Edit / New
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="text-slate-600 hover:text-slate-800 flex items-center text-xs md:text-sm font-semibold border border-slate-200 bg-white px-3 py-2 rounded-xl hover:bg-slate-50 transition-colors shadow-sm"
            >
              <ArrowLeft size={16} className="mr-1.5" /> Back
            </button>
          </div>
        </div>

        {/* Editing Banner */}
        {isEditMode && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-2">
              <Edit2 size={18} className="text-amber-600" />
              <p className="text-sm font-bold text-amber-800">
                You are currently editing {documentType === 'quotation' ? 'Quotation' : 'Invoice'} <span className="underline font-black">{invoiceNumber}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetForm}
              className="text-xs font-bold text-amber-700 hover:text-amber-900 underline"
            >
              Reset to Create Mode
            </button>
          </div>
        )}

        {/* View Mode & Quick Actions Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm mb-6">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'split' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutDashboard size={14} /> Split View (Editor & Live Preview)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('form')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'form' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Edit2 size={14} /> Edit Form Only
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'preview' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Eye size={14} /> Live Preview Only
            </button>
          </div>


        </div>

        <div className={`invoice-editor-split-container ${viewMode === 'split' ? 'mode-split' : ''}`}>
          {/* ═══════════ FORM COLUMN ═══════════ */}
          {(viewMode === 'split' || viewMode === 'form') && (
            <div className={`invoice-form-column ${viewMode === 'form' ? 'max-w-3xl mx-auto w-full' : 'w-full'}`}>
              <div className="invoice-form-panel w-full">
            
            {/* Company Selection */}
            <div className="form-section">
              <div className="form-section-title">Select Company</div>
              <CompanyDropdown 
                companies={companiesList} 
                selectedCompanyId={selectedCompanyId}
                onChange={setSelectedCompanyId}
              />
            </div>

            {/* Header Fields (Collapsible - Hidden by default) */}
            <div className="form-section">
              <div
                className="form-section-title flex items-center justify-between cursor-pointer select-none"
                onClick={() => setShowInvoiceDetails(prev => !prev)}
                style={{ cursor: 'pointer' }}
              >
                <span>{documentType === 'quotation' ? 'Quotation' : 'Invoice'} Details</span>
                <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                  {showInvoiceDetails ? 'Hide ▲' : 'Show ▼'}
                </span>
              </div>
              {showInvoiceDetails && (
              <>
              <div className="form-row">
                <div className="form-field">
                  <label>{documentType === 'quotation' ? 'Quotation' : 'Invoice'} Number</label>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={e => setInvoiceNumber(e.target.value)}
                    placeholder="Auto-generated"
                  />
                </div>
                <div className="form-field">
                  <label>{documentType === 'quotation' ? 'Quotation' : 'Invoice'} Date</label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={e => setInvoiceDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-field">
                  <label>Challan Number</label>
                  <input
                    type="text"
                    value={challanNumber}
                    onChange={e => setChallanNumber(e.target.value)}
                    placeholder="CH-001"
                  />
                </div>
                <div className="form-field">
                  <label>Challan Date</label>
                  <input
                    type="date"
                    value={challanDate}
                    onChange={e => setChallanDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-field">
                  <label>Quantity Column Label (Custom)</label>
                  <input
                    type="text"
                    value={qtyLabel}
                    onChange={e => setQtyLabel(e.target.value)}
                    placeholder="Qty"
                  />
                </div>
                <div className="form-field">
                  <label>Company Contact Number</label>
                  <input
                    type="text"
                    value={companyPhone}
                    onChange={e => setCompanyPhone(e.target.value)}
                    placeholder="e.g. 9488316728"
                  />
                </div>
              </div>
              </>
              )}
            </div>

            {/* Customer Section */}
            <div className="form-section">
              <div className="form-section-title">Customer Details (Bill To)</div>
              <div className="form-row full">
                <div className="form-field">
                  <label>Customer Name <span style={{ color: '#dc2626' }}>*</span></label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    placeholder="Customer Name"
                    required
                  />
                </div>
              </div>
              <div className="form-row full">
                <div className="form-field">
                  <label>Address <span style={{ color: '#dc2626' }}>*</span></label>
                  <textarea
                    value={customerAddress}
                    onChange={e => setCustomerAddress(e.target.value)}
                    placeholder="Full Address"
                    rows={2}
                    required
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-field">
                  <label>Phone Number <span style={{ color: '#dc2626' }}>*</span></label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={e => setCustomerPhone(e.target.value)}
                    placeholder="+91..."
                    required
                  />
                </div>
                <div className="form-field">
                  <label>Place Of Supply <span style={{ color: '#dc2626' }}>*</span></label>
                  <select
                    value={placeOfSupply}
                    onChange={e => setPlaceOfSupply(e.target.value)}
                    required
                  >
                    <option value="">-- Select State --</option>
                    {INDIAN_STATES.map(state => (
                      <option key={state} value={state}>{state}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-row full">
                <div className="form-field">
                  <label>Customer GSTIN (Optional)</label>
                  <input
                    type="text"
                    value={customerIdNumber}
                    onChange={e => setCustomerIdNumber(e.target.value)}
                    placeholder="e.g. 33CGAPR5799F1Z1 (or Aadhar / PAN)"
                  />
                </div>
              </div>
              <div className="form-row full">
                <div className="form-field">
                  <label>Approval / Proof Photo (Optional)</label>
                  {approvalPhoto ? (
                    <div 
                      onDragOver={(e) => handlePhotoDrag(e, true)}
                      onDragLeave={(e) => handlePhotoDrag(e, false)}
                      onDrop={handlePhotoDrop}
                      className={`border-2 rounded-xl p-3 flex items-center justify-between transition-all ${
                        photoDragActive ? 'border-primary bg-primary/10 border-dashed scale-[1.01]' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center space-x-3 overflow-hidden">
                        <img 
                          src={`${import.meta.env.VITE_API_URL?.replace('/api', '') || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5006' : 'https://api.thesmgroups.com')}${approvalPhoto}`} 
                          alt="Proof" 
                          className="w-12 h-12 object-cover rounded-lg border border-slate-200 bg-white shrink-0" 
                        />
                        <div className="truncate">
                          <p className="text-xs font-bold text-slate-800">{photoDragActive ? 'Drop new photo to replace' : 'Proof Photo Attached'}</p>
                          <p className="text-[11px] text-slate-500">{photoDragActive ? 'Release to upload' : 'Click change or drag new photo here'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="cursor-pointer px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold shadow-2xs transition">
                          Change
                          <input 
                            type="file" 
                            accept="image/*" 
                            onChange={handlePhotoUpload} 
                            disabled={uploadingPhoto} 
                            className="hidden" 
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setApprovalPhoto('')}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition text-xs font-bold"
                          title="Remove proof photo"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label 
                      onDragOver={(e) => handlePhotoDrag(e, true)}
                      onDragLeave={(e) => handlePhotoDrag(e, false)}
                      onDrop={handlePhotoDrop}
                      className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition ${
                        photoDragActive 
                          ? 'border-primary bg-primary/10 scale-[1.01] shadow-inner text-primary' 
                          : 'border-slate-200 hover:border-primary/50 hover:bg-slate-50/70 bg-white text-slate-600'
                      }`}
                    >
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handlePhotoUpload} 
                        disabled={uploadingPhoto} 
                        className="hidden" 
                      />
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center mb-1.5 transition ${
                        photoDragActive ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {uploadingPhoto ? <Loader2 size={16} className="animate-spin text-primary" /> : <UploadCloud size={16} />}
                      </div>
                      <span className="text-xs font-bold text-slate-700">
                        {uploadingPhoto ? 'Uploading Proof Photo...' : photoDragActive ? 'Drop Proof Photo Here' : 'Upload Approval / Proof Photo'}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">Drag & drop or click to browse (PNG, JPG up to 5MB)</span>
                    </label>
                  )}
                </div>
              </div>
            </div>

            {/* Product Items */}
            <div className="form-section">
              <div className="form-section-title">Products ({items.length}/10)</div>
              {items.map((item, index) => (
                <div key={index} className="product-item-row">
                  <div className="product-item-header">
                    <span className="product-item-number">#{index + 1}</span>
                    <button
                      type="button"
                      className="btn-remove-item"
                      onClick={() => handleRemoveItem(index)}
                      disabled={items.length === 1}
                      aria-label={`Remove product #${index + 1}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <label>Product Name</label>
                      <input
                        type="text"
                        list="inventory-products-list"
                        value={item.productName}
                        onChange={e => {
                          const val = e.target.value;
                          const matched = availableProducts.find(p => p.name.toLowerCase() === val.trim().toLowerCase());
                          setItems(prev => {
                            const updated = [...prev];
                            const current = { ...updated[index], productName: val };
                            if (matched) {
                              if (matched.price !== undefined) current.rate = matched.price;
                              if (matched.barcode) current.barcode = matched.barcode;
                              if (matched._id) current.productId = matched._id;
                            }
                            updated[index] = current;
                            return updated;
                          });
                        }}
                        placeholder="Select inventory product or type custom..."
                      />
                      <datalist id="inventory-products-list">
                        {(Array.isArray(availableProducts) ? availableProducts : []).map(p => (
                          <option key={p._id} value={p.name}>
                            ₹{p.price} | Stock: {p.stock} units {p.barcode ? `(${p.barcode})` : ''}
                          </option>
                        ))}
                      </datalist>
                    </div>
                    <div className="form-field">
                      <label>HSN/SAC</label>
                      <input
                        type="text"
                        value={item.hsnCode}
                        onChange={e => handleItemChange(index, 'hsnCode', e.target.value)}
                        placeholder="7321"
                      />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <label>{qtyLabel}</label>
                      <input
                        type="number"
                        min="1"
                        value={item.qty}
                        onChange={e => handleItemChange(index, 'qty', e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label>Rate (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={item.rate}
                        onChange={e => handleItemChange(index, 'rate', e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <label>GST %</label>
                      <input
                        type="number"
                        min="0"
                        max="28"
                        step="0.5"
                        value={item.gstPercent}
                        onChange={e => handleItemChange(index, 'gstPercent', e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label>Total</label>
                      <input
                        type="text"
                        value={`₹${calculateItemTotal(item).toFixed(2)}`}
                        readOnly
                        style={{ background: '#f1f5f9', fontWeight: 700 }}
                      />
                    </div>
                  </div>
                </div>
              ))}
              <button type="button" className="btn-add-item" onClick={handleAddItem}>
                <Plus size={16} /> Add Product
              </button>
            </div>

            {/* Bank Details (Collapsible - Hidden by default) */}
            <div className="form-section">
              <div
                className="form-section-title flex items-center justify-between cursor-pointer select-none"
                onClick={() => setShowBankDetails(prev => !prev)}
                style={{ cursor: 'pointer' }}
              >
                <span>Bank Details (Auto-filled from Company Master)</span>
                <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                  {showBankDetails ? 'Hide ▲' : 'Show ▼'}
                </span>
              </div>
              {showBankDetails && (
              <>
              <div className="form-row full">
                <div className="form-field">
                  <label>Account Name</label>
                  <input
                    type="text"
                    value={bankDetails.accountName}
                    onChange={(e) => setBankDetails({...bankDetails, accountName: e.target.value})}
                  />
                </div>
              </div>
              <div className="form-row full">
                <div className="form-field">
                  <label>Bank Name</label>
                  <input
                    type="text"
                    value={bankDetails.bankName}
                    onChange={(e) => setBankDetails({...bankDetails, bankName: e.target.value})}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-field">
                  <label>Account Number</label>
                  <input
                    type="text"
                    value={bankDetails.accountNumber}
                    onChange={(e) => setBankDetails({...bankDetails, accountNumber: e.target.value})}
                  />
                </div>
                <div className="form-field">
                  <label>IFSC Code</label>
                  <input
                    type="text"
                    value={bankDetails.ifscCode}
                    onChange={(e) => setBankDetails({...bankDetails, ifscCode: e.target.value})}
                  />
                </div>
              </div>
              <div className="form-row full">
                <div className="form-field">
                  <label>Branch Name</label>
                  <input
                    type="text"
                    value={bankDetails.branchName || ''}
                    onChange={(e) => setBankDetails({...bankDetails, branchName: e.target.value})}
                  />
                </div>
              </div>
              </>
              )}
            </div>

            {/* Discount Section */}
            <div className="form-section">
              <div className="form-section-title">Discount (Optional)</div>
              <div className="form-row">
                <div className="form-field" style={{ flex: '2' }}>
                  <label>Discount Value</label>
                  <input
                    type="text"
                    value={discountInput}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '' || /^\d*\.?\d*$/.test(val)) {
                        setDiscountInput(val);
                      }
                    }}
                    placeholder="e.g. 10 or 500"
                  />
                </div>
                <div className="form-field" style={{ flex: '1' }}>
                  <label>Discount Type</label>
                  <select
                    value={discountType}
                    onChange={e => setDiscountType(e.target.value)}
                    className="p-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-slate-700 font-semibold"
                    style={{ height: '42px', marginTop: '4px' }}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="amount">Flat Amount (₹)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Amount In Words Section */}
            <div className="form-section">
              <div className="flex justify-between items-center mb-2">
                <div className="form-section-title mb-0">Amount In Words</div>
                {isCustomWords && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomWords(false);
                      setCustomAmountInWords('');
                    }}
                    className="text-xs text-blue-600 hover:text-blue-800 font-medium underline"
                  >
                    Reset to Auto
                  </button>
                )}
              </div>
              <div className="form-row full">
                <div className="form-field">
                  <input
                    type="text"
                    value={isCustomWords ? customAmountInWords : displayAmountInWords}
                    onChange={(e) => {
                      setIsCustomWords(true);
                      setCustomAmountInWords(e.target.value);
                    }}
                    placeholder="Auto-generated from Grand Total..."
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    {isCustomWords ? 'Custom words entered. Click "Reset to Auto" to restore automatic words conversion.' : 'Automatically generated from Grand Total. You can edit this field to customize the words.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Advance Paid & Remaining Amount Section */}
            <div className="form-section">
              <div className="form-section-title">Advance &amp; Remaining Payment (Optional)</div>
              <div className="form-row">
                <div className="form-field">
                  <label>Advance Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    max={grandTotal}
                    value={advanceInput}
                    onChange={(e) => setAdvanceInput(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="form-field">
                  <label>Remaining Type</label>
                  <select
                    value={remainingLabel}
                    onChange={(e) => setRemainingLabel(e.target.value)}
                  >
                    <option value="Remaining Unpaid">Remaining Unpaid</option>
                    <option value="Remaining Amount">Remaining Amount</option>
                    <option value="Remaining COD">Remaining COD</option>
                  </select>
                </div>
              </div>
              <div className="form-row full">
                <div className="form-field">
                  <label>{remainingLabel} (₹)</label>
                  <input
                    type="text"
                    value={`₹${codAmount.toFixed(2)}`}
                    readOnly
                    style={{ background: '#fffbeb', color: '#92400e', fontWeight: 700 }}
                  />
                </div>
              </div>
            </div>

            {/* Courier & Tracking Details (Optional) */}
            <div className="form-section">
              <div className="form-section-title">Courier &amp; Tracking Details (Optional)</div>
              <div className="form-row">
                <div className="form-field">
                  <label>Courier Name</label>
                  <input
                    type="text"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    placeholder="e.g. DTDC, Delhivery, ST Courier"
                  />
                </div>
                <div className="form-field">
                  <label>Tracking ID</label>
                  <input
                    type="text"
                    value={trackingId}
                    onChange={(e) => setTrackingId(e.target.value)}
                    placeholder="e.g. D12345678"
                  />
                </div>
              </div>
            </div>

            {/* Summary */}
            <div className="form-section">
              <div className="form-section-title">Summary</div>
              <div style={{ fontSize: '13px', color: '#475569', lineHeight: 1.8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Taxable Amount:</span>
                  <strong>₹{totalTaxableAmount.toFixed(2)}</strong>
                </div>
                {isInterState ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>IGST ({placeOfSupply}):</span>
                    <span>₹{totalGSTAmount.toFixed(2)}</span>
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>CGST:</span>
                      <span>₹{halfGST.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>SGST:</span>
                      <span>₹{halfGST.toFixed(2)}</span>
                    </div>
                  </>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total Tax:</span>
                  <span>₹{totalGSTAmount.toFixed(2)}</span>
                </div>
                {discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a', fontWeight: 'bold' }}>
                    <span>Discount ({discountType === 'percentage' ? `${discountInput || 0}%` : '₹'}):</span>
                    <span>-₹{discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid #e2e8f0', paddingTop: '6px', marginTop: '6px' }}>
                  <strong style={{ color: '#1e293b' }}>Grand Total:</strong>
                  <strong style={{ color: '#b91c1c', fontSize: '18px' }}>₹{grandTotal.toFixed(2)}</strong>
                </div>
                {advanceAmount > 0 && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669', fontWeight: 'bold', marginTop: '4px' }}>
                      <span>Advance Paid:</span>
                      <span>-₹{advanceAmount.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#92400e', fontWeight: 'bold' }}>
                      <span>{remainingLabel}:</span>
                      <span>₹{codAmount.toFixed(2)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="form-actions">
              <button
                type="button"
                className="btn-save"
                onClick={handleSave}
                disabled={submitting || loading}
              >
                {submitting || loading ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                {submitting ? 'Saving...' : loading ? 'Loading...' : (isEditMode ? `Update ${documentType === 'quotation' ? 'Quotation' : 'Invoice'}` : `Save & Create ${documentType === 'quotation' ? 'Quotation' : 'Invoice'}`)}
              </button>
            </div>
            </div>
          </div>
        )}

        {/* ═══════════ LIVE PREVIEW COLUMN ═══════════ */}
        {(viewMode === 'split' || viewMode === 'preview') && (
          <div className={`invoice-preview-column ${viewMode === 'preview' ? 'max-w-4xl mx-auto w-full' : 'w-full'}`}>
            <div className="invoice-preview-card">
              {/* Preview Toolbar */}
              <div className="invoice-preview-header-bar">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  <span className="text-xs font-black tracking-wide text-slate-700 uppercase">
                    Live {documentType === 'quotation' ? 'Quotation' : 'Invoice'} Preview
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400 hidden sm:inline">
                    ({selectedCompany?.name || 'SM Groups'})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGeneratePDF}
                    disabled={generatingPDF}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
                    title="Download Exact Live Preview as PDF"
                  >
                    {generatingPDF ? (
                      <>
                        <Loader2 size={13} className="animate-spin text-emerald-400" />
                        <span>Generating...</span>
                      </>
                    ) : (
                      <>
                        <Download size={13} className="text-emerald-400" />
                        <span>Download PDF</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-xs font-bold text-slate-600">
                    <button
                      type="button"
                      onClick={() => setCustomZoom(Math.max(0.35, Number((onPageScale - 0.08).toFixed(2))))}
                      className="px-2 py-1 hover:bg-white rounded transition-colors cursor-pointer"
                      title="Zoom Out"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomZoom(null)}
                      className="px-2 py-1 hover:bg-white rounded transition-colors cursor-pointer"
                      title="Reset to Fit Width"
                    >
                      {Math.round(onPageScale * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomZoom(Math.min(1.2, Number((onPageScale + 0.08).toFixed(2))))}
                      className="px-2 py-1 hover:bg-white rounded transition-colors cursor-pointer"
                      title="Zoom In"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setPreviewDocData(null);
                      setShowPreviewModal(true);
                    }}
                    className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    title="Open Fullscreen Modal"
                  >
                    <Eye size={16} />
                  </button>

                  {/* Close X Button - Switches back to Form Only Mode */}
                  <button
                    type="button"
                    onClick={() => setViewMode('form')}
                    className="p-1.5 text-slate-400 hover:text-red-600 bg-slate-100 hover:bg-red-50 rounded-lg transition-colors cursor-pointer ml-1"
                    title="Close Preview (Edit Form Only)"
                    aria-label="Close Preview"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Viewport with scaled invoice */}
              <div 
                ref={onPagePreviewWrapperRef}
                className="invoice-preview-viewport"
              >
                <InvoiceA4Template
                  company={selectedCompany}
                  companyPhone={companyPhone}
                  documentType={documentType}
                  invoiceNumber={invoiceNumber}
                  invoiceDate={invoiceDate}
                  createdAtTime={createdAtTime}
                  challanNumber={challanNumber}
                  challanDate={challanDate}
                  qtyLabel={qtyLabel}
                  customerName={customerName}
                  customerAddress={customerAddress}
                  customerPhone={customerPhone}
                  placeOfSupply={placeOfSupply}
                  customerIdNumber={customerIdNumber}
                  items={items}
                  totalTaxableAmount={totalTaxableAmount}
                  totalGSTAmount={totalGSTAmount}
                  halfGST={halfGST}
                  discountAmount={discountAmount}
                  grandTotal={grandTotal}
                  advanceAmount={advanceAmount}
                  codAmount={codAmount}
                  remainingLabel={remainingLabel}
                  courierName={courierName}
                  trackingId={trackingId}
                  displayAmountInWords={displayAmountInWords}
                  bankDetails={bankDetails}
                  scale={onPageScale}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* BOTTOM SECTION: MY INVOICES / MY QUOTATIONS TABLE LIST        */}
      {/* ═════════════════════════════════════════════════════════════ */}
      <div className="pt-8 border-t border-slate-200">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl md:text-2xl font-black text-slate-800 tracking-tight">
                {isQuotation ? 'My Quotations' : 'My Invoices'}
              </h2>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">
                {filteredDocuments.length} {filteredDocuments.length === 1 ? (isQuotation ? 'Quotation' : 'Invoice') : (isQuotation ? 'Quotations' : 'Invoices')}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              History of all generated {isQuotation ? 'quotations' : 'invoices'} for {selectedCompany?.name || 'SM Groups'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                placeholder={`Search ${isQuotation ? 'quotations' : 'invoices'}...`}
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-white shadow-sm"
              />
            </div>

            {/* Date Filter Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setDateFilter('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${dateFilter === 'all' ? 'bg-white text-slate-800 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setDateFilter('today')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${dateFilter === 'today' ? 'bg-white text-slate-800 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDateFilter('this_week')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${dateFilter === 'this_week' ? 'bg-white text-slate-800 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  This Week
                </button>
                <button
                  type="button"
                  onClick={() => setDateFilter('this_month')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${dateFilter === 'this_month' ? 'bg-white text-slate-800 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => setDateFilter(dateFilter === 'custom_range' ? 'all' : 'custom_range')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${dateFilter === 'custom_range' || dateFilter === 'custom_date' ? 'bg-primary text-white shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <Calendar size={13} />
                  Date Range
                </button>
              </div>

              {/* Extra Filter Options Dropdown */}
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl px-2.5 py-2 outline-none focus:ring-2 focus:ring-primary/20 shadow-sm"
              >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="previous_month">Previous Month</option>
                <option value="custom_date">Specific Single Date</option>
                <option value="custom_range">Custom Date Range (From - To)</option>
              </select>
            </div>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors"
            >
              <Download size={16} /> Export CSV
            </button>
          </div>
        </div>

        {/* Selected Date Range / Single Date Inputs Bar */}
        {(dateFilter === 'custom_range' || dateFilter === 'custom_date') && (
          <div className="mb-4 p-3 bg-blue-50/70 border border-blue-100 rounded-2xl flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
              <Calendar size={15} className="text-primary" />
              <span>{dateFilter === 'custom_range' ? 'Select Date Range:' : 'Select Specific Date:'}</span>
            </div>

            {dateFilter === 'custom_range' ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-slate-200 shadow-sm">
                  <span className="text-[11px] font-bold text-slate-500">From:</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="text-xs font-medium text-slate-800 outline-none bg-transparent"
                  />
                </div>
                <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-slate-200 shadow-sm">
                  <span className="text-[11px] font-bold text-slate-500">To:</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="text-xs font-medium text-slate-800 outline-none bg-transparent"
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold text-slate-500">Date:</span>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="text-xs font-medium text-slate-800 outline-none bg-transparent"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setCustomDate('');
                setCustomStartDate('');
                setCustomEndDate('');
                setDateFilter('all');
              }}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 px-2.5 py-1 rounded-lg hover:bg-blue-100/50 transition-colors"
            >
              Reset Filter
            </button>
          </div>
        )}

        {/* Invoices / Quotations Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200 text-xs font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-4">{isQuotation ? 'Quotation No' : 'Invoice No'}</th>
                  <th className="p-4">Customer Details</th>
                  <th className="p-4">Grand Total</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {listLoading ? (
                  <tr>
                    <td colSpan="5" className="p-12 text-center">
                      <Loader2 size={32} className="animate-spin text-primary inline mb-2" />
                      <p className="text-slate-500 text-xs font-medium">Loading {isQuotation ? 'quotations' : 'invoices'}...</p>
                    </td>
                  </tr>
                ) : filteredDocuments.map((doc) => (
                  <tr key={doc._id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-4">
                      <p className="font-bold text-slate-800">{doc.invoiceNumber}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {new Date(doc.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true
                        })}
                      </p>
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-slate-800">{doc.customerName || '—'}</p>
                      <p className="text-xs text-slate-500">{doc.customerPhone || '—'}</p>
                    </td>
                    <td className="p-4 font-black text-slate-800">
                      ₹{Number(doc.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 text-xs font-bold rounded-full inline-flex items-center capitalize ${
                        doc.paymentStatus === 'paid' || doc.paymentStatus === 'approved'
                          ? 'bg-green-100 text-green-700' 
                          : doc.paymentStatus === 'pending'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-red-100 text-red-700'
                      }`}>
                        {doc.paymentStatus === 'paid' || doc.paymentStatus === 'approved' ? (
                          <CheckCircle size={12} className="mr-1.5" />
                        ) : doc.paymentStatus === 'pending' ? (
                          <Clock size={12} className="mr-1.5" />
                        ) : (
                          <XCircle size={12} className="mr-1.5" />
                        )}
                        {doc.paymentStatus || 'Pending'}
                      </span>
                    </td>
                    <td className="p-4 text-right space-x-1">
                      {isAdmin && (
                        <button 
                          type="button"
                          onClick={() => loadDocumentForEdit(doc._id)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
                          title={`Edit ${isQuotation ? 'Quotation' : 'Invoice'}`}
                        >
                          <Edit2 size={16} />
                        </button>
                      )}
                      <button 
                        type="button"
                        onClick={() => handleDownloadDocPdf(doc)}
                        className="p-2 text-primary hover:bg-blue-50 rounded-xl transition-colors"
                        title="Download PDF"
                      >
                        <Download size={16} />
                      </button>
                      <button 
                        type="button"
                        onClick={() => {
                          setPreviewDocData(doc);
                          setShowPreviewModal(true);
                        }}
                        className="p-2 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors"
                        title="View Preview Details"
                      >
                        <Eye size={16} />
                      </button>
                      {isAdmin && (
                        <button 
                          type="button"
                          onClick={() => handleDeleteDoc(doc._id)}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                          title="Delete Permanently"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!listLoading && filteredDocuments.length === 0 && (
                  <tr>
                    <td colSpan="5" className="p-12 text-center text-slate-500 font-medium">
                      No {isQuotation ? 'quotations' : 'invoices'} found for this company.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── PREVIEW POP-UP MODAL ────────────────────────────────────── */}
      {showPreviewModal && (() => {
        const previewComp = previewDocData 
          ? getCompanyConfigForDoc(previewDocData.companyId)
          : selectedCompany;
        
        const isListPreview = !!previewDocData;
        const pDocType = isListPreview ? (previewDocData.type || (isQuotation ? 'quotation' : 'invoice')) : documentType;
        const fallbackBank = (previewComp?.bankDetails && previewComp.bankDetails.accountNumber)
          ? previewComp.bankDetails
          : ((selectedCompany?.bankDetails && selectedCompany.bankDetails.accountNumber)
              ? selectedCompany.bankDetails
              : defaultBankDetails);
        const modalTemplateProps = isListPreview
          ? {
              ...buildInvoiceTemplateProps(previewDocData, previewComp),
              documentType: pDocType
            }
          : {
              company: previewComp,
              companyPhone: companyPhone || previewComp?.phone || selectedCompany?.phone || '',
              documentType: pDocType,
              invoiceNumber,
              invoiceDate,
              createdAtTime,
              challanNumber,
              challanDate,
              courierName,
              trackingId,
              qtyLabel,
              customerName,
              customerAddress,
              customerPhone,
              placeOfSupply,
              customerIdNumber,
              items,
              totalTaxableAmount,
              totalGSTAmount,
              halfGST,
              discountAmount,
              grandTotal,
              advanceAmount,
              codAmount,
              remainingLabel,
              displayAmountInWords,
              bankDetails: (bankDetails && bankDetails.accountNumber) ? bankDetails : fallbackBank
            };

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-slate-100 flex flex-col max-h-[95vh]">
              
              {/* Modal Header */}
              <div className="bg-slate-50 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">
                    {pDocType === 'quotation' ? 'Quotation' : 'Invoice'} Preview
                  </h3>
                  <p className="text-xs text-slate-500">Previewing layout for {previewComp?.name || 'SM Groups'}</p>
                </div>
                <button
                  onClick={() => {
                    setShowPreviewModal(false);
                    setPreviewDocData(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition-colors text-xl font-bold"
                >
                  &times;
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-3 sm:p-4 overflow-y-auto flex-1 flex justify-center items-start bg-slate-100" ref={modalPreviewWrapperRef}>
                <InvoiceA4Template
                  {...modalTemplateProps}
                  scale={modalScale}
                />
              </div>

              {/* Modal Footer */}
              <div className="bg-slate-50 px-6 py-4 border-t border-slate-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPreviewModal(false);
                    setPreviewDocData(null);
                  }}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-100 transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── OFF-SCREEN TEMPLATE FOR PDF GENERATION (Editor Draft) ───── */}
      {selectedCompany && (
        <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: '794px', zIndex: -9999, pointerEvents: 'none', opacity: 1, visibility: 'visible', overflow: 'visible' }}>
          <InvoiceA4Template
            id="invoice-template-render"
            ref={templateRef}
            company={selectedCompany}
            companyPhone={companyPhone || selectedCompany?.phone || '+91 9488316728'}
            documentType={documentType}
            invoiceNumber={invoiceNumber}
            invoiceDate={invoiceDate}
            createdAtTime={createdAtTime}
            challanNumber={challanNumber}
            challanDate={challanDate}
            qtyLabel={qtyLabel}
            customerName={customerName}
            customerAddress={customerAddress}
            customerPhone={customerPhone}
            placeOfSupply={placeOfSupply}
            customerIdNumber={customerIdNumber}
            items={items}
            totalTaxableAmount={totalTaxableAmount}
            totalGSTAmount={totalGSTAmount}
            halfGST={halfGST}
            discountAmount={discountAmount}
            grandTotal={grandTotal}
            advanceAmount={advanceAmount}
            codAmount={codAmount}
            remainingLabel={remainingLabel}
            courierName={courierName}
            trackingId={trackingId}
            displayAmountInWords={displayAmountInWords}
            bankDetails={bankDetails}
            scale={1}
          />
        </div>
      )}

      {/* ── OFF-SCREEN TEMPLATE FOR LIST ITEM PDF GENERATION ─────────── */}
      {docForPdfDownload && (() => {
        const comp = getCompanyConfigForDoc(docForPdfDownload.companyId);
        const templateProps = buildInvoiceTemplateProps(docForPdfDownload, comp);
        const docType = docForPdfDownload.type || (isQuotation ? 'quotation' : 'invoice');

        return (
          <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: '794px', zIndex: -9999, pointerEvents: 'none', opacity: 1, visibility: 'visible', overflow: 'visible' }}>
            <InvoiceA4Template
              id="list-pdf-template-render"
              ref={listPdfTemplateRef}
              {...templateProps}
              documentType={docType}
              scale={1}
            />
          </div>
        );
      })()}
    </div>
  );
};

export default InvoiceTemplateEditor;

