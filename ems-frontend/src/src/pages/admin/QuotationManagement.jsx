import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Search, Download, Filter, FileText, CheckCircle, Clock, XCircle, Loader2, Trash2, Edit2, Calendar, RotateCcw, Plus, Eye } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { socket } from '../../services/socket';
import InvoiceA4Template, { buildInvoiceTemplateProps } from '../../components/InvoiceA4Template';
import { companies as staticCompanies } from '../../data/companyConfig';
import { useCompany } from '../../store/CompanyContext';

const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '') || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5006' : 'https://api.thesmgroups.com');

const QuotationManagement = () => {
  const navigate = useNavigate();
  const { selectedCompany, companies: contextCompanies } = useCompany();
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
      const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setQuotations(list.filter((d) => d.type === 'quotation'));
    } catch {
      toast.error('Failed to load quotations');
    } finally {
      setLoading(false);
    }
  };

  const fetchStaff = async () => {
    try {
      const res = await api.get('/employees/all');
      setEmployees(Array.isArray(res.data) ? res.data : res.data?.data || []);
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
      if (wrapperWidth < targetWidth + 32) {
        setModalScale(Math.max(0.3, (wrapperWidth - 32) / targetWidth));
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
    if (creatorId) {
      const foundInEmployees = employees.find(e => String(e._id) === String(creatorId));
      if (foundInEmployees && foundInEmployees.name) {
        return foundInEmployees.name;
      }
    }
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
      matchesEmployee = creatorId && String(creatorId) === String(selectedEmployeeId);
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

  const renderQuotationActions = (q) => (
    <>
      {q.paymentStatus === 'pending' && (
        <>
          <button 
            onClick={() => handleStatusUpdate(q._id, 'approve-quotation')}
            className="text-green-600 hover:text-green-800 p-2" 
            title="Approve Quotation"
          >
            <CheckCircle size={18} />
          </button>
          <button 
            onClick={() => handleStatusUpdate(q._id, 'reject-quotation')}
            className="text-red-500 hover:text-red-700 p-2" 
            title="Reject Quotation"
          >
            <XCircle size={18} />
          </button>
        </>
      )}
      <button 
        onClick={() => navigate(`/admin/edit-quotation/${q._id}`)}
        className="text-blue-600 hover:text-blue-800 p-2" 
        title="Edit Quotation"
      >
        <Edit2 size={18} />
      </button>
      <button 
        onClick={() => handleDownload(q)}
        className="text-primary hover:text-blue-700 p-2" 
        title="Download PDF"
      >
        <Download size={18} />
      </button>
      <button 
        onClick={() => handlePreview(q)}
        className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 p-2 rounded-lg transition-colors inline-flex items-center" 
        title="View & Preview Quotation"
      >
        <Eye size={18} />
      </button>
      <button 
        onClick={() => handleDelete(q._id)}
        className="text-red-500 hover:text-red-700 p-2" 
        title="Delete Quotation"
      >
        <Trash2 size={18} />
      </button>
    </>
  );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 min-w-0 max-w-full">
      {/* PDF Generating Overlay */}
      {generatingPDF && (
        <div className="pdf-loading-overlay">
          <div className="spinner" />
          <p>Generating PDF...</p>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200/80 text-[11px] font-bold uppercase tracking-wider text-[#DC2C2B]">
            <FileText size={12} />
            <span>Billing &amp; Sales</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Quotations</h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium">
            Manage client proposals, approvals, and quotation PDFs.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 transition-all shadow-xs font-bold text-xs cursor-pointer"
          >
            <Download size={15} className="text-emerald-600" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/admin/create-quotation"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl transition-all shadow-sm hover:shadow-md font-extrabold text-xs"
          >
            <Plus size={16} className="text-[#DC2C2B]" />
            <span>New Quotation</span>
          </Link>
        </div>
      </div>

      {/* Summary Cards (Native EMS Hierarchy) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide truncate">Total Value</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
              <span>{filteredQuotations.length}</span>
              <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
            </span>
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
              ₹{totalQuotationsAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] font-medium text-slate-500 mt-1.5 truncate">
              {selectedEmployee ? `Created by ${selectedEmployee.name}` : `Across ${filteredQuotations.length} quotations`}
            </p>
          </div>
        </div>

        <div className="bg-emerald-50/40 rounded-2xl p-4 border border-emerald-200 shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide truncate">Approved Value</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
              <span>{approvedQuotations.length}</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            </span>
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums leading-none">
              ₹{totalApprovedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] font-medium text-emerald-700/80 mt-1.5 truncate">
              {approvedQuotations.length > 0
                ? `${((totalApprovedAmount / (totalQuotationsAmount || 1)) * 100).toFixed(1)}% approved`
                : 'No approved quotations'}
            </p>
          </div>
        </div>

        <div className="bg-amber-50/40 rounded-2xl p-4 border border-amber-200 shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wide truncate">Pending Review</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700">
              <span>{pendingQuotations.length}</span>
              <span className={`w-2 h-2 rounded-full bg-amber-500 shrink-0 ${pendingQuotations.length > 0 ? 'animate-pulse' : ''}`} />
            </span>
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-amber-700 tabular-nums leading-none">
              ₹{totalPendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] font-medium text-amber-700/80 mt-1.5 truncate">
              {pendingQuotations.length > 0
                ? `${((totalPendingAmount / (totalQuotationsAmount || 1)) * 100).toFixed(1)}% pending review`
                : 'No pending quotations'}
            </p>
          </div>
        </div>
      </div>

      {/* Period Tabs + Search & Employee Dropdown (Compact EMS Bar) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'previous_month', label: 'Prev Month' },
              { id: 'custom_date', label: 'Date' },
              { id: 'custom_week', label: 'Week' },
              { id: 'custom_month', label: 'Month' },
              { id: 'custom_range', label: 'Range' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDateFilter(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  dateFilter === item.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {(dateFilter !== 'all' || selectedEmployeeId || searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setDateFilter('all');
                setSelectedEmployeeId('');
                setSearchTerm('');
                setCustomDate('');
                setCustomWeek('');
                setCustomMonth('');
                setCustomStartDate('');
                setCustomEndDate('');
              }}
              className="text-xs text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 hover:underline transition-colors cursor-pointer"
            >
              <RotateCcw size={12} /> Reset
            </button>
          )}
        </div>

        {/* Conditional Date Pickers */}
        {dateFilter === 'custom_date' && (
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-slate-400" />
            <span className="text-xs font-semibold text-slate-600">Date:</span>
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-slate-200 text-slate-800 font-medium bg-slate-50"
            />
            {customDate && (
              <button onClick={() => setCustomDate('')} className="text-xs text-slate-400 hover:text-slate-600 font-medium">Clear</button>
            )}
          </div>
        )}

        {dateFilter === 'custom_week' && (
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-slate-400" />
            <span className="text-xs font-semibold text-slate-600">Week:</span>
            <input
              type="week"
              value={customWeek}
              onChange={(e) => setCustomWeek(e.target.value)}
              className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-slate-200 text-slate-800 font-medium bg-slate-50"
            />
            {customWeek && (
              <button onClick={() => setCustomWeek('')} className="text-xs text-slate-400 hover:text-slate-600 font-medium">Clear</button>
            )}
          </div>
        )}

        {dateFilter === 'custom_month' && (
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-slate-400" />
            <span className="text-xs font-semibold text-slate-600">Month:</span>
            <input
              type="month"
              value={customMonth}
              onChange={(e) => setCustomMonth(e.target.value)}
              className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-slate-200 text-slate-800 font-medium bg-slate-50"
            />
            {customMonth && (
              <button onClick={() => setCustomMonth('')} className="text-xs text-slate-400 hover:text-slate-600 font-medium">Clear</button>
            )}
          </div>
        )}

        {dateFilter === 'custom_range' && (
          <div className="flex flex-wrap items-center gap-2">
            <Calendar size={14} className="text-slate-400" />
            <span className="text-xs font-semibold text-slate-600">From:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-slate-200 text-slate-800 font-medium bg-slate-50"
            />
            <span className="text-xs font-semibold text-slate-600">To:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-slate-200 text-slate-800 font-medium bg-slate-50"
            />
            {(customStartDate || customEndDate) && (
              <button
                onClick={() => { setCustomStartDate(''); setCustomEndDate(''); }}
                className="text-xs text-slate-400 hover:text-slate-600 font-medium"
              >
                Clear
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2 relative">
            <Search size={15} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search quotation #, customer, phone, or item..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-saas w-full pl-9 text-sm py-2"
            />
          </div>
          <select
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="input-saas w-full text-sm py-2 font-medium"
          >
            <option value="">All Employees</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>{emp.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-10 text-center"><Loader2 size={28} className="animate-spin text-primary inline" /></div>
          ) : filteredQuotations.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">No quotations found.</div>
          ) : filteredQuotations.map((q) => (
            <div key={q._id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <button
                    onClick={() => handlePreview(q)}
                    className="font-bold text-slate-800 hover:text-primary hover:underline text-left cursor-pointer text-base"
                  >
                    {q.invoiceNumber}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    Created by: <span className="font-semibold text-slate-700">{getInvoicedByEmployee(q)}</span>
                  </p>
                  {q.companyId && (
                    <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mt-1">
                      {typeof q.companyId === 'object' ? q.companyId.name : q.companyId}
                    </span>
                  )}
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="font-bold text-slate-800 text-base">₹{q.grandTotal}</div>
                  <span className={`mt-1 px-2 py-0.5 text-[11px] font-semibold rounded-full inline-flex items-center ${
                    q.paymentStatus === 'approved' ? 'bg-green-100 text-green-700' :
                    q.paymentStatus === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
                  }`}>
                    {q.paymentStatus === 'approved' ? <CheckCircle size={11} className="mr-1" /> :
                     q.paymentStatus === 'pending' ? <Clock size={11} className="mr-1" /> : <XCircle size={11} className="mr-1" />}
                    {q.paymentStatus}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{q.customerName}</p>
                  <p className="text-slate-500">{q.customerPhone}</p>
                </div>
                <div className="text-right text-[11px] text-slate-500 flex-shrink-0">
                  {new Date(q.createdAt).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-1">
                {renderQuotationActions(q)}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[780px] text-left">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-bold">Quotation No</th>
                <th className="px-4 py-3 font-bold">Customer</th>
                <th className="px-4 py-3 font-bold">Amount</th>
                <th className="px-4 py-3 font-bold">Date</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="6" className="p-12 text-center"><Loader2 size={32} className="animate-spin text-primary inline" /></td></tr>
              ) : filteredQuotations.map((q) => (
                <tr key={q._id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-4">
                    <button 
                      onClick={() => handlePreview(q)}
                      className="font-bold text-slate-800 hover:text-primary hover:underline text-left cursor-pointer transition-colors block"
                      title="Click to view & preview quotation"
                    >
                      {q.invoiceNumber}
                    </button>
                    <p className="text-[10px] text-slate-500 font-normal">
                      Created by: <span className="font-bold">{getInvoicedByEmployee(q)}</span>
                    </p>
                    {q.companyId && (
                      <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mt-1">
                        {typeof q.companyId === 'object' ? q.companyId.name : q.companyId}
                      </span>
                    )}
                  </td>
                  <td className="p-4">
                    <p className="text-sm font-semibold">{q.customerName}</p>
                    <p className="text-xs text-slate-500">{q.customerPhone}</p>
                  </td>
                  <td className="p-4 font-bold text-slate-800">₹{q.grandTotal}</td>
                  <td className="p-4 text-sm text-slate-500">
                    <p className="font-medium">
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
                  <td className="p-4">
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full flex items-center w-fit ${
                      q.paymentStatus === 'approved' ? 'bg-green-100 text-green-700' : 
                      q.paymentStatus === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {q.paymentStatus === 'approved' ? <CheckCircle size={12} className="mr-1"/> : 
                       q.paymentStatus === 'pending' ? <Clock size={12} className="mr-1"/> : <XCircle size={12} className="mr-1"/>}
                      {q.paymentStatus}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    {renderQuotationActions(q)}
                  </td>
                </tr>
              ))}
              {!loading && filteredQuotations.length === 0 && (
                <tr><td colSpan="6" className="p-8 text-center text-slate-500">No quotations found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Quotation Preview Modal (Exact Unified Layout) ───────────────── */}
      {showPreviewModal && selectedQuotation && (() => {
        const company = getCompanyConfig(selectedQuotation.companyId) || allCompaniesList[0] || staticCompanies.smgroups || {};
        const templateProps = buildInvoiceTemplateProps(selectedQuotation, company);

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden border border-slate-100 flex flex-col max-h-[95vh]"
            >
              <div className="bg-slate-50 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 flex justify-between items-center">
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
              <div className="p-3 sm:p-4 overflow-y-auto flex-1 flex flex-col items-center bg-slate-100" ref={modalPreviewWrapperRef}>
                {selectedQuotation.approvalPhoto && (
                  <div className="w-full max-w-[794px] bg-white p-2.5 rounded-lg border border-slate-200 mb-3 flex flex-col items-center shadow-xs">
                    <span className="text-[11px] uppercase font-bold text-slate-500 mb-1.5">Approval Photo Proof</span>
                    <img
                      src={`${backendUrl}${selectedQuotation.approvalPhoto}`}
                      alt="Approval Proof"
                      className="max-h-36 object-contain rounded border border-slate-200 cursor-pointer"
                      onClick={() => window.open(`${backendUrl}${selectedQuotation.approvalPhoto}`, '_blank')}
                    />
                  </div>
                )}
                <InvoiceA4Template
                  {...templateProps}
                  documentType="quotation"
                  scale={modalScale}
                />
              </div>

              <div className="bg-slate-50 px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-100 flex flex-wrap justify-end gap-2">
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
              documentType="quotation"
              scale={1}
            />
          </div>
        );
      })()}
    </motion.div>
  );
};

export default QuotationManagement;

