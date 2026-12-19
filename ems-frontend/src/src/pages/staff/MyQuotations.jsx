import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Plus, Download, FileText, CheckCircle, Clock, XCircle, Loader2, Trash2, Edit2, ShieldAlert, RefreshCw, Search, Eye, Printer } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import api from '../../services/api';
import toast from 'react-hot-toast';
import DynamicInvoiceHeader from '../../components/DynamicInvoiceHeader';
import { companies as staticCompanies, defaultBankDetails } from '../../data/companyConfig';
import { useCompany } from '../../store/CompanyContext';
import LogoSpinner from '../../components/LogoSpinner';
import useAuthStore from '../../store/authStore';
import QuotationManagement from '../admin/QuotationManagement';

// ── Item Details Resolver (Guarantees QTY, Rate, and Amounts Never Fail) ──────
const getItemDetails = (item, doc) => {
  const name = item.name || item.productName || item.description || 'Product';
  const qty = Number(item.qty !== undefined && item.qty !== null ? item.qty : (item.quantity !== undefined && item.quantity !== null ? item.quantity : 1)) || 1;
  let total = Number(item.total !== undefined && item.total !== null ? item.total : (item.amount !== undefined && item.amount !== null ? item.amount : 0)) || 0;
  let rate = Number(item.price !== undefined && item.price !== null ? item.price : (item.rate !== undefined && item.rate !== null ? item.rate : (item.unitPrice !== undefined ? item.unitPrice : 0))) || 0;

  if (rate === 0 && total > 0) {
    rate = total / qty;
  }
  if (total === 0 && rate > 0) {
    total = rate * qty;
  }
  if (rate === 0 && total === 0 && (doc?.items?.length || 1) === 1 && (doc?.grandTotal || 0) > 0) {
    total = Number(doc.grandTotal) || 0;
    rate = total / qty;
  }

  const gstRate = Number(doc?.taxRate || item.gstPercent || 0);
  const lineTotal = total > 0 ? total : (rate * qty);
  const taxable = gstRate > 0 ? Number((lineTotal / (1 + gstRate / 100)).toFixed(2)) : lineTotal;
  const gstAmt = Number((lineTotal - taxable).toFixed(2));

  return { name, qty, rate, taxable, gstRate, gstAmt, lineTotal };
};

