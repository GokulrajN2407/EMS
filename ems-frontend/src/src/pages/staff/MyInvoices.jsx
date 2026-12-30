import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Plus, Download, FileText, CheckCircle, Clock, XCircle, Loader2, Trash2, Edit2, ShieldAlert, RefreshCw, Search, Eye, UploadCloud, Upload, Truck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import api from '../../services/api';
import toast from 'react-hot-toast';
import InvoiceA4Template, { formatDate, buildInvoiceTemplateProps } from '../../components/InvoiceA4Template';
import { companies as staticCompanies } from '../../data/companyConfig';
import { useCompany } from '../../store/CompanyContext';
import LogoSpinner from '../../components/LogoSpinner';
import useAuthStore from '../../store/authStore';
import AdminInvoices from '../admin/AdminInvoices';

const formatTableDate = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '') || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5006' : 'https://api.thesmgroups.com');

const MyInvoices = ({ isStandalone = false }) => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const { selectedCompany, companies: contextCompanies } = useCompany();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [reqStatuses, setReqStatuses] = useState({});

  useEffect(() => {
    const onMsg = (e) => {
      if (e?.data?.type === 'REQUIREMENT_STATUS_MAP' && e.data.statuses) {
        setReqStatuses(e.data.statuses);
        setInvoices(prev => prev.map(item => {
          const remoteStage = e.data.statuses[item.invoiceNumber]?.stage || '';
          if (remoteStage !== (item.requirementStatus || '')) {
            api.patch(`/invoices/${item._id}/requirement-status`, { requirementStatus: remoteStage }).catch(() => {});
            return { ...item, requirementStatus: remoteStage };
          }
          return item;
        }));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // RBAC Permission Check: Admin OR Sales/Marketing/Account Department OR authorized staff (TSMG006, TSMG018, etc.)
  const dept = (user?.department || '').trim().toLowerCase();
  const staffId = (user?.employeeId || user?.staffId || '').trim().toUpperCase();
  const oldStaffId = (user?.oldStaffId || '').trim().toUpperCase();
  const isAdmin = user?.role === 'admin' || user?.role === 'administrator';
  const isAllowed =
    isAdmin ||
    dept.includes('sales') ||
    dept.includes('marketing') ||
    dept.includes('account') ||
    dept.includes('mechanical') ||
    staffId === 'TSMG006' ||
    staffId === 'TSMG018' ||
    oldStaffId === 'SM007' ||
    staffId === 'SM007' ||
    invoices.length > 0;

  // If Admin User accesses invoices in standalone mode, render the full Admin Invoices view
  if (isAdmin && isStandalone) {
    return (
      <div className="min-h-screen bg-slate-50/50 p-4 sm:p-8 font-ems">
        <div className="max-w-7xl mx-auto space-y-6">
          <AdminInvoices />
        </div>
      </div>
    );
  }

  // Filter invoices based on search, status, and company
  const filteredInvoices = invoices.filter(inv => {
    // 1. Search filter
    if (searchQuery) {
      const q = searchQuery.trim().toLowerCase();
      const matchNum = (inv.invoiceNumber || '').toLowerCase().includes(q);
      const matchCust = (inv.customerName || '').toLowerCase().includes(q);
      const matchPhone = (inv.customerPhone || '').toLowerCase().includes(q);
      const matchState = (inv.placeOfSupply || '').toLowerCase().includes(q);
      const matchAddr = (inv.customerAddress || '').toLowerCase().includes(q);
      const matchCourier = (inv.courierName || '').toLowerCase().includes(q) || (inv.trackingId || '').toLowerCase().includes(q);
      const matchItem = Array.isArray(inv.items) && inv.items.some(item => (item.name || '').toLowerCase().includes(q));
      if (!matchNum && !matchCust && !matchPhone && !matchState && !matchAddr && !matchCourier && !matchItem) return false;
    }

    // 2. Status / Payment Type filter
    if (statusFilter !== 'all') {
      const status = (inv.paymentStatus || 'pending').toLowerCase();
      if (statusFilter === 'prepaid') {
        if (status !== 'paid') return false;
      } else if (statusFilter === 'cod') {
        if (Number(inv.codAmount || 0) <= 0) return false;
      } else if (statusFilter === 'unpaid') {
        if (status !== 'pending') return false;
      } else if (statusFilter === 'gst') {
        if (Number(inv.tax || 0) <= 0 && Number(inv.taxRate || 0) <= 0) return false;
      } else if (statusFilter === 'non_gst') {
        if (Number(inv.tax || 0) > 0 || Number(inv.taxRate || 0) > 0) return false;
      } else if (status !== statusFilter.toLowerCase()) {
        return false;
      }
    }

    // 3. Company filter (only applied inside dashboard layout where selectedCompany exists)
    if (!isStandalone && selectedCompany) {
      const selectedCompId = selectedCompany._id || selectedCompany.id;
      const invCompId = typeof inv.companyId === 'object' ? (inv.companyId?._id || inv.companyId?.id) : inv.companyId;
      const invCompName = typeof inv.companyId === 'object' ? inv.companyId?.name : '';
      
      return !invCompId || 
             invCompId === selectedCompId || 
             (invCompName && selectedCompany.name && invCompName.toLowerCase() === selectedCompany.name.toLowerCase()) ||
             (typeof inv.companyId === 'string' && selectedCompany.name && inv.companyId.toLowerCase() === selectedCompany.name.toLowerCase());
    }

    return true;
  });

  const handleExportCSV = () => {
    if (filteredInvoices.length === 0) {
      toast.error('No invoices to export');
      return;
    }
    const headers = ['Invoice No', 'Customer Name', 'Customer Phone', 'Date', 'Time', 'Total Amount', 'Status', 'Created By', 'Products'];
    const csvRows = [headers.join(',')];

    filteredInvoices.forEach(inv => {
      const date = new Date(inv.createdAt).toLocaleDateString('en-IN');
      const time = new Date(inv.createdAt).toLocaleTimeString('en-IN');
      const products = inv.items?.map(i => `${i.name} (Qty: ${i.qty})`).join(' | ') || '';

      const row = [
        inv.invoiceNumber || '',
        `"${(inv.customerName || '').replace(/"/g, '""')}"`,
        inv.customerPhone || '',
        date,
        time,
        inv.grandTotal || 0,
        inv.paymentStatus || '',
        `"${(inv.createdBy?.name || 'System').replace(/"/g, '""')}"`,
        `"${products.replace(/"/g, '""')}"`
      ];
      csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `MyInvoices_Export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Modal Preview States
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [modalScale, setModalScale] = useState(1);
  const [modalDocHeight, setModalDocHeight] = useState(1123);
  const modalPreviewWrapperRef = useRef(null);
  const modalDocRef = useRef(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Client PDF Generation States
  const [invoiceForPdf, setInvoiceForPdf] = useState(null);
  const [generatingPDF, setGeneratingPDF] = useState(false);
  const [photoDragActive, setPhotoDragActive] = useState(false);
  const pdfTemplateRef = useRef(null);

  const processApprovalPhoto = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file (PNG, JPG, JPEG, WEBP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image exceeds 5MB size limit');
      return;
    }

    const formData = new FormData();
    formData.append('photo', file);

    setUploadingPhoto(true);
    try {
      const res = await api.post('/invoices/upload-approval-photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const photoPath = res.data.photoPath;

      await api.patch(`/invoices/${selectedInvoice._id}/approval-photo`, { approvalPhoto: photoPath });
      
      setSelectedInvoice(prev => ({ ...prev, approvalPhoto: photoPath }));
      toast.success('Approval photo proof uploaded successfully!');
      fetchMyInvoices();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to upload proof photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUploadApprovalPhoto = (e) => {
    const file = e.target.files?.[0];
    if (file) processApprovalPhoto(file);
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
    if (file) processApprovalPhoto(file);
  };

  const handleRemoveApprovalPhoto = async () => {
    if (!window.confirm('Are you sure you want to remove the approval photo proof?')) return;
    
    setUploadingPhoto(true);
    try {
      await api.patch(`/invoices/${selectedInvoice._id}/approval-photo`, { approvalPhoto: '' });
      setSelectedInvoice(prev => ({ ...prev, approvalPhoto: '' }));
      toast.success('Approval photo proof removed successfully');
      fetchMyInvoices();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to remove proof photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUploadProofAndMarkPaid = async (inv, file) => {
    if (!inv || !file) return;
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

    const toastId = toast.loading(`Uploading proof & marking ${inv.invoiceNumber} as Paid...`);
    try {
      const res = await api.post('/invoices/upload-approval-photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const photoPath = res.data.photoPath;
      await api.patch(`/invoices/${inv._id}/approval-photo`, { approvalPhoto: photoPath });
      await api.patch(`/invoices/${inv._id}/paid`);

      setInvoices(prev => prev.map(item =>
        item._id === inv._id ? { ...item, approvalPhoto: photoPath, paymentStatus: 'paid' } : item
      ));
      if (selectedInvoice && selectedInvoice._id === inv._id) {
        setSelectedInvoice(prev => ({ ...prev, approvalPhoto: photoPath, paymentStatus: 'paid' }));
      }
      toast.success(`${inv.invoiceNumber} marked as Paid with proof!`, { id: toastId });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to upload proof & mark as Paid', { id: toastId });
    }
  };

  const handleRaiseRequirement = (inv) => {
    const firstItem = inv.items?.[0] || {};
    window.parent.postMessage(
      {
        type: 'RAISE_REQUIREMENT',
        invoice: {
          invoiceNumber: inv.invoiceNumber || inv.invoiceNo || '',
          customerName: inv.customerName || inv.customer?.name || '',
          phone: inv.customerPhone || inv.phone || inv.customer?.phone || '',
          address: inv.customerAddress || inv.address || inv.customer?.address || '',
          placeOfSupply: inv.placeOfSupply || 'Tamil Nadu',
          productName: firstItem.name || firstItem.productName || '',
          sku: firstItem.sku || firstItem.barcode || '',
          qty: Number(firstItem.qty || firstItem.quantity || 1),
          unitPrice: Number(firstItem.rate || firstItem.price || firstItem.unitPrice || inv.grandTotal || 0),
        },
      },
      '*'
    );
    const invNo = inv.invoiceNumber || inv.invoiceNo || '';
    if (invNo) {
      setReqStatuses(prev => {
        const next = { ...prev, [invNo]: { stage: 'Requirement' } };
        try { localStorage.setItem('tsmg_req_statuses', JSON.stringify(next)); } catch {}
        return next;
      });
    }
    if (inv._id) {
      setInvoices(prev => prev.map(item => item._id === inv._id ? { ...item, requirementStatus: 'Requirement' } : item));
      api.patch(`/invoices/${inv._id}/requirement-status`, { requirementStatus: 'Requirement' }).catch(() => {});
    }
    toast.success(`Sent ${inv.invoiceNumber || 'invoice'} to Raise Requirement`);
  };

  const fetchMyInvoices = async () => {
    try {
      setLoading(true);
      const res = await api.get('/invoices');
      setInvoices(res.data);
    } catch {
      toast.error('Failed to load your invoices');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAllowed) {
      fetchMyInvoices();
    } else {
      setLoading(false);
    }
  }, [isAllowed]);

  const allCompaniesList = (contextCompanies && contextCompanies.length > 0) ? contextCompanies : Object.values(staticCompanies);
  const getCompanyConfig = (companyObjOrId) => {
    if (!companyObjOrId) return allCompaniesList[0] || staticCompanies.smgroups;
    
    let compName = '';
    let compId = '';
    
    if (typeof companyObjOrId === 'object') {
      compName = companyObjOrId.name || '';
      compId = companyObjOrId._id || companyObjOrId.id || '';
    } else if (typeof companyObjOrId === 'string') {
      compId = companyObjOrId;
      compName = companyObjOrId;
    }
    
    if (compName) {
      const found = allCompaniesList.find(
        c => c.name?.toLowerCase() === compName.toLowerCase()
      );
      if (found) {
        return typeof companyObjOrId === 'object' ? { ...found, ...companyObjOrId } : found;
      }
    }
    
    const foundById = allCompaniesList.find(
      c => (c._id && c._id === compId) || (c.id && c.id === compId)
    );
    if (foundById) return typeof companyObjOrId === 'object' ? { ...foundById, ...companyObjOrId } : foundById;
    
    if (typeof companyObjOrId === 'object') {
      return companyObjOrId;
    }
    return allCompaniesList[0] || staticCompanies.smgroups;
  };

  // Trigger Client-Side PDF Download
  const handleDownload = (invoice) => {
    setInvoiceForPdf(invoice);
    setGeneratingPDF(true);
  };

  useEffect(() => {
    if (!invoiceForPdf) return;

    const timer = setTimeout(async () => {
      const element = pdfTemplateRef.current;
      if (!element) {
        setGeneratingPDF(false);
        setInvoiceForPdf(null);
        return;
      }

      try {
        // Wait for all images in template to finish loading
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

        const isSinglePage = (invoiceForPdf.items?.length || 0) <= 6 || imgHeightInMm <= pdfHeight * 1.15;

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

        const docNum = (invoiceForPdf.invoiceNumber || '').trim() || 'Invoice';
        const cleanCust = (invoiceForPdf.customerName || '').replace(/[\\/:*?"<>|]/g, '').trim();
        const fileName = cleanCust ? `${docNum} - ${cleanCust}.pdf` : `${docNum}.pdf`;
        pdf.save(fileName);
        toast.success('PDF downloaded successfully!');
      } catch (err) {
        console.error("PDF generation failed:", err);
        toast.error('Failed to generate PDF');
      } finally {
        setGeneratingPDF(false);
        setInvoiceForPdf(null);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [invoiceForPdf]);

  // Handle ResizeObserver for scaling and height calculation inside modal
  useEffect(() => {
    if (!showPreviewModal) return;

    const updateScaleAndHeight = () => {
      if (modalPreviewWrapperRef.current) {
        const wrapperWidth = modalPreviewWrapperRef.current.getBoundingClientRect().width;
        const targetWidth = 794; // A4 template width
        if (wrapperWidth < targetWidth + 32) {
          setModalScale(Math.max(0.3, (wrapperWidth - 32) / targetWidth));
        } else {
          setModalScale(1);
        }
      }
      if (modalDocRef.current) {
        const h = modalDocRef.current.scrollHeight || modalDocRef.current.offsetHeight;
        if (h && Math.abs(h - modalDocHeight) > 4) {
          setModalDocHeight(h);
        }
      }
    };

    updateScaleAndHeight();
    const timer = setTimeout(updateScaleAndHeight, 60);

    let wrapperObserver = null;
    let docObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      if (modalPreviewWrapperRef.current) {
        wrapperObserver = new ResizeObserver(updateScaleAndHeight);
        wrapperObserver.observe(modalPreviewWrapperRef.current);
      }
      if (modalDocRef.current) {
        docObserver = new ResizeObserver(updateScaleAndHeight);
        docObserver.observe(modalDocRef.current);
      }
    }

    window.addEventListener('resize', updateScaleAndHeight);
    return () => {
      clearTimeout(timer);
      if (wrapperObserver) wrapperObserver.disconnect();
      if (docObserver) docObserver.disconnect();
      window.removeEventListener('resize', updateScaleAndHeight);
    };
  }, [showPreviewModal, modalDocHeight]);

  const handleDelete = async (id) => {
    if (!isAdmin) {
      toast.error('Only administrators are authorized to delete invoices.');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this invoice permanently?')) return;
    
    try {
      await api.delete(`/invoices/${id}`);
      toast.success('Invoice deleted successfully');
      fetchMyInvoices();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete invoice');
    }
  };

  const handlePreview = (invoice) => {
    setSelectedInvoice(invoice);
    setShowPreviewModal(true);
  };

  if (!isAllowed) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-sm max-w-md w-full p-8 text-center border border-slate-200">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <ShieldAlert size={32} />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">Access Restricted</h2>
          <p className="text-sm text-slate-500 mb-6">
            Only authorized personnel (Sales And Marketing Department & Administrator) have permission to manage Invoices.
          </p>
          <button
            onClick={() => navigate('/staff')}
            className="w-full bg-slate-800 text-white py-3 rounded-xl font-bold hover:bg-slate-900 transition-colors"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const pageBody = (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {/* PDF Generating Overlay */}
      {generatingPDF && (
        <div className="pdf-loading-overlay">
          <div className="spinner" />
          <p>Generating PDF...</p>
        </div>
      )}

      {/* Top Header */}
      {isStandalone ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-6 bg-red-600 rounded-full inline-block"></span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
                My Invoices
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Sales Portal — View, search, and download your billing invoices.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-xl shadow-xs text-xs font-semibold text-slate-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              {user?.name || 'Staff'} ({user?.staffId})
            </div>

            <button 
              onClick={fetchMyInvoices}
              className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-white hover:text-slate-900 transition-all shadow-xs"
              title="Refresh invoices"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>

            <button 
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs"
            >
              <Download size={16} /> Export CSV
            </button>

            <Link 
              to="/portal/create-invoice" 
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-red-600/20"
            >
              <Plus size={16} /> Create Invoice
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-800">My Invoices</h1>
          <div className="flex gap-2 items-center self-start sm:self-auto">
            <button 
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg shadow-md hover:bg-green-700 transition-colors"
            >
              <Download size={18} /> Export CSV
            </button>
            <Link to="/staff/create-invoice" className="bg-primary text-white px-4 py-2 rounded-lg flex items-center shadow-md hover:bg-blue-600 transition-all">
              <Plus size={18} className="mr-2" /> New Invoice
            </Link>
          </div>
        </div>
      )}

      {/* Filter / Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            type="text"
            placeholder="Search by Invoice #, customer, phone, state, address, stove..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs font-medium text-slate-400">Status:</span>
          <select 
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden text-slate-700"
          >
            <option value="all">All Invoices</option>
            <option value="prepaid">Prepaid (Paid)</option>
            <option value="cod">COD</option>
            <option value="unpaid">Unpaid (Pending)</option>
            <option value="gst">GST Bill</option>
            <option value="non_gst">Non-GST Bill</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden">
        {/* Card Header matching EMS Portal */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="text-red-600" size={18} />
            <h3 className="font-bold text-slate-800 text-sm sm:text-base">
              Invoice Records ({filteredInvoices.length})
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50/80 text-slate-500 text-xs uppercase tracking-wider font-semibold border-b border-slate-100">
              <tr>
                <th className="px-3 py-3">Invoice No</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3 text-right">Taxable Value</th>
                <th className="px-3 py-3 text-right">Grand Total</th>
                <th className="px-3 py-3 text-center">Status</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="7" className="p-8 text-center"><LogoSpinner label="Loading your invoices..." /></td></tr>
              ) : filteredInvoices.map((inv) => (
                <tr key={inv._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="p-4">
                    <p className="font-semibold text-slate-800 flex items-center gap-2 text-sm">
                      <FileText size={16} className="text-red-600 shrink-0" />
                      {inv.invoiceNumber}
                    </p>
                    <p className="text-[10px] text-slate-400 font-normal mt-0.5 ml-6">
                      {new Date(inv.createdAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                      })}
                    </p>
                  </td>
                  <td className="p-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                    {inv.invoiceDate ? formatTableDate(inv.invoiceDate) : (inv.createdAt ? formatTableDate(inv.createdAt) : '-')}
                  </td>
                  <td className="p-4 text-sm">
                    <p className="font-semibold text-slate-800">{inv.customerName || 'Walk-in Customer'}</p>
                    <p className="text-xs text-slate-500">{inv.customerPhone}</p>
                  </td>
                  <td className="p-4 text-right font-medium text-slate-600 whitespace-nowrap text-sm">
                    ₹{Number(inv.taxableValue || (inv.grandTotal - (inv.tax || 0)) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-4 text-right font-bold text-slate-900 whitespace-nowrap text-sm">
                    <div>₹{Number(inv.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                    {(Number(inv.advanceAmount || 0) > 0 || Number(inv.codAmount || 0) > 0) && (
                      <div className="text-[10px] font-semibold text-amber-700 mt-0.5">
                        Adv: ₹{Number(inv.advanceAmount || 0).toLocaleString('en-IN')} | COD: ₹{Number(inv.codAmount || 0).toLocaleString('en-IN')}
                      </div>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full inline-flex items-center gap-1.5 border capitalize ${
                      inv.paymentStatus === 'paid' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 
                      inv.paymentStatus === 'pending' ? 'bg-amber-50 text-amber-700 border-amber-300' : 'bg-rose-50 text-rose-700 border-rose-300'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        inv.paymentStatus === 'paid' ? 'bg-emerald-500' : 
                        inv.paymentStatus === 'pending' ? 'bg-amber-500' : 'bg-rose-500'
                      }`} />
                      {inv.paymentStatus || 'pending'}
                    </span>
                  </td>
                  <td className="p-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      {(inv.paymentStatus || 'pending').toLowerCase() === 'pending' && (
                        <label
                          className="inline-flex items-center justify-center text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 p-1.5 rounded-lg transition-all cursor-pointer"
                          title="Upload Payment Proof & Mark as Paid"
                        >
                          <Upload size={17} />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadProofAndMarkPaid(inv, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                      {(() => {
                        const reqInfo = reqStatuses[inv.invoiceNumber];
                        const stage = reqInfo?.stage || inv.requirementStatus || '';
                        if (stage) {
                          const proofUrl = reqInfo?.proofPhoto || inv.approvalPhoto || '';
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (proofUrl) {
                                  const fullUrl = proofUrl.startsWith('http') || proofUrl.startsWith('data:')
                                    ? proofUrl
                                    : `${import.meta.env.VITE_API_URL?.replace('/api', '') || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5006' : 'https://api.thesmgroups.com')}${proofUrl}`;
                                  window.open(fullUrl, '_blank');
                                } else {
                                  handlePreview(inv);
                                }
                              }}
                              title={proofUrl ? 'Click to view attached proof' : 'Click to view invoice details'}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-opacity hover:opacity-90 ${
                                stage === 'Delivered'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : stage === 'InTransit'
                                  ? 'bg-violet-600 text-white'
                                  : stage === 'ReadyForPickup'
                                  ? 'bg-amber-600 text-white'
                                  : stage === 'ProofUploaded'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-orange-500 text-white'
                              }`}
                            >
                              {(stage === 'InTransit' || stage === 'ReadyForPickup' || stage === 'ProofUploaded') && <Truck size={13} />}
                              {stage === 'Delivered'
                                ? 'Delivered'
                                : stage === 'InTransit'
                                ? 'In Transit'
                                : stage === 'ReadyForPickup'
                                ? 'Ready to Pickup'
                                : stage === 'ProofUploaded'
                                ? 'Ready for Add Courier'
                                : 'Pending'}
                            </button>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => handleRaiseRequirement(inv)}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-all cursor-pointer"
                            title="Raise Requirement to Inventory"
                          >
                            Raise Req
                          </button>
                        );
                      })()}
                      <button 
                        onClick={() => handlePreview(inv)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-all cursor-pointer"
                        title="View Details"
                      >
                        <Eye size={13} className="text-slate-500" /> View
                      </button>
                      <button 
                        onClick={() => handleDownload(inv)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-all cursor-pointer"
                        title="Download PDF"
                      >
                        <Download size={13} /> PDF
                      </button>
                      {isAdmin && (
                        <button 
                          onClick={() => navigate(isStandalone ? `/portal/edit-invoice/${inv._id}` : `/staff/edit-invoice/${inv._id}`)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Invoice"
                        >
                          <Edit2 size={14} />
                        </button>
                      )}
                      {isAdmin && (
                        <button 
                          onClick={() => handleDelete(inv._id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Invoice"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filteredInvoices.length === 0 && (
                <tr><td colSpan="7" className="p-8 text-center text-slate-500">No invoices found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Invoice Preview Modal (Exact Unified Layout) ───────────────── */}
      {showPreviewModal && selectedInvoice && (() => {
        const company = getCompanyConfig(selectedInvoice.companyId);
        const templateProps = buildInvoiceTemplateProps(selectedInvoice, company);

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-7xl overflow-hidden border border-slate-100 flex flex-col max-h-[95vh]"
            >
              <div className="bg-slate-50 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">Invoice Preview</h3>
                  <p className="text-xs text-slate-500">Invoice No: {selectedInvoice.invoiceNumber}</p>
                </div>
                <button 
                  onClick={() => { setShowPreviewModal(false); setSelectedInvoice(null); }}
                  className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition-colors text-xl font-bold"
                >
                  &times;
                </button>
              </div>

              {/* Modal Body: Split-Panel Layout */}
              <div className="flex flex-col lg:flex-row flex-1 overflow-hidden min-h-0 bg-slate-100">
                {/* Left Panel: Invoice Template Preview */}
                <div 
                  className="w-full lg:w-[60%] p-3 sm:p-6 overflow-y-auto flex justify-center items-start border-b lg:border-b-0 lg:border-r border-slate-200" 
                  ref={modalPreviewWrapperRef}
                >
                  <InvoiceA4Template
                    {...templateProps}
                    scale={modalScale}
                  />
                </div>

                {/* Right Panel: Actions, Upload, and Details */}
                <div className="w-full lg:w-[40%] p-6 overflow-y-auto bg-white flex flex-col space-y-6">
                  {/* Document Information */}
                  <div>
                    <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-3">Document Information</h4>
                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-3">
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-slate-500 font-medium">Invoice Number</span>
                        <span className="text-slate-800 font-bold font-mono">{selectedInvoice.invoiceNumber}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-slate-500 font-medium">Issue Date</span>
                        <span className="text-slate-800 font-semibold">{formatDate(selectedInvoice.invoiceDate || selectedInvoice.createdAt)}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-slate-500 font-medium">Creator</span>
                        <div className="text-right">
                          <span className="text-slate-800 font-semibold block">{selectedInvoice.createdBy?.name || 'System'}</span>
                          <span className="text-[10px] text-slate-400 font-mono capitalize">({selectedInvoice.createdBy?.staffId || 'Staff'})</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Payment Status Card */}
                  <div>
                    <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-3">Payment Status</h4>
                    <div className={`rounded-xl p-4 border flex items-center justify-between ${
                      selectedInvoice.paymentStatus === 'paid' ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 
                      selectedInvoice.paymentStatus === 'pending' ? 'bg-amber-50 border-amber-100 text-amber-800' : 
                      'bg-rose-50 border-rose-100 text-rose-800'
                    }`}>
                      <div className="flex items-center space-x-2.5">
                        {selectedInvoice.paymentStatus === 'paid' ? <CheckCircle size={20} className="text-emerald-500" /> : 
                         selectedInvoice.paymentStatus === 'pending' ? <Clock size={20} className="text-amber-500" /> : 
                         <XCircle size={20} className="text-rose-500" />}
                        <div>
                          <span className="text-xs text-slate-400 block font-normal capitalize">Current Status</span>
                          <span className="text-base font-bold capitalize">{selectedInvoice.paymentStatus}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Photo Proof Upload Interface */}
                  <div>
                    <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-3">Approval Request Proof</h4>
                    {uploadingPhoto ? (
                      <div className="border-2 border-dashed border-slate-200 rounded-xl p-8 flex flex-col items-center justify-center bg-slate-50 min-h-[160px]">
                        <Loader2 size={32} className="animate-spin text-primary mb-2" />
                        <p className="text-sm text-slate-500 font-medium">Processing photo upload...</p>
                      </div>
                    ) : selectedInvoice.approvalPhoto ? (
                      <div 
                        onDragOver={(e) => handlePhotoDrag(e, true)}
                        onDragLeave={(e) => handlePhotoDrag(e, false)}
                        onDrop={handlePhotoDrop}
                        className={`border rounded-xl p-4 transition-all ${
                          photoDragActive ? 'border-primary bg-primary/10 border-dashed scale-[1.01]' : 'border-slate-100 bg-slate-50'
                        } space-y-4`}
                      >
                        <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-black flex items-center justify-center">
                          <img 
                            src={`${import.meta.env.VITE_API_URL?.replace('/api', '') || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5006' : 'https://api.thesmgroups.com')}${selectedInvoice.approvalPhoto}`} 
                            alt="Approval Proof" 
                            className="max-h-full max-w-full object-contain"
                          />
                          {photoDragActive && (
                            <div className="absolute inset-0 bg-primary/70 backdrop-blur-xs flex flex-col items-center justify-center text-white font-bold text-sm">
                              <UploadCloud size={32} className="mb-1 animate-bounce" />
                              <span>Drop new photo to replace</span>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => window.open(`${import.meta.env.VITE_API_URL?.replace('/api', '') || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5006' : 'https://api.thesmgroups.com')}${selectedInvoice.approvalPhoto}`, '_blank')}
                            className="flex-1 py-2 px-3 border border-slate-200 rounded-lg text-slate-600 text-xs font-semibold hover:bg-slate-100 transition-colors flex items-center justify-center"
                          >
                            View Fullscreen
                          </button>
                          <label className="cursor-pointer py-2 px-3 border border-slate-200 rounded-lg text-slate-600 text-xs font-semibold hover:bg-slate-100 transition-colors flex items-center justify-center">
                            Replace
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={handleUploadApprovalPhoto} 
                              className="hidden" 
                            />
                          </label>
                          <button
                            type="button"
                            onClick={handleRemoveApprovalPhoto}
                            className="p-2 border border-rose-200 rounded-lg text-rose-500 hover:bg-rose-50 hover:border-rose-300 transition-colors"
                            title="Delete proof photo"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label 
                        onDragOver={(e) => handlePhotoDrag(e, true)}
                        onDragLeave={(e) => handlePhotoDrag(e, false)}
                        onDrop={handlePhotoDrop}
                        className={`border-2 border-dashed cursor-pointer rounded-xl p-8 flex flex-col items-center justify-center min-h-[160px] transition-all group ${
                          photoDragActive 
                            ? 'border-primary bg-primary/10 scale-[1.01] shadow-inner text-primary' 
                            : 'border-slate-200 hover:border-primary/50 hover:bg-blue-50/10 bg-white text-slate-700'
                        }`}
                      >
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={handleUploadApprovalPhoto} 
                          className="hidden" 
                        />
                        <div className={`p-3 rounded-full mb-3 transition-colors ${
                          photoDragActive ? 'bg-primary text-white' : 'bg-slate-50 group-hover:bg-primary/10 text-slate-400 group-hover:text-primary'
                        }`}>
                          <UploadCloud size={24} />
                        </div>
                        <p className="text-sm font-semibold transition-colors">
                          {photoDragActive ? 'Drop Proof Image Here' : 'Upload Proof Image'}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">Drag & drop or click to browse (PNG, JPG, JPEG up to 5MB)</p>
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 px-6 py-4 border-t border-slate-100 flex justify-end space-x-2">
                <button 
                  onClick={() => { setShowPreviewModal(false); setSelectedInvoice(null); }}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-100 transition-colors"
                >
                  Close
                </button>
                <button 
                  onClick={() => {
                    handleDownload(selectedInvoice);
                    setShowPreviewModal(false);
                    setSelectedInvoice(null);
                  }}
                  className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-blue-600 shadow-md shadow-primary/25 transition-colors flex items-center"
                >
                  <Download size={16} className="mr-1.5" /> Download PDF
                </button>
              </div>
            </motion.div>
          </div>
        );
      })()}

      {/* ── Hidden off-screen template for client-side PDF generation ──────── */}
      {invoiceForPdf && (() => {
        const company = getCompanyConfig(invoiceForPdf.companyId);
        const templateProps = buildInvoiceTemplateProps(invoiceForPdf, company);

        return (
          <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: '794px', zIndex: -9999, pointerEvents: 'none', opacity: 1, visibility: 'visible', overflow: 'visible' }}>
            <InvoiceA4Template
              ref={pdfTemplateRef}
              {...templateProps}
              scale={1}
            />
          </div>
        );
      })()}
    </motion.div>
  );

  if (isStandalone) {
    return (
      <div className="min-h-screen bg-slate-50/50 p-4 sm:p-8 md:p-12 font-ems">
        <div className="max-w-6xl mx-auto space-y-6">
          {pageBody}
        </div>
      </div>
    );
  }

  return pageBody;
};

export default MyInvoices;

