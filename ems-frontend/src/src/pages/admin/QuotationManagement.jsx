import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { 
  Search, 
  Download, 
  Filter, 
  FileText, 
  CheckCircle, 
  Clock, 
  XCircle, 
  Loader2, 
  Trash2, 
  Edit2, 
  Calendar, 
  RotateCcw, 
  Plus, 
  Eye,
  FileSpreadsheet,
  Building2,
  Users,
  Check,
  X,
  Printer,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { socket } from '../../services/socket';
import DynamicInvoiceHeader from '../../components/DynamicInvoiceHeader';
import { companies as staticCompanies, defaultBankDetails } from '../../data/companyConfig';
import { useCompany } from '../../store/CompanyContext';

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

const backendUrl = import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5004';
const getSignatureUrl = (sig) => {
  if (!sig) return '';
  if (sig.startsWith('blob:') || sig.startsWith('data:')) return sig;
  if (sig.startsWith('http://') || sig.startsWith('https://')) return sig;
  if (sig.startsWith('/uploads') || sig.startsWith('uploads/')) {
    return `${backendUrl}${sig.startsWith('/') ? '' : '/'}${sig}`;
  }
  return import.meta.env.BASE_URL + sig.replace(/^\//, '');
};

const QuotationManagement = () => {
  const navigate = useNavigate();
  const { selectedCompany, changeCompany, companies: contextCompanies } = useCompany();
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modal Preview States
  const [selectedQuotation, setSelectedQuotation] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [modalScale, setModalScale] = useState(1);
  const modalPreviewWrapperRef = useRef(null);

  // Client PDF Generation States
  const [invoiceForPdf, setInvoiceForPdf] = useState(null);
  const [generatingPDF, setGeneratingPDF] = useState(false);
  const pdfTemplateRef = useRef(null);

  const [employees, setEmployees] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');

  // Date Filters State: 'all' | 'today' | 'yesterday' | 'this_week' | 'this_month' | 'previous_month' | 'custom_date' | 'custom_week' | 'custom_month' | 'custom_range'
  const [dateFilter, setDateFilter] = useState('all');
  const [customDate, setCustomDate] = useState('');
  const [customWeek, setCustomWeek] = useState('');
  const [customMonth, setCustomMonth] = useState('');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  const fetchQuotations = async () => {
    try {
      setLoading(true);
      const res = await api.get('/invoices?type=quotation');
      const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
      setQuotations(data);
    } catch {
      toast.error('Failed to load quotations');
    } finally {
      setLoading(false);
    }
  };

  const fetchStaff = async () => {
    try {
      const res = await api.get('/staff/all');
      setEmployees(res.data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchQuotations();
    fetchStaff();

    const handleUpdate = () => {
      fetchQuotations();
    };

    socket.on('invoiceCreated', handleUpdate);
    socket.on('invoiceUpdated', handleUpdate);
    socket.on('invoiceDeleted', handleUpdate);

    return () => {
      socket.off('invoiceCreated', handleUpdate);
      socket.off('invoiceUpdated', handleUpdate);
      socket.off('invoiceDeleted', handleUpdate);
    };
  }, []);

  const allCompaniesList = (contextCompanies && contextCompanies.length > 0) ? contextCompanies : Object.values(staticCompanies);
  const getCompanyConfig = (companyObjOrId) => {
    const fallback = allCompaniesList[0] || staticCompanies.smgroups || {};
    if (!companyObjOrId) return fallback;
    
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
      c => (c._id && String(c._id) === String(compId)) || 
           (c.id && String(c.id) === String(compId))
    );
    if (foundById) return typeof companyObjOrId === 'object' ? { ...foundById, ...companyObjOrId } : foundById;
    
    if (typeof companyObjOrId === 'object' && companyObjOrId.name) {
      return companyObjOrId;
    }
    return fallback;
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

  // Handle ResizeObserver for scaling preview inside modal
  useEffect(() => {
    if (!showPreviewModal || !modalPreviewWrapperRef.current) return;
    const updateModalScale = () => {
      const wrapperWidth = modalPreviewWrapperRef.current.getBoundingClientRect().width;
      const targetWidth = 794; // A4 template width
      if (wrapperWidth < targetWidth) {
        setModalScale((wrapperWidth - 16) / targetWidth);
      } else {
        setModalScale(1);
      }
    };

    updateModalScale();
    const timer = setTimeout(updateModalScale, 50);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateModalScale);
      resizeObserver.observe(modalPreviewWrapperRef.current);
    }

    window.addEventListener('resize', updateModalScale);
    return () => {
      clearTimeout(timer);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', updateModalScale);
    };
  }, [showPreviewModal]);

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this quotation permanently?')) return;
    
    try {
      await api.delete(`/invoices/${id}`);
      toast.success('Quotation deleted successfully');
      fetchQuotations();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete quotation');
    }
  };

  const handleStatusUpdate = async (id, status) => {
    const actionText = status === 'approve-quotation' ? 'approve this quotation' : 'reject this quotation';
    if (!window.confirm(`Are you sure you want to ${actionText}?`)) return;
    
    try {
      await api.patch(`/invoices/${id}/${status}`);
      toast.success(`Quotation successfully ${status === 'approve-quotation' ? 'approved' : 'rejected'}`);
      fetchQuotations();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update quotation status');
    }
  };

  const handlePreview = (quotation) => {
    setSelectedQuotation(quotation);
    setShowPreviewModal(true);
  };

  const getInvoicedByEmployee = (q) => {
    if (q.createdBy && typeof q.createdBy === 'object' && q.createdBy.name) {
      return q.createdBy.name;
    }
    const creatorId = typeof q.createdBy === 'object' ? (q.createdBy?._id || q.createdBy?.id) : q.createdBy;
    const lookupId = q.resolvedEmployeeId || creatorId;
    if (lookupId) {
      const foundInEmployees = employees.find(e => String(e._id) === String(lookupId));
      if (foundInEmployees && foundInEmployees.name) {
        return foundInEmployees.name;
      }
    }
    if (q.creatorName) return q.creatorName;
    if (q.employeeName) return q.employeeName;
    if (q.staffName) return q.staffName;
    if (q.createdByName) return q.createdByName;
    return 'Staff Member';
  };

  // Helper to parse ISO Week ("YYYY-Www") to start & end date range
  const getWeekRange = (weekStr) => {
    if (!weekStr) return null;
    const parts = weekStr.split('-W');
    if (parts.length !== 2) return null;
    const year = parseInt(parts[0], 10);
    const week = parseInt(parts[1], 10);
    if (isNaN(year) || isNaN(week)) return null;

    const jan4 = new Date(year, 0, 4);
    const dayOfWeek = (jan4.getDay() + 6) % 7;
    const monWeek1 = new Date(year, 0, 4 - dayOfWeek);
    
    const monday = new Date(monWeek1.getTime() + (week - 1) * 7 * 86400000);
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday.getTime() + 6 * 86400000);
    sunday.setHours(23, 59, 59, 999);
    return { start: monday, end: sunday };
  };

  const matchesDateFilter = (q) => {
    if (dateFilter === 'all') return true;
    const rawDate = q.createdAt || q.invoiceDate;
    if (!rawDate) return false;
    const qDate = new Date(rawDate);
    if (isNaN(qDate.getTime())) return false;

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    
    const qYear = qDate.getFullYear();
    const qMonth = qDate.getMonth();
    const qDay = qDate.getDate();
    const qDateStr = `${qYear}-${pad(qMonth + 1)}-${pad(qDay)}`;
    
    const todayYear = now.getFullYear();
    const todayMonth = now.getMonth();
    const todayDay = now.getDate();
    const todayStr = `${todayYear}-${pad(todayMonth + 1)}-${pad(todayDay)}`;

    if (dateFilter === 'today') {
      return qDateStr === todayStr;
    }

    if (dateFilter === 'yesterday') {
      const yest = new Date(todayYear, todayMonth, todayDay - 1);
      const yestStr = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;
      return qDateStr === yestStr;
    }

    if (dateFilter === 'this_week') {
      const dayOfWeek = (now.getDay() + 6) % 7;
      const startOfWeek = new Date(todayYear, todayMonth, todayDay - dayOfWeek, 0, 0, 0, 0);
      const endOfWeek = new Date(todayYear, todayMonth, todayDay - dayOfWeek + 6, 23, 59, 59, 999);
      return qDate >= startOfWeek && qDate <= endOfWeek;
    }

    if (dateFilter === 'this_month') {
      return qYear === todayYear && qMonth === todayMonth;
    }

    if (dateFilter === 'previous_month') {
      const prevMonthDate = new Date(todayYear, todayMonth - 1, 1);
      return qYear === prevMonthDate.getFullYear() && qMonth === prevMonthDate.getMonth();
    }

    if (dateFilter === 'custom_date') {
      if (!customDate) return true;
      return qDateStr === customDate;
    }

    if (dateFilter === 'custom_week') {
      if (!customWeek) return true;
      const range = getWeekRange(customWeek);
      if (!range) return true;
      return qDate >= range.start && qDate <= range.end;
    }

    if (dateFilter === 'custom_month') {
      if (!customMonth) return true;
      const [y, m] = customMonth.split('-').map(Number);
      return qYear === y && (qMonth + 1) === m;
    }

    if (dateFilter === 'custom_range') {
      if (customStartDate) {
        const [sy, sm, sd] = customStartDate.split('-').map(Number);
        const start = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
        if (qDate < start) return false;
      }
      if (customEndDate) {
        const [ey, em, ed] = customEndDate.split('-').map(Number);
        const end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
        if (qDate > end) return false;
      }
      return true;
    }

    return true;
  };

  const getDateFilterLabel = () => {
    switch (dateFilter) {
      case 'today': return 'Today';
      case 'yesterday': return 'Yesterday';
      case 'this_week': return 'This Week';
      case 'this_month': return 'This Month';
      case 'previous_month': return 'Previous Month';
      case 'custom_date': return customDate ? `Date: ${customDate}` : 'Selected Date';
      case 'custom_week': return customWeek ? `Week: ${customWeek}` : 'Selected Week';
      case 'custom_month': return customMonth ? `Month: ${customMonth}` : 'Selected Month';
      case 'custom_range': 
        if (customStartDate && customEndDate) return `${customStartDate} to ${customEndDate}`;
        if (customStartDate) return `From ${customStartDate}`;
        if (customEndDate) return `Up to ${customEndDate}`;
        return 'Custom Date Range';
      default: return 'All Time';
    }
  };

  const filteredQuotations = quotations.filter(q => {
    const matchesSearch = q.customerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          q.invoiceNumber?.toLowerCase().includes(searchTerm.toLowerCase());
    
    let matchesEmployee = true;
    if (selectedEmployeeId) {
      const creatorId = typeof q.createdBy === 'object' ? (q.createdBy?._id || q.createdBy?.id) : q.createdBy;
      const selectedEmp = employees.find(e => String(e._id) === String(selectedEmployeeId));
      const selectedName = selectedEmp?.name?.trim().toLowerCase();
      const qCreatorName = (
        (typeof q.createdBy === 'object' ? q.createdBy?.name : '') ||
        q.creatorName ||
        q.employeeName ||
        q.staffName ||
        q.createdByName ||
        ''
      ).trim().toLowerCase();

      matchesEmployee =
        (creatorId && String(creatorId) === String(selectedEmployeeId)) ||
        (q.resolvedEmployeeId && String(q.resolvedEmployeeId) === String(selectedEmployeeId)) ||
        (Boolean(selectedName) && Boolean(qCreatorName) && (
          qCreatorName === selectedName ||
          qCreatorName.includes(selectedName) ||
          selectedName.includes(qCreatorName)
        ));
    }
    
    let matchesCompany = true;
    if (selectedCompany && selectedCompany !== 'all' && selectedCompany.id !== 'all' && selectedCompany._id !== 'all') {
      const selectedCompId = String(selectedCompany._id || selectedCompany.id || '');
      const selectedCompName = (selectedCompany.name || '').toLowerCase();

      const qCompId = String(typeof q.companyId === 'object' ? (q.companyId?._id || q.companyId?.id || '') : (q.companyId || ''));
      const qCompName = (typeof q.companyId === 'object' ? (q.companyId?.name || '') : '').toLowerCase();

      matchesCompany = !qCompId || 
                       (selectedCompId && qCompId === selectedCompId) || 
                       (qCompName && selectedCompName && qCompName === selectedCompName) ||
                       (typeof q.companyId === 'string' && selectedCompName && q.companyId.toLowerCase() === selectedCompName);
    }

    const matchesDate = matchesDateFilter(q);
    
    return matchesSearch && matchesEmployee && matchesCompany && matchesDate;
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
        `"${(getInvoicedByEmployee(q)).replace(/"/g, '""')}"`,
        `"${products.replace(/"/g, '""')}"`
      ];
      csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Quotations_Export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const selectedEmployee = employees.find(e => e._id === selectedEmployeeId);
  const totalQuotationsAmount = filteredQuotations.reduce((acc, q) => acc + (Number(q.grandTotal) || 0), 0);
  const approvedQuotations = filteredQuotations.filter(q => q.paymentStatus === 'approved');
  const totalApprovedAmount = approvedQuotations.reduce((acc, q) => acc + (Number(q.grandTotal) || 0), 0);
  const pendingQuotations = filteredQuotations.filter(q => q.paymentStatus === 'pending');
  const totalPendingAmount = pendingQuotations.reduce((acc, q) => acc + (Number(q.grandTotal) || 0), 0);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {/* PDF Generating Overlay */}
      {generatingPDF && (
        <div className="pdf-loading-overlay">
          <div className="spinner" />
          <p>Generating PDF...</p>
        </div>
      )}

      {/* EMS Ultra-Sharp Page Header Card */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#DC2C2B]" />
        <div className="space-y-1.5 z-10 pl-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[#DC2C2B] text-white shadow-2xs">
              <FileSpreadsheet className="w-3.5 h-3.5 text-white" />
              SALES & COMMERCIAL
            </span>
            <span className="text-slate-300 font-bold">•</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-slate-100 text-slate-800 border border-slate-200 shadow-2xs">
              {filteredQuotations.length} Active Records
            </span>
            {selectedCompany && (
              <>
                <span className="text-slate-300 font-bold">•</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
                  <Building2 className="w-3 h-3 text-blue-600" />
                  {selectedCompany.name || 'All Entities'}
                </span>
              </>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Quotation Management
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            Draft, approve, and track commercial price quotations across all 9 corporate entities.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap z-10">
          <button 
            onClick={handleExportCSV}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-950 text-xs font-extrabold rounded-xl border-2 border-slate-300 shadow-xs transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
            title="Download CSV export"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/admin/quotations/new"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#DC2C2B] hover:bg-[#C52221] text-white text-xs font-black rounded-xl shadow-md shadow-[#DC2C2B]/30 border border-[#B91C1C] transition-all hover:scale-[1.02] active:scale-95"
          >
            <Plus className="w-4 h-4 text-white" />
            <span>Create Quotation</span>
          </Link>
        </div>
      </div>

      {/* EMS Ultra-Sharp Stat Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Total Quotations */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#DC2C2B]" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Quotations Value</span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-red-50 text-[#DC2C2B] border border-red-200">
              {filteredQuotations.length} {filteredQuotations.length === 1 ? 'Doc' : 'Docs'}
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
            ₹{totalQuotationsAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-1 truncate">
            {selectedEmployee ? `Created by ${selectedEmployee.name}` : 'Cumulative gross value across all entities'}
          </p>
        </div>

        {/* Card 2: Approved Quotations */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Approved Value</span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
              {approvedQuotations.length} Approved
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-emerald-600 mt-2 tracking-tight">
            ₹{totalApprovedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-emerald-700/80 font-medium mt-1 truncate">
            {approvedQuotations.length > 0 
              ? `${((totalApprovedAmount / (totalQuotationsAmount || 1)) * 100).toFixed(1)}% conversion rate` 
              : 'No approved quotations'}
          </p>
        </div>

        {/* Card 3: Pending Review */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pending Review</span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200">
              {pendingQuotations.length} Pending
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-amber-600 mt-2 tracking-tight">
            ₹{totalPendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-amber-700/80 font-medium mt-1 truncate">
            {pendingQuotations.length > 0 
              ? `${((totalPendingAmount / (totalQuotationsAmount || 1)) * 100).toFixed(1)}% pending approval` 
              : 'No pending quotations'}
          </p>
        </div>
      </div>

      {/* EMS Search & Filter Controls Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-3">
        {/* Row 1: Search + Company Dropdown + Employee Dropdown */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input 
              type="text" 
              placeholder="Search quotation no, customer name, phone, item..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 focus:border-[#DC2C2B] rounded-xl pl-10 pr-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none transition-colors"
            />
          </div>

          <div>
            <select
              value={selectedCompany?._id || selectedCompany?.id || 'all'}
              onChange={(e) => changeCompany(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 focus:border-[#DC2C2B] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value="all">🏢 All 9 Entities</option>
              {allCompaniesList.map(c => (
                <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 focus:border-[#DC2C2B] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value="">👤 All Staff Members ({employees.length})</option>
              {employees.map(emp => (
                <option key={emp._id} value={emp._id}>{emp.name} ({emp.employeeId || 'Staff'})</option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Date Presets Pills + Active Date Label */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1 hidden sm:inline">Date:</span>
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'previous_month', label: 'Prev Month' },
              { id: 'custom_range', label: 'Custom Range' }
            ].map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDateFilter(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  dateFilter === item.id
                    ? 'bg-slate-950 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {(dateFilter !== 'all' || selectedEmployeeId || searchTerm) && (
            <button
              onClick={() => {
                setDateFilter('all');
                setSelectedEmployeeId('');
                setSearchTerm('');
                setCustomDate('');
                setCustomStartDate('');
                setCustomEndDate('');
              }}
              className="text-xs font-bold text-[#DC2C2B] hover:underline inline-flex items-center gap-1 cursor-pointer self-end sm:self-auto"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Row 3: Custom Date Range Pickers if selected */}
        {dateFilter === 'custom_range' && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-700">From:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:border-[#DC2C2B] outline-none"
            />
            <span className="text-xs font-bold text-slate-700">To:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:border-[#DC2C2B] outline-none"
            />
          </div>
        )}
      </div>

      {/* EMS Ultra-Sharp Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/90 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Quotation No</th>
                <th className="px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Customer Details</th>
                <th className="px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Gross Value</th>
                <th className="px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Date & Time</th>
                <th className="px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Status</th>
                <th className="px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="6" className="p-12 text-center">
                    <Loader2 size={32} className="animate-spin text-[#DC2C2B] inline" />
                  </td>
                </tr>
              ) : filteredQuotations.map((q) => (
                <tr key={q._id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-5 py-4">
                    <button 
                      onClick={() => handlePreview(q)}
                      className="font-extrabold text-slate-900 hover:text-[#DC2C2B] hover:underline text-left cursor-pointer transition-colors block text-sm"
                      title="Click to view & preview quotation"
                    >
                      {q.invoiceNumber}
                    </button>
                    <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                      Created by: <span className="font-bold text-slate-700">{getInvoicedByEmployee(q)}</span>
                    </p>
                    {q.companyId && (
                      <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 mt-1">
                        {typeof q.companyId === 'object' ? q.companyId.name : q.companyId}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm font-bold text-slate-900">{q.customerName}</p>
                    <p className="text-xs text-slate-500 font-medium">{q.customerPhone || 'No Phone'}</p>
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-sm font-black text-slate-900">
                      ₹{Number(q.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-500 font-medium">
                    {new Date(q.createdAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true
                    })}
                  </td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-black rounded-full border ${
                      q.paymentStatus === 'approved' 
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                        : q.paymentStatus === 'pending' 
                        ? 'bg-amber-50 text-amber-700 border-amber-200' 
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                      {q.paymentStatus === 'approved' ? <CheckCircle size={12} /> : 
                       q.paymentStatus === 'pending' ? <Clock size={12} /> : <XCircle size={12} />}
                      <span className="capitalize">{q.paymentStatus}</span>
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {q.paymentStatus === 'pending' && (
                        <>
                          <button 
                            onClick={() => handleStatusUpdate(q._id, 'approve-quotation')}
                            className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200 transition-all hover:scale-105" 
                            title="Approve Quotation"
                          >
                            <Check size={15} />
                          </button>
                          <button 
                            onClick={() => handleStatusUpdate(q._id, 'reject-quotation')}
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200 transition-all hover:scale-105" 
                            title="Reject Quotation"
                          >
                            <X size={15} />
                          </button>
                        </>
                      )}
                      <button 
                        onClick={() => navigate(`/admin/quotations/edit/${q._id}`)}
                        className="p-1.5 bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 transition-all hover:scale-105" 
                        title="Edit Quotation"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button 
                        onClick={() => handleDownload(q)}
                        className="p-1.5 bg-white hover:bg-emerald-50 text-emerald-700 rounded-lg border border-slate-200 hover:border-emerald-200 transition-all hover:scale-105" 
                        title="Download PDF"
                      >
                        <Download size={15} />
                      </button>
                      <button 
                        onClick={() => handlePreview(q)}
                        className="p-1.5 bg-white hover:bg-indigo-50 text-indigo-700 rounded-lg border border-slate-200 hover:border-indigo-200 transition-all hover:scale-105" 
                        title="View Preview Modal"
                      >
                        <Eye size={15} />
                      </button>
                      <button 
                        onClick={() => handleDelete(q._id)}
                        className="p-1.5 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg border border-slate-200 hover:border-rose-200 transition-all hover:scale-105" 
                        title="Delete Quotation"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filteredQuotations.length === 0 && (
                <tr>
                  <td colSpan="6" className="p-12 text-center">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <FileSpreadsheet className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-bold text-slate-600">No quotations found.</p>
                      <p className="text-xs text-slate-400">Try adjusting your search or date filter.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Quotation Preview Modal (Actual Styled Layout) ───────────────── */}
      {showPreviewModal && selectedQuotation && (() => {
        const company = getCompanyConfig(selectedQuotation.companyId) || allCompaniesList[0] || staticCompanies.smgroups || {};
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
              <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">Quotation Preview</h3>
                  <p className="text-xs text-slate-500">Quotation No: {selectedQuotation.invoiceNumber}</p>
                </div>
                <button 
                  onClick={() => { setShowPreviewModal(false); setSelectedQuotation(null); }}
                  className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition-colors text-xl font-bold"
                >
                  &times;
                </button>
              </div>

              {/* Modal Body with viewport fit scaling */}
              <div className="p-4 overflow-y-auto flex-1 flex justify-center items-start bg-slate-100" ref={modalPreviewWrapperRef}>
                <div 
                  style={{
                    height: modalScale < 1 ? `${1123 * modalScale}px` : 'auto',
                    minHeight: modalScale < 1 ? `${1123 * modalScale}px` : '1123px',
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'flex-start'
                  }}
                >
                  <div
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
                    <DynamicInvoiceHeader company={company} companyPhone={selectedQuotation.companyPhone || company?.phone || ''} />

                    <div 
                      className="border border-black text-center py-2 mb-4 text-white"
                      style={
                        company?.name === 'THE SRI TECH ENGINEERING'
                          ? { background: 'linear-gradient(to right, #dc2626, #000000)' }
                          : company?.name === 'MBK TECHNOLOGY'
                          ? { background: 'linear-gradient(to right, #f97316, #dc2626)' }
                          : company?.name === 'OPTIME'
                          ? { background: 'linear-gradient(to right, #1e3a8a, #3b82f6)' }
                          : company?.name === 'WINKBENCH'
                          ? { background: 'linear-gradient(to right, #1e3a8a, #6b7280)' }
                          : company?.name === 'PAVECH'
                          ? { background: 'linear-gradient(to right, #0d9488, #16a34a)' }
                          : { backgroundColor: company?.themeColor || '#d60000' }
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

                    {/* Approval Photo Proof */}
                    {selectedQuotation.approvalPhoto && (
                      <div className="bg-slate-50 p-2 rounded border border-slate-200 mb-4 flex flex-col items-center">
                        <span className="text-xs uppercase font-bold text-slate-400 mb-1">Approval Photo Proof:</span>
                        <img 
                          src={`${import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5004'}${selectedQuotation.approvalPhoto}`} 
                          alt="Approval Proof" 
                          className="max-h-36 object-contain rounded border border-slate-200 cursor-pointer"
                          onClick={() => window.open(`${import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5004'}${selectedQuotation.approvalPhoto}`, '_blank')}
                        />
                      </div>
                    )}

                    <table className="w-full border-collapse border border-black mb-4">
                      <thead>
                        <tr 
                          className="text-white"
                          style={
                            company?.name === 'THE SRI TECH ENGINEERING'
                              ? { background: 'linear-gradient(to right, #dc2626, #000000)' }
                              : company?.name === 'MBK TECHNOLOGY'
                              ? { background: 'linear-gradient(to right, #f97316, #dc2626)' }
                              : company?.name === 'OPTIME'
                              ? { background: 'linear-gradient(to right, #1e3a8a, #3b82f6)' }
                              : company?.name === 'WINKBENCH'
                              ? { background: 'linear-gradient(to right, #1e3a8a, #6b7280)' }
                              : company?.name === 'PAVECH'
                              ? { background: 'linear-gradient(to right, #0d9488, #16a34a)' }
                              : { backgroundColor: company?.themeColor || '#991b1b' }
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
                          const rate = Number(item.price !== undefined ? item.price : item.rate) || 0;
                          const qty = Number(item.qty) || 1;
                          const gstRate = Number(selectedQuotation.taxRate || item.gstPercent) || 0;
                          const total = (item.total && Number(item.total) > 0) ? Number(item.total) : (rate * qty);
                          const taxable = gstRate > 0 ? Number((total / (1 + gstRate / 100)).toFixed(2)) : total;
                          const gstAmt = Number((total - taxable).toFixed(2));

                          return (
                            <tr key={index} className="h-10">
                              <td className="border-l border-r border-black p-2 text-center">{index + 1}</td>
                              <td className="border-l border-r border-black p-2">{item.name}</td>
                              <td className="border-l border-r border-black p-2 text-center">{selectedQuotation.hsnCode || '7321'}</td>
                              <td className="border-l border-r border-black p-2 text-center">{qty}</td>
                              <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {rate.toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {taxable.toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center">{Number(gstRate)}%</td>
                              <td className="border-l border-r border-black p-2 text-center">{gstAmt.toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center font-medium whitespace-nowrap">₹ {total.toFixed(2)}</td>
                            </tr>
                          );
                        })}
                        {Array.from({ length: Math.max(0, 8 - (selectedQuotation.items?.length || 0)) }).map((_, idx) => (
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

              <div className="bg-slate-50 px-6 py-4 border-t border-slate-100 flex justify-end space-x-2">
                <button 
                  onClick={() => { setShowPreviewModal(false); setSelectedQuotation(null); }}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-100 transition-colors"
                >
                  Close
                </button>
                {selectedQuotation.paymentStatus === 'pending' && (
                  <>
                    <button 
                      onClick={() => {
                        handleStatusUpdate(selectedQuotation._id, 'approve-quotation');
                        setShowPreviewModal(false);
                        setSelectedQuotation(null);
                      }}
                      className="px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition-colors flex items-center"
                    >
                      <CheckCircle size={16} className="mr-1.5" /> Approve
                    </button>
                    <button 
                      onClick={() => {
                        handleStatusUpdate(selectedQuotation._id, 'reject-quotation');
                        setShowPreviewModal(false);
                        setSelectedQuotation(null);
                      }}
                      className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 transition-colors flex items-center"
                    >
                      <XCircle size={16} className="mr-1.5" /> Reject
                    </button>
                  </>
                )}
                <button 
                  onClick={() => {
                    handleDownload(selectedQuotation);
                    setShowPreviewModal(false);
                    setSelectedQuotation(null);
                  }}
                  className="px-4 py-2 bg-[#DC2C2B] text-white rounded-xl text-sm font-medium hover:bg-[#B91C1C] shadow-md shadow-red-600/25 transition-colors flex items-center"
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
        const subtotal = invoiceForPdf.subtotal || 0;
        const tax = invoiceForPdf.tax || 0;
        const grandTotal = invoiceForPdf.grandTotal || 0;
        const qtyLabel = invoiceForPdf.qtyLabel || 'Qty';

        return (
          <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: '794px', zIndex: -9999, pointerEvents: 'none', opacity: 1, visibility: 'visible', overflow: 'visible' }}>
            <div
              ref={pdfTemplateRef}
              className="w-[794px] h-[1123px] max-h-[1123px] overflow-hidden bg-white border border-black p-4 text-sm flex flex-col justify-between relative"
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
                  {invoiceForPdf.items?.map((item, index) => {
                    const rate = Number(item.price !== undefined ? item.price : item.rate) || 0;
                    const qty = Number(item.qty) || 1;
                    const gstRate = Number(invoiceForPdf.taxRate || item.gstPercent) || 0;
                    const total = (item.total && Number(item.total) > 0) ? Number(item.total) : (rate * qty);
                    const taxable = gstRate > 0 ? Number((total / (1 + gstRate / 100)).toFixed(2)) : total;
                    const gstAmt = Number((total - taxable).toFixed(2));

                    return (
                      <tr key={index} className="h-10">
                        <td className="border-l border-r border-black p-2 text-center">{index + 1}</td>
                        <td className="border-l border-r border-black p-2">{item.name}</td>
                        <td className="border-l border-r border-black p-2 text-center">{invoiceForPdf.hsnCode || '7321'}</td>
                        <td className="border-l border-r border-black p-2 text-center">{qty}</td>
                        <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {rate.toFixed(2)}</td>
                        <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {taxable.toFixed(2)}</td>
                        <td className="border-l border-r border-black p-2 text-center">{Number(gstRate)}%</td>
                        <td className="border-l border-r border-black p-2 text-center">{gstAmt.toFixed(2)}</td>
                        <td className="border-l border-r border-black p-2 text-center font-medium whitespace-nowrap">₹ {total.toFixed(2)}</td>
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
};

export default QuotationManagement;