// ── Number to Words (Indian Rupees) ─────────────────────────────
const numberToWords = (num) => {
  if (!num || isNaN(num)) return '';
  const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine',
    'Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];

  const convert = (n) => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n/10)] + (n%10 ? ' ' + ones[n%10] : '');
    if (n < 1000) return ones[Math.floor(n/100)] + ' Hundred' + (n%100 ? ' and ' + convert(n%100) : '');
    if (n < 100000) return convert(Math.floor(n/1000)) + ' Thousand' + (n%1000 ? ' ' + convert(n%1000) : '');
    if (n < 10000000) return convert(Math.floor(n/100000)) + ' Lakh' + (n%100000 ? ' ' + convert(n%100000) : '');
    return convert(Math.floor(n/10000000)) + ' Crore' + (n%10000000 ? ' ' + convert(n%10000000) : '');
  };

  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  let result = convert(rupees) + ' Rupees';
  if (paise > 0) result += ' and ' + convert(paise) + ' Paise';
  return result + ' Only';
};

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const formatTableDate = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '') || 'http://localhost:5004';
const getSignatureUrl = (sig) => {
  if (!sig) return '';
  if (sig.startsWith('blob:') || sig.startsWith('data:')) return sig;
  if (sig.startsWith('http://') || sig.startsWith('https://')) return sig;
  if (sig.startsWith('/uploads') || sig.startsWith('uploads/')) {
    return `${backendUrl}${sig.startsWith('/') ? '' : '/'}${sig}`;
  }
  return import.meta.env.BASE_URL + sig.replace(/^\//, '');
};

const MyQuotations = ({ isStandalone = false }) => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const { selectedCompany, companies: contextCompanies } = useCompany();
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // RBAC Permission Check: Admin OR Sales/Marketing/Mechanical Department OR TSMG006 (Dhanush)
  const dept = (user?.department || '').trim().toLowerCase();
  const desig = (user?.designation || '').trim().toLowerCase();
  const staffId = (user?.staffId || user?.employeeId || '').trim().toUpperCase();
  const oldStaffId = (user?.oldStaffId || '').trim().toUpperCase();
  const email = (user?.email || '').trim().toLowerCase();
  const name = (user?.name || '').trim().toLowerCase();
  const isAdmin = user?.role === 'admin' || user?.role === 'administrator' || email === 'admin@company.com' || staffId === 'SM4024' || name === 'admin user';
  const isAllowed = isAdmin || dept.includes('sales') || dept.includes('marketing') || dept.includes('mechanical') || desig.includes('mechanical') || staffId === 'TSMG006' || oldStaffId === 'SM007' || staffId === 'SM007';

  // If Admin User accesses quotations in standalone mode, render the full Quotation Management view
  if (isAdmin && isStandalone) {
    return (
      <div className="min-h-screen bg-slate-50/50 p-4 sm:p-8 font-ems">
        <div className="max-w-7xl mx-auto space-y-6">
          <QuotationManagement />
        </div>
      </div>
    );
  }

  // Filter quotations based on search, status, and company
  const filteredQuotations = quotations.filter(q => {
    // 1. Search filter
    if (searchQuery) {
      const term = searchQuery.toLowerCase();
      const matchNum = (q.invoiceNumber || '').toLowerCase().includes(term);
      const matchCust = (q.customerName || '').toLowerCase().includes(term);
      const matchPhone = (q.customerPhone || '').includes(term);
      if (!matchNum && !matchCust && !matchPhone) return false;
    }

    // 2. Status filter
    if (statusFilter !== 'all') {
      const status = (q.paymentStatus || 'Pending').toLowerCase();
      if (status !== statusFilter.toLowerCase()) return false;
    }

    // 3. Company filter (only applied inside dashboard layout where selectedCompany exists)
    if (!isStandalone && selectedCompany) {
      const selectedCompId = selectedCompany._id || selectedCompany.id;
      const qCompId = typeof q.companyId === 'object' ? (q.companyId?._id || q.companyId?.id) : q.companyId;
      const qCompName = typeof q.companyId === 'object' ? q.companyId?.name : '';
      
      return !qCompId || 
             qCompId === selectedCompId || 
             (qCompName && selectedCompany.name && qCompName.toLowerCase() === selectedCompany.name.toLowerCase()) ||
             (typeof q.companyId === 'string' && selectedCompany.name && q.companyId.toLowerCase() === selectedCompany.name.toLowerCase());
    }

    return true;
  });

  const handleExportCSV = () => {
    if (filteredQuotations.length === 0) {
      toast.error('No quotations to export');
      return;
    }
    const headers = ['Quotation No', 'Customer Name', 'Customer Phone', 'Date', 'Time', 'Total Amount', 'Status', 'Created By', 'Products'];
    const csvRows = [headers.join(',')];

    filteredQuotations.forEach(q => {
      const date = new Date(q.createdAt).toLocaleDateString('en-IN');
      const time = new Date(q.createdAt).toLocaleTimeString('en-IN');
      const products = q.items?.map(i => `${i.name} (Qty: ${i.qty})`).join(' | ') || '';

      const row = [
        q.invoiceNumber || '',
        `"${(q.customerName || '').replace(/"/g, '""')}"`,
        q.customerPhone || '',
        date,
        time,
        q.grandTotal || 0,
        q.paymentStatus || '',
        `"${(q.createdBy?.name || 'System').replace(/"/g, '""')}"`,
        `"${products.replace(/"/g, '""')}"`
      ];
      csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `MyQuotations_Export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Modal Preview States
  const [selectedQuotation, setSelectedQuotation] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [modalScale, setModalScale] = useState(1);
  const [modalDocHeight, setModalDocHeight] = useState(1123);
  const modalPreviewWrapperRef = useRef(null);
  const modalDocRef = useRef(null);

  // Client PDF Generation States
  const [invoiceForPdf, setInvoiceForPdf] = useState(null);
  const [generatingPDF, setGeneratingPDF] = useState(false);
  const pdfTemplateRef = useRef(null);

  const fetchMyQuotations = async () => {
    try {
      setLoading(true);
      const res = await api.get('/invoices?type=quotation');
      setQuotations(res.data);
    } catch {
      toast.error('Failed to load your quotations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAllowed) {
      fetchMyQuotations();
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
  const handleDownload = (quotation) => {
    setInvoiceForPdf(quotation);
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

        const docNum = (invoiceForPdf.invoiceNumber || '').trim() || 'Quotation';
        const cleanCust = (invoiceForPdf.customerName || '').replace(/[\\/:*?"<>|]/g, '').trim();
        const fileName = cleanCust ? `${docNum} - ${cleanCust}.pdf` : `${docNum}.pdf`;
        pdf.save(fileName);
      } catch (err) {
        console.error("Client PDF generation failed, attempting backend PDF:", err);
        try {
          const response = await api.get(`/invoices/${invoiceForPdf._id}/download`, { responseType: 'blob' });
          const blob = new Blob([response.data], { type: 'application/pdf' });
          const link = document.createElement('a');
          link.href = window.URL.createObjectURL(blob);
          const docNum = (invoiceForPdf.invoiceNumber || '').trim() || 'Quotation';
          const cleanCust = (invoiceForPdf.customerName || '').replace(/[\\/:*?"<>|]/g, '').trim();
          link.download = cleanCust ? `${docNum} - ${cleanCust}.pdf` : `${docNum}.pdf`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          toast.success('Official PDF Quotation downloaded!');
        } catch (serverErr) {
          toast.error('Failed to generate PDF');
        }
      } finally {
        setGeneratingPDF(false);
        setInvoiceForPdf(null);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [invoiceForPdf]);

  const handlePrint = () => {
    const printContents = modalDocRef.current?.innerHTML;
    if (!printContents) return;
    const printWindow = window.open('', '', 'height=800,width=900');
    printWindow.document.write(`
      <html>
        <head>
          <title>Quotation - ${selectedQuotation?.invoiceNumber || 'Document'}</title>
          <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            body { font-family: 'Inter', system-ui, sans-serif; background: #fff; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            table { border-collapse: collapse; }
          </style>
        </head>
        <body class="bg-white p-4">
          ${printContents}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 500);
  };

  // Handle ResizeObserver for scaling and height calculation inside modal
  useEffect(() => {
    if (!showPreviewModal) return;

    const updateScaleAndHeight = () => {
      if (modalPreviewWrapperRef.current) {
        const wrapperWidth = modalPreviewWrapperRef.current.getBoundingClientRect().width;
        const targetWidth = 794; // A4 template width
        if (wrapperWidth < targetWidth) {
          setModalScale((wrapperWidth - 16) / targetWidth);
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
      toast.error('Only administrators are authorized to delete quotations.');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this quotation permanently?')) return;
    
    try {
      await api.delete(`/invoices/${id}`);
      toast.success('Quotation deleted successfully');
      fetchMyQuotations();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete quotation');
    }
  };

  const handlePreview = (quotation) => {
    setSelectedQuotation(quotation);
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
            Only authorized personnel (Sales And Marketing Department & Administrator) have permission to manage Quotations.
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
                My Quotations
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Sales Portal — View, search, and download your customer quotations.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-xl shadow-xs text-xs font-semibold text-slate-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              {user?.name || 'Staff'} ({user?.staffId})
            </div>

            <button 
              onClick={fetchMyQuotations}
              className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-white hover:text-slate-900 transition-all shadow-xs"
              title="Refresh quotations"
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
              to="/portal/create-quotation" 
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-red-600/20"
            >
              <Plus size={16} /> Create Quotation
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-800">My Quotations</h1>
          <div className="flex gap-2 items-center self-start sm:self-auto">
            <button 
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg shadow-md hover:bg-green-700 transition-colors"
            >
              <Download size={18} /> Export CSV
            </button>
            <Link to="/employee/quotations/new" className="bg-[#DC2C2B] text-white px-4 py-2 rounded-lg flex items-center shadow-md hover:bg-[#B91C1C] transition-all">
              <Plus size={18} className="mr-2" /> New Quotation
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
            placeholder="Search by Quotation #, customer name..."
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
            <option value="all">All Quotations</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden">
        {/* Card Header matching EMS Portal */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="text-red-600" size={18} />
            <h3 className="font-bold text-slate-800 text-sm sm:text-base">
              Quotation Records ({filteredQuotations.length})
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50/80 text-slate-500 text-xs uppercase tracking-wider font-semibold border-b border-slate-100">
              <tr>
                <th className="p-4">Quotation No</th>
                <th className="p-4">Date</th>
                <th className="p-4">Customer</th>
                <th className="p-4 text-right">Taxable Value</th>
                <th className="p-4 text-right">Grand Total</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="7" className="p-8 text-center"><LogoSpinner label="Loading your quotations..." /></td></tr>
              ) : filteredQuotations.map((q) => (
                <tr key={q._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="p-4">
                    <p className="font-semibold text-slate-800 flex items-center gap-2 text-sm">
                      <FileText size={16} className="text-red-600 shrink-0" />
                      {q.invoiceNumber}
                    </p>
                    <p className="text-[10px] text-slate-400 font-normal mt-0.5 ml-6">
                      {new Date(q.createdAt).toLocaleString('en-IN', {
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
                    {q.invoiceDate ? formatTableDate(q.invoiceDate) : (q.createdAt ? formatTableDate(q.createdAt) : '-')}
                  </td>
                  <td className="p-4 text-sm">
                    <p className="font-semibold text-slate-800">{q.customerName || 'Walk-in Customer'}</p>
                    <p className="text-xs text-slate-500">{q.customerPhone}</p>
                  </td>
                  <td className="p-4 text-right font-medium text-slate-600 whitespace-nowrap text-sm">
                    ₹{Number(q.taxableValue || (q.grandTotal - (q.tax || 0)) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-4 text-right font-bold text-slate-900 whitespace-nowrap text-sm">
                    ₹{Number(q.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-4 text-center">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full inline-flex items-center gap-1.5 border capitalize ${
                      q.paymentStatus === 'approved' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 
                      q.paymentStatus === 'pending' ? 'bg-amber-50 text-amber-700 border-amber-300' : 'bg-rose-50 text-rose-700 border-rose-300'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        q.paymentStatus === 'approved' ? 'bg-emerald-500' : 
                        q.paymentStatus === 'pending' ? 'bg-amber-500' : 'bg-rose-500'
                      }`} />
                      {q.paymentStatus || 'pending'}
                    </span>
                  </td>
                  <td className="p-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <button 
                        onClick={() => handlePreview(q)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-all cursor-pointer"
                        title="View Quotation"
                      >
                        <Eye size={13} className="text-slate-500" /> View
                      </button>
                      <button 
                        onClick={() => handleDownload(q)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-all cursor-pointer"
                        title="Download PDF"
                      >
                        <Download size={13} /> PDF
                      </button>
                      {isAdmin && (
                        <button 
                          onClick={() => navigate(isStandalone ? `/portal/edit-quotation/${q._id}` : `/employee/quotations/edit/${q._id}`)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Quotation"
                        >
                          <Edit2 size={14} />
                        </button>
                      )}
                      {isAdmin && (
                        <button 
                          onClick={() => handleDelete(q._id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Quotation"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filteredQuotations.length === 0 && (
                <tr><td colSpan="7" className="p-8 text-center text-slate-500">No quotations found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Quotation Preview Modal (Actual Styled Layout) ───────────────── */}
      {showPreviewModal && selectedQuotation && (() => {
        const company = getCompanyConfig(selectedQuotation.companyId);
        const subtotal = selectedQuotation.subtotal || 0;
        const tax = selectedQuotation.tax || 0;
        const grandTotal = selectedQuotation.grandTotal || 0;
        const qtyLabel = selectedQuotation.qtyLabel || 'Qty';
        
        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden border border-slate-100 flex flex-col max-h-[95vh]"
            >
              <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex flex-wrap gap-2 justify-between items-center">
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">Quotation Preview</h3>
                  <p className="text-xs text-slate-500">Quotation No: {selectedQuotation.invoiceNumber}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handlePrint}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Print Quotation"
                  >
                    <Printer size={15} />
                    <span>Print</span>
                  </button>
                  <button
                    onClick={() => handleDownload(selectedQuotation)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm shadow-red-600/20 cursor-pointer"
                    title="Download Official PDF"
                  >
                    <Download size={15} />
                    <span>Download PDF</span>
                  </button>
                  <button 
                    onClick={() => { setShowPreviewModal(false); setSelectedQuotation(null); }}
                    className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition-colors text-xl font-bold ml-1 cursor-pointer"
                    title="Close Preview"
                  >
                    &times;
                  </button>
                </div>
              </div>

              {/* Modal Body with viewport fit scaling */}
              <div className="p-4 overflow-y-auto flex-1 flex justify-center items-start bg-slate-100" ref={modalPreviewWrapperRef}>
                <div 
                  style={{
                    width: modalScale < 1 ? `${Math.round(794 * modalScale)}px` : '794px',
                    height: modalScale < 1 ? `${Math.round(modalDocHeight * modalScale) + 2}px` : 'auto',
                    minHeight: modalScale < 1 ? `${Math.round(modalDocHeight * modalScale)}px` : `${modalDocHeight}px`,
                    overflow: 'visible',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'flex-start'
                  }}
                >
                  <div
                    ref={modalDocRef}
                    className="w-[794px] min-h-[1123px] bg-white border border-black p-4 text-sm flex flex-col relative"
                    style={{
                      transform: `scale(${modalScale})`,
                      transformOrigin: 'top center',
                      flexShrink: 0,
                      margin: '0 auto',
                      boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                      fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
                    }}
                  >
                    <DynamicInvoiceHeader company={company} companyPhone={selectedQuotation.companyPhone || company.phone} />

                    <div 
                      className="border border-black text-center py-2 mb-4 text-white"
                      style={
                        company.name === 'THE SRI TECH ENGINEERING'
                          ? { background: 'linear-gradient(to right, #dc2626, #000000)' }
                          : company.name === 'MBK TECHNOLOGY'
                          ? { background: 'linear-gradient(to right, #f97316, #dc2626)' }
                          : company.name === 'OPTIME'
                          ? { background: 'linear-gradient(to right, #1e3a8a, #3b82f6)' }
                          : company.name === 'WINKBENCH'
                          ? { background: 'linear-gradient(to right, #1e3a8a, #6b7280)' }
                          : company.name === 'PAVECH'
                          ? { background: 'linear-gradient(to right, #0d9488, #16a34a)' }
                          : { backgroundColor: company.themeColor || '#d60000' }
                      }
                    >
                      <h2 className="text-2xl font-bold tracking-widest">QUOTATION</h2>
                    </div>

                    <div className="grid grid-cols-2 border border-black mb-4">
                      <div className="border-r border-black">
                        <div className="bg-slate-100 p-2 font-bold border-b border-black">
                          Quotation On (Bill To):
                        </div>
                        <div className="p-2 space-y-1">
                          <p><span className="font-semibold">Name:</span> {selectedQuotation.customerName}</p>
                          <p><span className="font-semibold">Address:</span> {selectedQuotation.customerAddress || 'No Address Provided'}</p>
                          <p><span className="font-semibold">Phone:</span> {selectedQuotation.customerPhone}</p>
                          {Boolean(selectedQuotation.customerIdNumber && selectedQuotation.customerIdNumber.trim() && selectedQuotation.customerIdNumber.trim() !== '—' && selectedQuotation.customerIdNumber.trim() !== '-') && (
                            <p><span className="font-semibold">GSTIN:</span> {selectedQuotation.customerIdNumber.trim()}</p>
                          )}
                          <p><span className="font-semibold">Place Of Supply:</span> {selectedQuotation.placeOfSupply || 'Tamil Nadu'}</p>
                        </div>
                      </div>

                      <div>
                        <div className="bg-slate-100 p-2 font-bold border-b border-black">
                          Quotation Details:
                        </div>
                        <div className="grid grid-cols-2 p-2 gap-y-2">
                          <p className="font-semibold">Quotation No:</p>
                          <p>{selectedQuotation.invoiceNumber || '—'}</p>

                          <p className="font-semibold">Date:</p>
                          <p>{formatDate(selectedQuotation.invoiceDate || selectedQuotation.createdAt)}</p>

                          <p className="font-semibold">Time:</p>
                          <p>{new Date(selectedQuotation.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
                        </div>
                      </div>
                    </div>

                    <table className="w-full border-collapse border border-black mb-4">
                      <thead>
                        <tr 
                          className="text-white"
                          style={
                            company.name === 'THE SRI TECH ENGINEERING'
                              ? { background: 'linear-gradient(to right, #dc2626, #000000)' }
                              : company.name === 'MBK TECHNOLOGY'
                              ? { background: 'linear-gradient(to right, #f97316, #dc2626)' }
                              : company.name === 'OPTIME'
                              ? { background: 'linear-gradient(to right, #1e3a8a, #3b82f6)' }
                              : company.name === 'WINKBENCH'
                              ? { background: 'linear-gradient(to right, #1e3a8a, #6b7280)' }
                              : company.name === 'PAVECH'
                              ? { background: 'linear-gradient(to right, #0d9488, #16a34a)' }
                              : { backgroundColor: company.themeColor || '#991b1b' }
                          }
                        >
                          <th className="border border-black p-2 text-center w-10">S.No</th>
                          <th className="border border-black p-2 text-left">Product Name</th>
                          <th className="border border-black p-2 text-center w-16">HSN/SAC</th>
                          <th className="border border-black p-2 text-center w-10">{qtyLabel}</th>
                          <th className="border border-black p-2 text-center w-14">Rate</th>
                          <th className="border border-black p-2 text-center w-16">Taxable</th>
                          <th className="border border-black p-2 text-center w-12">GST %</th>
                          <th className="border border-black p-2 text-center w-16">GST Amt</th>
                          <th className="border border-black p-2 text-center w-20">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedQuotation.items?.map((item, index) => {
                          const { name, qty, rate, taxable, gstRate, gstAmt, lineTotal } = getItemDetails(item, selectedQuotation);

                          return (
                            <tr key={index} className="h-10">
                              <td className="border-l border-r border-black p-2 text-center">{index + 1}</td>
                              <td className="border-l border-r border-black p-2 font-medium">{name}</td>
                              <td className="border-l border-r border-black p-2 text-center">{selectedQuotation.hsnCode || item.hsnCode || '7321'}</td>
                              <td className="border-l border-r border-black p-2 text-center">{qty}</td>
                              <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {Number(rate).toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {taxable.toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center">{Number(gstRate)}%</td>
                              <td className="border-l border-r border-black p-2 text-center">{gstAmt.toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center font-bold whitespace-nowrap">₹ {lineTotal.toFixed(2)}</td>
                            </tr>
                          );
                        })}
                        {Array.from({ length: Math.max(0, 5 - (selectedQuotation.items?.length || 0)) }).map((_, idx) => (
                          <tr key={`empty-${idx}`} className="h-10">
                            <td className="border-l border-r border-black p-2"></td>
                            <td className="border-l border-r border-black p-2"></td>
                            <td className="border-l border-r border-black p-2"></td>
                            <td className="border-l border-r border-black p-2"></td>
                            <td className="border-l border-r border-black p-2"></td>
                            <td className="border-l border-r border-black p-2"></td>
                            <td className="border-l border-r border-black p-2"></td>
                            <td className="border-l border-r border-black p-2"></td>
                            <td className="border-l border-r border-black p-2"></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="grid grid-cols-2 border border-black mb-4 flex-grow-0">
                      <div className="border-r border-black p-4 flex flex-col justify-between">
                        <div>
                          <h3 className="font-bold text-gray-700">Amount In Words</h3>
                          <p className="font-semibold text-xs">{grandTotal > 0 ? numberToWords(grandTotal).toUpperCase() : ''}</p>
                        </div>
                        <div className="mt-6">
                          <h3 className="text-sm font-bold text-gray-700 mb-2">Bank Details</h3>
                          <div className="flex items-center justify-between gap-2">
                            <table className="text-[10px] flex-1" style={{ borderCollapse: 'collapse' }}>
                              <tbody>
                                <tr>
                                  <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Account Name</td>
                                  <td className="pr-2 py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">{selectedQuotation.bankDetails?.accountName || company.bankDetails?.accountName || defaultBankDetails.accountName}</td>
                                </tr>
                                <tr>
                                  <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Bank Name</td>
                                  <td className="pr-2 py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">{selectedQuotation.bankDetails?.bankName || company.bankDetails?.bankName || defaultBankDetails.bankName}</td>
                                </tr>
                                <tr>
                                  <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Account Number</td>
                                  <td className="pr-2 py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">{selectedQuotation.bankDetails?.accountNumber || company.bankDetails?.accountNumber || defaultBankDetails.accountNumber}</td>
                                </tr>
                                <tr>
                                  <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">IFSC Code</td>
                                  <td className="pr-2 py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">{selectedQuotation.bankDetails?.ifscCode || company.bankDetails?.ifscCode || defaultBankDetails.ifscCode}</td>
                                </tr>
                                {(selectedQuotation.bankDetails?.branchName || company.bankDetails?.branchName || defaultBankDetails.branchName) && (
                                  <tr>
                                    <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Branch Name</td>
                                    <td className="pr-2 py-0.5 align-top">:</td>
                                    <td className="py-0.5 align-top">{selectedQuotation.bankDetails?.branchName || company.bankDetails?.branchName || defaultBankDetails.branchName}</td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                            {company?.upiQr && (
                              <div className="flex flex-col items-center justify-center p-1.5 bg-white border border-slate-300 rounded shadow-xs flex-shrink-0 self-center">
                                <img 
                                  src={getSignatureUrl(company.upiQr)} 
                                  alt="UPI QR Code" 
                                  className="w-16 h-16 object-contain" 
                                  crossOrigin="anonymous"
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                />
                                <span className="text-[8px] font-bold text-slate-700 tracking-wider uppercase mt-1">Scan & Pay</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="p-0 text-xs">
                        <div className="flex justify-between p-2 border-b border-black">
                          <span className="font-semibold">Taxable Amount</span>
                          <span>{selectedQuotation.taxableValue > 0 ? selectedQuotation.taxableValue.toFixed(2) : subtotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between p-2 border-b border-black">
                          <span className="font-semibold">GST</span>
                          <span>{tax > 0 ? (tax / 2).toFixed(2) : '0.00'}</span>
                        </div>
                        <div className="flex justify-between p-2 border-b border-black">
                          <span className="font-semibold">Total Tax</span>
                          <span>{tax > 0 ? tax.toFixed(2) : '0.00'}</span>
                        </div>
                        {selectedQuotation.discount > 0 && (
                          <div className="flex justify-between p-2 border-b border-black text-green-700 font-semibold">
                            <span>Discount</span>
                            <span>-₹ {selectedQuotation.discount.toFixed(2)}</span>
                          </div>
                        )}
                        <div className="flex justify-between p-3 bg-slate-100 font-bold text-sm">
                          <span>Grand Total</span>
                          <span className="text-red-700">₹ {grandTotal.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex-grow"></div>

                    <div className="flex justify-between items-end mt-4 pt-2">
                      {/* Customer Signature Block */}
                      <div className="w-48 text-center flex flex-col items-center">
                        <div className="h-12 w-full"></div>
                        <div className="w-full border-t-2 border-black pt-1.5 font-bold">
                          <span className="text-xs uppercase tracking-wider">Customer Signature</span>
                        </div>
                      </div>

                      {/* Authorized Signature Block */}
                      <div className="w-48 text-center flex flex-col items-center">
                        <div className="h-12 w-full flex items-center justify-center">
                          {company?.signature ? (
                            <img 
                              src={getSignatureUrl(company.signature)} 
                              alt="" 
                              className="h-12 max-h-12 object-contain" 
                              crossOrigin="anonymous"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : null}
                        </div>
                        <div className="w-full border-t-2 border-black pt-1.5 font-bold">
                          <span className="text-xs uppercase tracking-wider">Authorized Signature</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 px-6 py-4 border-t border-slate-100 flex justify-end items-center gap-2">
                <button 
                  onClick={() => { setShowPreviewModal(false); setSelectedQuotation(null); }}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-sm font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button 
                  onClick={handlePrint}
                  className="px-4 py-2 border border-slate-200 text-slate-700 bg-white rounded-xl text-sm font-semibold hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer size={15} /> Print
                </button>
                <button 
                  onClick={() => {
                    handleDownload(selectedQuotation);
                    setShowPreviewModal(false);
                    setSelectedQuotation(null);
                  }}
                  className="px-5 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 shadow-sm shadow-red-600/20 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={15} /> Download PDF
                </button>
              </div>
            </motion.div>
          </div>
        );
      })()}

      {/* ── Hidden off-screen template for client-side PDF generation ──────── */}
      {invoiceForPdf && (() => {
        const company = getCompanyConfig(invoiceForPdf.companyId);
        const subtotal = invoiceForPdf.subtotal || 0;
        const tax = invoiceForPdf.tax || 0;
        const grandTotal = invoiceForPdf.grandTotal || 0;
        const qtyLabel = invoiceForPdf.qtyLabel || 'Qty';

        return (
          <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: '794px', zIndex: -9999, pointerEvents: 'none', opacity: 1, visibility: 'visible', overflow: 'visible' }}>
            <div
              ref={pdfTemplateRef}
              className="w-[794px] h-[1123px] max-h-[1123px] overflow-hidden border border-black p-4 text-sm flex flex-col justify-between relative"
              style={{ width: '794px', height: '1123px', maxHeight: '1123px', boxSizing: 'border-box', transform: 'none', margin: '0', fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif", backgroundColor: '#ffffff', color: '#000000' }}
            >
              <DynamicInvoiceHeader company={company} companyPhone={invoiceForPdf.companyPhone || company.phone} />

              <div 
                className="border border-black text-center py-2 mb-4 text-white"
                style={
                  company.name === 'THE SRI TECH ENGINEERING'
                    ? { background: 'linear-gradient(to right, #dc2626, #000000)' }
                    : company.name === 'MBK TECHNOLOGY'
                    ? { background: 'linear-gradient(to right, #f97316, #dc2626)' }
                    : company.name === 'OPTIME'
                    ? { background: 'linear-gradient(to right, #1e3a8a, #3b82f6)' }
                    : company.name === 'WINKBENCH'
                    ? { background: 'linear-gradient(to right, #1e3a8a, #6b7280)' }
                    : company.name === 'PAVECH'
                    ? { background: 'linear-gradient(to right, #0d9488, #16a34a)' }
                    : { backgroundColor: company.themeColor || '#d60000' }
                }
              >
                <h2 className="text-2xl font-bold tracking-widest">QUOTATION</h2>
              </div>

              <div className="grid grid-cols-2 border border-black mb-4">
                <div className="border-r border-black">
                  <div className="p-2 font-bold border-b border-black" style={{ backgroundColor: '#f1f5f9' }}>
                    Quotation On (Bill To):
                  </div>
                  <div className="p-2 space-y-1">
                    <p><span className="font-semibold">Name:</span> {invoiceForPdf.customerName}</p>
                    <p><span className="font-semibold">Address:</span> {invoiceForPdf.customerAddress || 'No Address Provided'}</p>
                    <p><span className="font-semibold">Phone:</span> {invoiceForPdf.customerPhone}</p>
                    {Boolean(invoiceForPdf.customerIdNumber && invoiceForPdf.customerIdNumber.trim() && invoiceForPdf.customerIdNumber.trim() !== '—' && invoiceForPdf.customerIdNumber.trim() !== '-') && (
                      <p><span className="font-semibold">GSTIN:</span> {invoiceForPdf.customerIdNumber.trim()}</p>
                    )}
                    <p><span className="font-semibold">Place Of Supply:</span> {invoiceForPdf.placeOfSupply || 'Tamil Nadu'}</p>
                  </div>
                </div>

                <div>
                  <div className="p-2 font-bold border-b border-black" style={{ backgroundColor: '#f1f5f9' }}>
                    Quotation Details:
                  </div>
                  <div className="grid grid-cols-2 p-2 gap-y-2">
                    <p className="font-semibold">Quotation No:</p>
                    <p>{invoiceForPdf.invoiceNumber || '—'}</p>

                    <p className="font-semibold">Date:</p>
                    <p>{formatDate(invoiceForPdf.invoiceDate || invoiceForPdf.createdAt)}</p>

                    <p className="font-semibold">Time:</p>
                    <p>{new Date(invoiceForPdf.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse border border-black mb-4">
                <thead>
                  <tr 
                    style={
                      company.name === 'THE SRI TECH ENGINEERING'
                        ? { background: 'linear-gradient(to right, #dc2626, #000000)', color: '#ffffff' }
                        : company.name === 'MBK TECHNOLOGY'
                        ? { background: 'linear-gradient(to right, #f97316, #dc2626)', color: '#ffffff' }
                        : company.name === 'OPTIME'
                        ? { background: 'linear-gradient(to right, #1e3a8a, #3b82f6)', color: '#ffffff' }
                        : company.name === 'WINKBENCH'
                        ? { background: 'linear-gradient(to right, #1e3a8a, #6b7280)', color: '#ffffff' }
                        : company.name === 'PAVECH'
                        ? { background: 'linear-gradient(to right, #0d9488, #16a34a)', color: '#ffffff' }
                        : { backgroundColor: company.themeColor || '#991b1b', color: '#ffffff' }
                    }
                  >
                    <th className="border border-black p-2 text-center w-10">S.No</th>
                    <th className="border border-black p-2 text-left">Product Name</th>
                    <th className="border border-black p-2 text-center w-16">HSN/SAC</th>
                    <th className="border border-black p-2 text-center w-10">{qtyLabel}</th>
                    <th className="border border-black p-2 text-center w-14">Rate</th>
                    <th className="border border-black p-2 text-center w-16">Taxable</th>
                    <th className="border border-black p-2 text-center w-12">GST %</th>
                    <th className="border border-black p-2 text-center w-16">GST Amt</th>
                    <th className="border border-black p-2 text-center w-20">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceForPdf.items?.map((item, index) => {
                    const { name, qty, rate, taxable, gstRate, gstAmt, lineTotal } = getItemDetails(item, invoiceForPdf);

                    return (
                      <tr key={index} className="h-10">
                        <td className="border-l border-r border-black p-2 text-center">{index + 1}</td>
                        <td className="border-l border-r border-black p-2 font-medium">{name}</td>
                        <td className="border-l border-r border-black p-2 text-center">{invoiceForPdf.hsnCode || item.hsnCode || '7321'}</td>
                        <td className="border-l border-r border-black p-2 text-center">{qty}</td>
                        <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {Number(rate).toFixed(2)}</td>
                        <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {taxable.toFixed(2)}</td>
                        <td className="border-l border-r border-black p-2 text-center">{Number(gstRate)}%</td>
                        <td className="border-l border-r border-black p-2 text-center">{gstAmt.toFixed(2)}</td>
                        <td className="border-l border-r border-black p-2 text-center font-bold whitespace-nowrap">₹ {lineTotal.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                  {Array.from({ length: Math.max(0, Math.min(2, 3 - (invoiceForPdf.items?.length || 0))) }).map((_, idx) => (
                    <tr key={`empty-${idx}`} className="h-7">
                      <td className="border-l border-r border-black p-2"></td>
                      <td className="border-l border-r border-black p-2"></td>
                      <td className="border-l border-r border-black p-2"></td>
                      <td className="border-l border-r border-black p-2"></td>
                      <td className="border-l border-r border-black p-2"></td>
                      <td className="border-l border-r border-black p-2"></td>
                      <td className="border-l border-r border-black p-2"></td>
                      <td className="border-l border-r border-black p-2"></td>
                      <td className="border-l border-r border-black p-2"></td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-2 border border-black mb-4 flex-grow-0">
                <div className="border-r border-black p-4 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold" style={{ color: '#374151' }}>Amount In Words</h3>
                    <p className="font-semibold text-xs">{grandTotal > 0 ? numberToWords(grandTotal).toUpperCase() : ''}</p>
                  </div>
                  <div className="mt-6">
                    <h3 className="text-sm font-bold mb-2" style={{ color: '#374151' }}>Bank Details</h3>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <table className="text-[10px]" style={{ borderCollapse: 'collapse', flex: 1 }}>
                        <tbody>
                          <tr>
                            <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Account Name</td>
                            <td className="pr-2 py-0.5 align-top">:</td>
                            <td className="py-0.5 align-top">{invoiceForPdf.bankDetails?.accountName || company.bankDetails?.accountName || defaultBankDetails.accountName}</td>
                          </tr>
                          <tr>
                            <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Bank Name</td>
                            <td className="pr-2 py-0.5 align-top">:</td>
                            <td className="py-0.5 align-top">{invoiceForPdf.bankDetails?.bankName || company.bankDetails?.bankName || defaultBankDetails.bankName}</td>
                          </tr>
                          <tr>
                            <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Account Number</td>
                            <td className="pr-2 py-0.5 align-top">:</td>
                            <td className="py-0.5 align-top">{invoiceForPdf.bankDetails?.accountNumber || company.bankDetails?.accountNumber || defaultBankDetails.accountNumber}</td>
                          </tr>
                          <tr>
                            <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">IFSC Code</td>
                            <td className="pr-2 py-0.5 align-top">:</td>
                            <td className="py-0.5 align-top">{invoiceForPdf.bankDetails?.ifscCode || company.bankDetails?.ifscCode || defaultBankDetails.ifscCode}</td>
                          </tr>
                          {(invoiceForPdf.bankDetails?.branchName || company.bankDetails?.branchName || defaultBankDetails.branchName) && (
                            <tr>
                              <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Branch Name</td>
                              <td className="pr-2 py-0.5 align-top">:</td>
                              <td className="py-0.5 align-top">{invoiceForPdf.bankDetails?.branchName || company.bankDetails?.branchName || defaultBankDetails.branchName}</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                      {company?.upiQr && (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '4px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', flexShrink: 0 }}>
                          <img 
                            src={getSignatureUrl(company.upiQr)} 
                            alt="UPI QR Code" 
                            style={{ width: '68px', height: '68px', objectFit: 'contain' }}
                            crossOrigin="anonymous"
                          />
                          <span style={{ fontSize: '8px', fontWeight: 'bold', color: '#334155', letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: '2px' }}>Scan & Pay</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-0 text-xs">
                  <div className="flex justify-between p-2 border-b border-black">
                    <span className="font-semibold">Taxable Amount</span>
                    <span>{invoiceForPdf.taxableValue > 0 ? invoiceForPdf.taxableValue.toFixed(2) : subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between p-2 border-b border-black">
                    <span className="font-semibold">GST</span>
                    <span>{tax > 0 ? (tax / 2).toFixed(2) : '0.00'}</span>
                  </div>
                  <div className="flex justify-between p-2 border-b border-black">
                    <span className="font-semibold">Total Tax</span>
                    <span>{tax > 0 ? tax.toFixed(2) : '0.00'}</span>
                  </div>
                  {invoiceForPdf.discount > 0 && (
                    <div className="flex justify-between p-2 border-b border-black font-semibold" style={{ color: '#15803d' }}>
                      <span>Discount</span>
                      <span>-₹ {invoiceForPdf.discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between p-3 font-bold text-sm" style={{ backgroundColor: '#f1f5f9' }}>
                    <span>Grand Total</span>
                    <span style={{ color: '#b91c1c' }}>₹ {grandTotal.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="flex-grow"></div>

              <div className="flex justify-between items-end mt-4 pt-2">
                {/* Customer Signature Block */}
                <div className="w-48 text-center flex flex-col items-center">
                  <div className="h-12 w-full"></div>
                  <div className="w-full border-t-2 border-black pt-1.5 font-bold">
                    <span className="text-xs uppercase tracking-wider">Customer Signature</span>
                  </div>
                </div>

                {/* Authorized Signature Block */}
                <div className="w-48 text-center flex flex-col items-center">
                  <div className="h-12 w-full flex items-center justify-center">
                    {company?.signature ? (
                      <img 
                        src={getSignatureUrl(company.signature)} 
                        alt="" 
                        className="h-12 max-h-12 object-contain" 
                        crossOrigin="anonymous"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : null}
                  </div>
                  <div className="w-full border-t-2 border-black pt-1.5 font-bold">
                    <span className="text-xs uppercase tracking-wider">Authorized Signature</span>
                  </div>
                </div>
              </div>
            </div>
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

export default MyQuotations;
