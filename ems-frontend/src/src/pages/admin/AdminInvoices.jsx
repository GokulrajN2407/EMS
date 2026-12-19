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
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const convert = (n) => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
    if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' and ' + convert(n % 100) : '');
    if (n < 100000) return convert(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + convert(n % 1000) : '');
    if (n < 10000000) return convert(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + convert(n % 100000) : '');
    return convert(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + convert(n % 10000000) : '');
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

const AdminInvoices = () => {
  const navigate = useNavigate();
  const { selectedCompany, changeCompany, companies: contextCompanies } = useCompany();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal Preview States
  const [selectedInvoice, setSelectedInvoice] = useState(null);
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

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const res = await api.get('/invoices?type=invoice');
      const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
      setInvoices(data);
    } catch {
      toast.error('Failed to load invoices');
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
    fetchInvoices();
    fetchStaff();

    const handleUpdate = () => {
      fetchInvoices();
    };

    socket.on('invoiceCreated', handleUpdate);
    socket.on('invoiceUpdated', handleUpdate);
    socket.on('invoiceDeleted', handleUpdate);
    socket.on('paymentApproved', handleUpdate);
    socket.on('paymentRejected', handleUpdate);

    return () => {
      socket.off('invoiceCreated', handleUpdate);
      socket.off('invoiceUpdated', handleUpdate);
      socket.off('invoiceDeleted', handleUpdate);
      socket.off('paymentApproved', handleUpdate);
      socket.off('paymentRejected', handleUpdate);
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
    if (!window.confirm('Are you sure you want to delete this invoice permanently?')) return;

    try {
      await api.delete(`/invoices/${id}`);
      toast.success('Invoice deleted successfully');
      fetchInvoices();
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to delete invoice';
      toast.error(message);
    }
  };

  const handleStatusUpdate = async (id, status) => {
    const actionText = status === 'paid' ? 'approve and mark this invoice as paid' : 'cancel this invoice';
    if (!window.confirm(`Are you sure you want to ${actionText}?`)) return;

    try {
      await api.patch(`/invoices/${id}/${status}`);
      toast.success(`Invoice successfully ${status === 'paid' ? 'marked as paid' : 'cancelled'}`);
      fetchInvoices();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update invoice status');
    }
  };

  const handlePreview = (invoice) => {
    setSelectedInvoice(invoice);
    setShowPreviewModal(true);
  };

  const getInvoicedByEmployee = (inv) => {
    if (inv.createdBy && typeof inv.createdBy === 'object' && inv.createdBy.name) {
      return inv.createdBy.name;
    }
    if (inv.resolvedEmployeeId) {
      const foundResolved = employees.find(e => String(e._id) === String(inv.resolvedEmployeeId));
      if (foundResolved?.name) return foundResolved.name;
    }
    const creatorId = typeof inv.createdBy === 'object' ? (inv.createdBy?._id || inv.createdBy?.id) : inv.createdBy;
    if (creatorId) {
      const foundInEmployees = employees.find(e => String(e._id) === String(creatorId));
      if (foundInEmployees && foundInEmployees.name) {
        return foundInEmployees.name;
      }
    }
    if (inv.creatorName && inv.creatorName !== 'Admin') return inv.creatorName;
    if (inv.employeeName) return inv.employeeName;
    if (inv.staffName) return inv.staffName;
    if (inv.createdByName) return inv.createdByName;
    if (inv.creatorName) return inv.creatorName;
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

  const matchesDateFilter = (inv) => {
    if (dateFilter === 'all') return true;
    const rawDate = inv.createdAt || inv.invoiceDate;
    if (!rawDate) return false;
    const invDate = new Date(rawDate);
    if (isNaN(invDate.getTime())) return false;

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');

    const invYear = invDate.getFullYear();
    const invMonth = invDate.getMonth();
    const invDay = invDate.getDate();
    const invDateStr = `${invYear}-${pad(invMonth + 1)}-${pad(invDay)}`;

    const todayYear = now.getFullYear();
    const todayMonth = now.getMonth();
    const todayDay = now.getDate();
    const todayStr = `${todayYear}-${pad(todayMonth + 1)}-${pad(todayDay)}`;

    if (dateFilter === 'today') {
      return invDateStr === todayStr;
    }

    if (dateFilter === 'yesterday') {
      const yest = new Date(todayYear, todayMonth, todayDay - 1);
      const yestStr = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;
      return invDateStr === yestStr;
    }

    if (dateFilter === 'this_week') {
      const dayOfWeek = (now.getDay() + 6) % 7;
      const startOfWeek = new Date(todayYear, todayMonth, todayDay - dayOfWeek, 0, 0, 0, 0);
      const endOfWeek = new Date(todayYear, todayMonth, todayDay - dayOfWeek + 6, 23, 59, 59, 999);
      return invDate >= startOfWeek && invDate <= endOfWeek;
    }

    if (dateFilter === 'this_month') {
      return invYear === todayYear && invMonth === todayMonth;
    }

    if (dateFilter === 'previous_month') {
      const prevMonthDate = new Date(todayYear, todayMonth - 1, 1);
      return invYear === prevMonthDate.getFullYear() && invMonth === prevMonthDate.getMonth();
    }

    if (dateFilter === 'custom_date') {
      if (!customDate) return true;
      return invDateStr === customDate;
    }

    if (dateFilter === 'custom_week') {
      if (!customWeek) return true;
      const range = getWeekRange(customWeek);
      if (!range) return true;
      return invDate >= range.start && invDate <= range.end;
    }

    if (dateFilter === 'custom_month') {
      if (!customMonth) return true;
      const [y, m] = customMonth.split('-').map(Number);
      return invYear === y && (invMonth + 1) === m;
    }

    if (dateFilter === 'custom_range') {
      if (customStartDate) {
        const [sy, sm, sd] = customStartDate.split('-').map(Number);
        const start = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
        if (invDate < start) return false;
      }
      if (customEndDate) {
        const [ey, em, ed] = customEndDate.split('-').map(Number);
        const end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
        if (invDate > end) return false;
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

  const filteredInvoices = invoices.filter(inv => {
    const matchesSearch = inv.customerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.invoiceNumber?.toLowerCase().includes(searchTerm.toLowerCase());

    let matchesEmployee = true;
    if (selectedEmployeeId) {
      const selectedEmp = employees.find(e => String(e._id) === String(selectedEmployeeId));
      const creatorId = typeof inv.createdBy === 'object' ? (inv.createdBy?._id || inv.createdBy?.id) : inv.createdBy;
      const invCreatorName = getInvoicedByEmployee(inv).toLowerCase().trim();
      const selectedEmpName = (selectedEmp?.name || '').toLowerCase().trim();

      matchesEmployee =
        (creatorId && String(creatorId) === String(selectedEmployeeId)) ||
        (inv.resolvedEmployeeId && String(inv.resolvedEmployeeId) === String(selectedEmployeeId)) ||
        (selectedEmpName && invCreatorName && invCreatorName !== 'staff member' && (
          invCreatorName === selectedEmpName ||
          invCreatorName.includes(selectedEmpName) ||
          selectedEmpName.includes(invCreatorName)
        ));
    }

    let matchesCompany = true;
    if (selectedCompany && selectedCompany !== 'all' && selectedCompany.id !== 'all' && selectedCompany._id !== 'all') {
      const selectedCompId = String(selectedCompany._id || selectedCompany.id || '');
      const selectedCompName = (selectedCompany.name || '').toLowerCase();

      const invCompId = String(typeof inv.companyId === 'object' ? (inv.companyId?._id || inv.companyId?.id || '') : (inv.companyId || ''));
      const invCompName = (typeof inv.companyId === 'object' ? (inv.companyId?.name || '') : '').toLowerCase();

      matchesCompany = !invCompId ||
        (selectedCompId && invCompId === selectedCompId) ||
        (invCompName && selectedCompName && invCompName === selectedCompName) ||
        (typeof inv.companyId === 'string' && selectedCompName && inv.companyId.toLowerCase() === selectedCompName);
    }

    const matchesDate = matchesDateFilter(inv);

    return matchesSearch && matchesEmployee && matchesCompany && matchesDate;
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
        `"${(getInvoicedByEmployee(inv)).replace(/"/g, '""')}"`,
        `"${products.replace(/"/g, '""')}"`
      ];
      csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Invoices_Export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const selectedEmployee = employees.find(e => e._id === selectedEmployeeId);
  const totalInvoicedAmount = filteredInvoices.reduce((acc, inv) => acc + (Number(inv.grandTotal) || 0), 0);
  const paidInvoices = filteredInvoices.filter(i => i.paymentStatus === 'paid');
  const totalPaidAmount = paidInvoices.reduce((acc, inv) => acc + (Number(inv.grandTotal) || 0), 0);
  const pendingInvoices = filteredInvoices.filter(i => i.paymentStatus === 'pending');
  const totalPendingAmount = pendingInvoices.reduce((acc, inv) => acc + (Number(inv.grandTotal) || 0), 0);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {/* PDF Generating Overlay */}
      {generatingPDF && (
        <div className="pdf-loading-overlay">
          <div className="spinner" />
          <p>Generating PDF...</p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <h1 className="text-2xl font-bold text-slate-800">All Invoices</h1>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search invoices..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:ring-primary focus:border-primary outline-none"
            />
          </div>
          <button className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 flex-shrink-0">
            <Filter size={18} />
          </button>
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            <Download size={18} /> Export CSV
          </button>
          <Link
            to="/admin/invoices/new"
            className="flex items-center gap-1.5 px-4 py-2 bg-[#DC2C2B] text-white rounded-lg hover:bg-[#B91C1C] transition-colors shadow-sm font-semibold text-sm"
          >
            <Plus size={18} /> New Invoice
          </Link>
        </div>
      </div>

      {/* Summary Cards with Dynamic Paid & Pending Totals */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass p-5 rounded-2xl border border-blue-100/80 bg-gradient-to-br from-blue-50/50 to-indigo-50/30 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Revenue</p>
            <span className="text-[11px] font-semibold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-full">
              {filteredInvoices.length} {filteredInvoices.length === 1 ? 'Invoice' : 'Invoices'}
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-800 mt-2">
            ₹{totalInvoicedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium truncate">
            {selectedEmployee ? `Created by ${selectedEmployee.name}` : 'Across all invoices'}
          </p>
        </div>

        <div className="glass p-5 rounded-2xl border border-emerald-100/80 bg-gradient-to-br from-emerald-50/50 to-green-50/30 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Amount Paid</p>
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
              {paidInvoices.length} Paid
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-emerald-600 mt-2">
            ₹{totalPaidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium truncate">
            {paidInvoices.length > 0
              ? `${((totalPaidAmount / (totalInvoicedAmount || 1)) * 100).toFixed(1)}% settled`
              : 'No settled invoices'}
          </p>
        </div>

        <div className="glass p-5 rounded-2xl border border-amber-100/80 bg-gradient-to-br from-amber-50/50 to-orange-50/30 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Amount Pending</p>
            <span className="text-[11px] font-semibold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-full">
              {pendingInvoices.length} Pending
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-amber-600 mt-2">
            ₹{totalPendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium truncate">
            {pendingInvoices.length > 0
              ? `${((totalPendingAmount / (totalInvoicedAmount || 1)) * 100).toFixed(1)}% pending approval`
              : 'All invoices settled'}
          </p>
        </div>
      </div>

      {/* Date & Employee Filter Section */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        {/* Date Filters Header & Quick Buttons */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <Calendar size={16} className="text-[#DC2C2B]" />
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Filter by Date / Period:</span>
              <span className="text-xs font-bold text-[#DC2C2B] bg-red-50 px-2.5 py-0.5 rounded-md">
                {getDateFilterLabel()}
              </span>
            </div>
            {(dateFilter !== 'all' || selectedEmployeeId || searchTerm) && (
              <button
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
                className="text-xs text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 hover:underline transition-colors"
              >
                <RotateCcw size={12} /> Reset All Filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 items-center">
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'previous_month', label: 'Previous Month' },
              { id: 'custom_date', label: 'Select Date' },
              { id: 'custom_week', label: 'Select Week' },
              { id: 'custom_month', label: 'Select Month' },
              { id: 'custom_range', label: 'Custom Range' }
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setDateFilter(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${dateFilter === item.id
                  ? 'bg-[#DC2C2B] text-white shadow-sm shadow-red-600/20'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Conditional Date Pickers */}
          {dateFilter === 'custom_date' && (
            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs font-medium text-slate-600">Choose Specific Date:</span>
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-medium bg-slate-50"
              />
              {customDate && (
                <button
                  onClick={() => setCustomDate('')}
                  className="text-xs text-slate-400 hover:text-slate-600 font-medium"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {dateFilter === 'custom_week' && (
            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs font-medium text-slate-600">Choose Specific Week:</span>
              <input
                type="week"
                value={customWeek}
                onChange={(e) => setCustomWeek(e.target.value)}
                className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-medium bg-slate-50"
              />
              {customWeek && (
                <button
                  onClick={() => setCustomWeek('')}
                  className="text-xs text-slate-400 hover:text-slate-600 font-medium"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {dateFilter === 'custom_month' && (
            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs font-medium text-slate-600">Choose Specific Month:</span>
              <input
                type="month"
                value={customMonth}
                onChange={(e) => setCustomMonth(e.target.value)}
                className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-medium bg-slate-50"
              />
              {customMonth && (
                <button
                  onClick={() => setCustomMonth('')}
                  className="text-xs text-slate-400 hover:text-slate-600 font-medium"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {dateFilter === 'custom_range' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-medium text-slate-600">From:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-medium bg-slate-50"
              />
              <span className="text-xs font-medium text-slate-600">To:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="p-1.5 px-3 text-xs border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-medium bg-slate-50"
              />
              {(customStartDate || customEndDate) && (
                <button
                  onClick={() => {
                    setCustomStartDate('');
                    setCustomEndDate('');
                  }}
                  className="text-xs text-slate-400 hover:text-slate-600 font-medium"
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>

        {/* Employee Filter Header */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2 items-center">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider mr-1">Filter by Employee:</span>
          <button
            onClick={() => setSelectedEmployeeId('')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${!selectedEmployeeId ? 'bg-[#DC2C2B] text-white shadow-sm shadow-red-600/20' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
          >
            All Employees
          </button>
          {employees.map(emp => (
            <button
              key={emp._id}
              onClick={() => setSelectedEmployeeId(emp._id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${selectedEmployeeId === emp._id ? 'bg-[#DC2C2B] text-white shadow-sm shadow-red-600/20' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
            >
              {emp.name}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-4 font-medium">Invoice No</th>
                <th className="p-4 font-medium">Customer</th>
                <th className="p-4 font-medium">Amount</th>
                <th className="p-4 font-medium">Date</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="6" className="p-12 text-center"><Loader2 size={32} className="animate-spin text-primary inline" /></td></tr>
              ) : filteredInvoices.map((inv) => (
                <tr key={inv._id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-4">
                    <button
                      onClick={() => handlePreview(inv)}
                      className="font-bold text-slate-800 hover:text-primary hover:underline text-left cursor-pointer transition-colors block"
                      title="Click to view & preview invoice"
                    >
                      {inv.invoiceNumber}
                    </button>
                    <p className="text-[10px] text-slate-500 font-normal">
                      Created by: <span className="font-bold">{getInvoicedByEmployee(inv)}</span>
                    </p>
                    {inv.companyId && (
                      <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mt-1">
                        {typeof inv.companyId === 'object' ? inv.companyId.name : inv.companyId}
                      </span>
                    )}
                  </td>
                  <td className="p-4">
                    <p className="text-sm font-semibold">{inv.customerName}</p>
                    <p className="text-xs text-slate-500">{inv.customerPhone}</p>
                  </td>
                  <td className="p-4 font-bold text-slate-800">₹{inv.grandTotal}</td>
                  <td className="p-4 text-sm text-slate-500">
                    <p className="font-medium">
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
                  <td className="p-4">
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full flex items-center w-fit ${inv.paymentStatus === 'paid' ? 'bg-green-100 text-green-700' :
                      inv.paymentStatus === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
                      }`}>
                      {inv.paymentStatus === 'paid' ? <CheckCircle size={12} className="mr-1" /> :
                        inv.paymentStatus === 'pending' ? <Clock size={12} className="mr-1" /> : <XCircle size={12} className="mr-1" />}
                      {inv.paymentStatus}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    {inv.paymentStatus === 'pending' && (
                      <>
                        <button
                          onClick={() => handleStatusUpdate(inv._id, 'paid')}
                          className="text-green-600 hover:text-green-800 p-2"
                          title="Approve / Mark Paid"
                        >
                          <CheckCircle size={18} />
                        </button>
                        <button
                          onClick={() => handleStatusUpdate(inv._id, 'cancel')}
                          className="text-red-500 hover:text-red-700 p-2"
                          title="Cancel Invoice"
                        >
                          <XCircle size={18} />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => navigate(`/admin/edit-invoice/${inv._id}`)}
                      className="text-blue-600 hover:text-blue-800 p-2"
                      title="Edit Invoice"
                    >
                      <Edit2 size={18} />
                    </button>
                    <button
                      onClick={() => handleDownload(inv)}
                      className="text-primary hover:text-blue-700 p-2"
                      title="Download PDF"
                    >
                      <Download size={18} />
                    </button>
                    <button
                      onClick={() => handlePreview(inv)}
                      className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 p-2 rounded-lg transition-colors inline-flex items-center"
                      title="View & Preview Invoice"
                    >
                      <Eye size={18} />
                    </button>
                    <button
                      onClick={() => handleDelete(inv._id)}
                      className="text-red-500 hover:text-red-700 p-2"
                      title="Delete Invoice"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && filteredInvoices.length === 0 && (
                <tr><td colSpan="6" className="p-8 text-center text-slate-500">No invoices found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Invoice Preview Modal (Actual Styled Layout) ───────────────── */}
      {showPreviewModal && selectedInvoice && (() => {
        const company = getCompanyConfig(selectedInvoice.companyId) || allCompaniesList[0] || staticCompanies.smgroups || {};
        const subtotal = selectedInvoice.subtotal || 0;
        const tax = selectedInvoice.tax || 0;
        const grandTotal = selectedInvoice.grandTotal || 0;
        const qtyLabel = selectedInvoice.qtyLabel || 'Qty';

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden border border-slate-100 flex flex-col max-h-[95vh]"
            >
              <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex justify-between items-center">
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
                    <DynamicInvoiceHeader company={company} companyPhone={selectedInvoice.companyPhone || company?.phone || ''} />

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
                      <h2 className="text-2xl font-bold tracking-widest">TAX INVOICE</h2>
                    </div>

                    <div className="grid grid-cols-2 border border-black mb-4">
                      <div className="border-r border-black">
                        <div className="bg-slate-100 p-2 font-bold border-b border-black">
                          Invoice On (Bill To):
                        </div>
                        <div className="p-2 space-y-1">
                          <p><span className="font-semibold">Name:</span> {selectedInvoice.customerName}</p>
                          <p><span className="font-semibold">Address:</span> {selectedInvoice.customerAddress || 'No Address Provided'}</p>
                          <p><span className="font-semibold">Phone:</span> {selectedInvoice.customerPhone}</p>
                          {Boolean(selectedInvoice.customerIdNumber && selectedInvoice.customerIdNumber.trim() && selectedInvoice.customerIdNumber.trim() !== '—' && selectedInvoice.customerIdNumber.trim() !== '-') && (
                            <p><span className="font-semibold">GSTIN:</span> {selectedInvoice.customerIdNumber.trim()}</p>
                          )}
                          <p><span className="font-semibold">Place Of Supply:</span> {selectedInvoice.placeOfSupply || 'Tamil Nadu'}</p>
                        </div>
                      </div>

                      <div>
                        <div className="bg-slate-100 p-2 font-bold border-b border-black">
                          Invoice Details:
                        </div>
                        <div className="grid grid-cols-2 p-2 gap-y-2">
                          <p className="font-semibold">Invoice No:</p>
                          <p>{selectedInvoice.invoiceNumber || '—'}</p>

                          <p className="font-semibold">Date:</p>
                          <p>{formatDate(selectedInvoice.invoiceDate || selectedInvoice.createdAt)}</p>

                          <p className="font-semibold">Time:</p>
                          <p>{new Date(selectedInvoice.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
                        </div>
                      </div>
                    </div>

                    {/* Approval Photo Proof */}
                    {selectedInvoice.approvalPhoto && (
                      <div className="bg-slate-50 p-2 rounded border border-slate-200 mb-4 flex flex-col items-center">
                        <span className="text-xs uppercase font-bold text-slate-400 mb-1">Approval Photo Proof:</span>
                        <img
                          src={`${import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5004'}${selectedInvoice.approvalPhoto}`}
                          alt="Approval Proof"
                          className="max-h-36 object-contain rounded border border-slate-200 cursor-pointer"
                          onClick={() => window.open(`${import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5004'}${selectedInvoice.approvalPhoto}`, '_blank')}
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
                        {selectedInvoice.items?.map((item, index) => {
                          const rate = Number(item.price !== undefined ? item.price : item.rate) || 0;
                          const qty = Number(item.qty) || 1;
                          const gstRate = Number(selectedInvoice.taxRate || item.gstPercent) || 0;
                          const total = (item.total && Number(item.total) > 0) ? Number(item.total) : (rate * qty);
                          const taxable = gstRate > 0 ? Number((total / (1 + gstRate / 100)).toFixed(2)) : total;
                          const gstAmt = Number((total - taxable).toFixed(2));

                          return (
                            <tr key={index} className="h-10">
                              <td className="border-l border-r border-black p-2 text-center">{index + 1}</td>
                              <td className="border-l border-r border-black p-2">{item.name}</td>
                              <td className="border-l border-r border-black p-2 text-center">{selectedInvoice.hsnCode || '7321'}</td>
                              <td className="border-l border-r border-black p-2 text-center">{qty}</td>
                              <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {rate.toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center whitespace-nowrap">₹ {taxable.toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center">{Number(gstRate)}%</td>
                              <td className="border-l border-r border-black p-2 text-center">{gstAmt.toFixed(2)}</td>
                              <td className="border-l border-r border-black p-2 text-center font-medium whitespace-nowrap">₹ {total.toFixed(2)}</td>
                            </tr>
                          );
                        })}
                        {Array.from({ length: Math.max(0, 8 - (selectedInvoice.items?.length || 0)) }).map((_, idx) => (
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
                                  <td className="py-0.5 align-top">{selectedInvoice.bankDetails?.accountName || company.bankDetails?.accountName || defaultBankDetails.accountName}</td>
                                </tr>
                                <tr>
                                  <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Bank Name</td>
                                  <td className="pr-2 py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">{selectedInvoice.bankDetails?.bankName || company.bankDetails?.bankName || defaultBankDetails.bankName}</td>
                                </tr>
                                <tr>
                                  <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Account Number</td>
                                  <td className="pr-2 py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">{selectedInvoice.bankDetails?.accountNumber || company.bankDetails?.accountNumber || defaultBankDetails.accountNumber}</td>
                                </tr>
                                <tr>
                                  <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">IFSC Code</td>
                                  <td className="pr-2 py-0.5 align-top">:</td>
                                  <td className="py-0.5 align-top">{selectedInvoice.bankDetails?.ifscCode || company.bankDetails?.ifscCode || defaultBankDetails.ifscCode}</td>
                                </tr>
                                {(selectedInvoice.bankDetails?.branchName || company.bankDetails?.branchName || defaultBankDetails.branchName) && (
                                  <tr>
                                    <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Branch Name</td>
                                    <td className="pr-2 py-0.5 align-top">:</td>
                                    <td className="py-0.5 align-top">{selectedInvoice.bankDetails?.branchName || company.bankDetails?.branchName || defaultBankDetails.branchName}</td>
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
                          <span>{selectedInvoice.taxableValue > 0 ? selectedInvoice.taxableValue.toFixed(2) : subtotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between p-2 border-b border-black">
                          <span className="font-semibold">GST</span>
                          <span>{tax > 0 ? (tax / 2).toFixed(2) : '0.00'}</span>
                        </div>
                        <div className="flex justify-between p-2 border-b border-black">
                          <span className="font-semibold">Total Tax</span>
                          <span>{tax > 0 ? tax.toFixed(2) : '0.00'}</span>
                        </div>
                        {selectedInvoice.discount > 0 && (
                          <div className="flex justify-between p-2 border-b border-black text-green-700 font-semibold">
                            <span>Discount</span>
                            <span>-₹ {selectedInvoice.discount.toFixed(2)}</span>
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
                  onClick={() => { setShowPreviewModal(false); setSelectedInvoice(null); }}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-100 transition-colors"
                >
                  Close
                </button>
                {selectedInvoice.paymentStatus === 'pending' && (
                  <>
                    <button
                      onClick={() => {
                        handleStatusUpdate(selectedInvoice._id, 'paid');
                        setShowPreviewModal(false);
                        setSelectedInvoice(null);
                      }}
                      className="px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition-colors flex items-center"
                    >
                      <CheckCircle size={16} className="mr-1.5" /> Approve & Pay
                    </button>
                    <button
                      onClick={() => {
                        handleStatusUpdate(selectedInvoice._id, 'cancel');
                        setShowPreviewModal(false);
                        setSelectedInvoice(null);
                      }}
                      className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 transition-colors flex items-center"
                    >
                      <XCircle size={16} className="mr-1.5" /> Cancel Invoice
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    handleDownload(selectedInvoice);
                    setShowPreviewModal(false);
                    setSelectedInvoice(null);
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
                <h2 className="text-2xl font-bold tracking-widest">TAX INVOICE</h2>
              </div>

              <div className="grid grid-cols-2 border border-black mb-4">
                <div className="border-r border-black">
                  <div className="p-2 font-bold border-b border-black" style={{ backgroundColor: '#f1f5f9' }}>
                    Invoice On (Bill To):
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
                    Invoice Details:
                  </div>
                  <div className="grid grid-cols-2 p-2 gap-y-2">
                    <p className="font-semibold">Invoice No:</p>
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

export default AdminInvoices;
