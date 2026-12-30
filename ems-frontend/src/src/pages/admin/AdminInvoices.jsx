import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Search, Download, Filter, FileText, CheckCircle, Clock, XCircle, Loader2, Trash2, Edit2, Calendar, RotateCcw, Plus, Eye, Upload, Truck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { socket } from '../../services/socket';
import InvoiceA4Template, { buildInvoiceTemplateProps } from '../../components/InvoiceA4Template';
import { companies as staticCompanies } from '../../data/companyConfig';
import { useCompany } from '../../store/CompanyContext';
import useAuthStore from '../../store/authStore';

const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '') || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5006' : 'https://api.thesmgroups.com');

const AdminInvoices = () => {
  const navigate = useNavigate();
  const { selectedCompany, companies: contextCompanies } = useCompany();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('all'); // 'all' | 'prepaid' | 'cod' | 'unpaid'
  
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
      const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setInvoices(list.filter((d) => (d.type || 'invoice') !== 'quotation'));
    } catch {
      toast.error('Failed to load invoices');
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

  const { user } = useAuthStore();
  const isAdmin = user?.role?.toLowerCase() === 'admin';
  const [reqStatuses, setReqStatuses] = useState({});

  const findReqInfo = (inv, statusMap = reqStatuses) => {
    if (!inv || !statusMap) return null;
    const invNo = String(inv.invoiceNumber || inv.invoiceNo || '').trim();
    if (invNo && statusMap[invNo]) return statusMap[invNo];
    const upperNo = invNo.toUpperCase();
    const byKey = Object.entries(statusMap).find(([k]) => String(k).trim().toUpperCase() === upperNo);
    if (byKey) return byKey[1];

    const invPhone = String(inv.customerPhone || '').replace(/\D/g, '').slice(-10);
    const invName = String(inv.customerName || '').trim().toLowerCase();
    if (invPhone && invName) {
      const byCust = Object.values(statusMap).find((info) => {
        const p = String(info?.customerPhone || '').replace(/\D/g, '').slice(-10);
        const n = String(info?.customerName || '').trim().toLowerCase();
        return p === invPhone && n === invName;
      });
      if (byCust) return byCust;
    }
    return null;
  };

  useEffect(() => {
    const onMsg = (e) => {
      if (e?.data?.type === 'REQUIREMENT_STATUS_MAP' && e.data.statuses) {
        setReqStatuses(e.data.statuses);
        setInvoices(prev => prev.map(item => {
          const remoteStage = findReqInfo(item, e.data.statuses)?.stage || '';
          if (remoteStage && remoteStage !== (item.requirementStatus || '')) {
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
    const creatorId = typeof inv.createdBy === 'object' ? (inv.createdBy?._id || inv.createdBy?.id) : inv.createdBy;
    if (creatorId) {
      const foundInEmployees = employees.find(e => String(e._id) === String(creatorId));
      if (foundInEmployees && foundInEmployees.name) {
        return foundInEmployees.name;
      }
    }
    if (inv.employeeName) return inv.employeeName;
    if (inv.staffName) return inv.staffName;
    if (inv.createdByName) return inv.createdByName;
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
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch = !q || (
      (inv.invoiceNumber || '').toLowerCase().includes(q) ||
      (inv.customerName || '').toLowerCase().includes(q) ||
      (inv.customerPhone || '').toLowerCase().includes(q) ||
      (inv.placeOfSupply || '').toLowerCase().includes(q) ||
      (inv.customerAddress || '').toLowerCase().includes(q) ||
      (inv.courierName || '').toLowerCase().includes(q) ||
      (inv.trackingId || '').toLowerCase().includes(q) ||
      (Array.isArray(inv.items) && inv.items.some(item => (item.name || '').toLowerCase().includes(q)))
    );
    
    let matchesEmployee = true;
    if (selectedEmployeeId) {
      const creatorId = typeof inv.createdBy === 'object' ? (inv.createdBy?._id || inv.createdBy?.id) : inv.createdBy;
      matchesEmployee = creatorId && String(creatorId) === String(selectedEmployeeId);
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
    
    let matchesPaymentType = true;
    if (paymentTypeFilter === 'prepaid') {
      matchesPaymentType = (inv.paymentStatus || '').toLowerCase() === 'paid';
    } else if (paymentTypeFilter === 'cod') {
      matchesPaymentType = Number(inv.codAmount || 0) > 0;
    } else if (paymentTypeFilter === 'unpaid') {
      matchesPaymentType = (inv.paymentStatus || 'pending').toLowerCase() === 'pending';
    } else if (paymentTypeFilter === 'gst') {
      matchesPaymentType = Number(inv.tax || 0) > 0 || Number(inv.taxRate || 0) > 0;
    } else if (paymentTypeFilter === 'non_gst') {
      matchesPaymentType = Number(inv.tax || 0) <= 0 && Number(inv.taxRate || 0) <= 0;
    }

    return matchesSearch && matchesEmployee && matchesCompany && matchesDate && matchesPaymentType;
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

  const renderInvoiceActions = (inv) => {
    const reqInfo = findReqInfo(inv, reqStatuses);
    const stage = reqInfo?.stage || inv.requirementStatus || '';
    const proofUrl = reqInfo?.proofStockPhoto || reqInfo?.shippingLabelUrl || reqInfo?.proofPhoto || inv.approvalPhoto || '';

    return (
      <>
        {(inv.paymentStatus || 'pending').toLowerCase() === 'pending' && (
          <>
            <label
              className="inline-flex items-center justify-center text-emerald-600 hover:text-emerald-800 p-2 cursor-pointer"
              title="Upload Payment Proof & Mark Paid"
            >
              <Upload size={17} />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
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
                    toast.success(`${inv.invoiceNumber} marked as Paid with proof!`, { id: toastId });
                  } catch (err) {
                    toast.error(err.response?.data?.message || 'Failed to upload proof & mark as Paid', { id: toastId });
                  }
                }}
              />
            </label>
            {isAdmin && (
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
          </>
        )}
        {isAdmin && (
          <button
            onClick={() => navigate(`/admin/edit-invoice/${inv._id}`)}
            className="text-blue-600 hover:text-blue-800 p-2"
            title="Edit Invoice"
          >
            <Edit2 size={18} />
          </button>
        )}
        {stage ? (
          <button
            type="button"
            onClick={() => {
              if (proofUrl) {
                const fullUrl = proofUrl.startsWith('http') || proofUrl.startsWith('data:')
                  ? proofUrl
                  : `${backendUrl}${proofUrl}`;
                window.open(fullUrl, '_blank');
              } else {
                handlePreview(inv);
              }
            }}
            title={proofUrl ? 'Click to view attached proof' : 'Click to view invoice details'}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md mr-1 cursor-pointer transition-opacity hover:opacity-90 ${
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
        ) : (
          <button
            type="button"
            onClick={() => handleRaiseRequirement(inv)}
            className="px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-700 mr-1 cursor-pointer"
            title="Raise Requirement to Inventory"
          >
            Raise Req
          </button>
        )}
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
        {isAdmin && (
          <button
            onClick={() => handleDelete(inv._id)}
            className="text-red-500 hover:text-red-700 p-2"
            title="Delete Invoice"
          >
            <Trash2 size={18} />
          </button>
        )}
      </>
    );
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 min-w-0 max-w-full">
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
            <select
              value={paymentTypeFilter}
              onChange={(e) => setPaymentTypeFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 bg-white outline-none"
            >
              <option value="all">All Payments</option>
              <option value="prepaid">Prepaid (Paid)</option>
              <option value="cod">COD</option>
              <option value="unpaid">Unpaid (Pending)</option>
              <option value="gst">GST Bill</option>
              <option value="non_gst">Non-GST Bill</option>
            </select>
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search by Invoice #, customer, phone, state, address, stove..." 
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
            to="/admin/create-invoice"
            className="flex items-center gap-1.5 px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 transition-colors shadow-sm font-semibold text-sm"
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
              <Calendar size={16} className="text-primary" />
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Filter by Date / Period:</span>
              <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-md">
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
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  dateFilter === item.id
                    ? 'bg-primary text-white shadow-sm shadow-primary/20'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              !selectedEmployeeId ? 'bg-primary text-white shadow-sm shadow-primary/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Employees
          </button>
          {employees.map(emp => (
            <button
              key={emp._id}
              onClick={() => setSelectedEmployeeId(emp._id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                selectedEmployeeId === emp._id ? 'bg-primary text-white shadow-sm shadow-primary/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {emp.name}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-10 text-center"><Loader2 size={28} className="animate-spin text-primary inline" /></div>
          ) : filteredInvoices.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">No invoices found.</div>
          ) : filteredInvoices.map((inv) => (
            <div key={inv._id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <button
                    onClick={() => handlePreview(inv)}
                    className="font-bold text-slate-800 hover:text-primary hover:underline text-left cursor-pointer text-base"
                  >
                    {inv.invoiceNumber}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    Created by: <span className="font-semibold text-slate-700">{getInvoicedByEmployee(inv)}</span>
                  </p>
                  {inv.companyId && (
                    <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mt-1">
                      {typeof inv.companyId === 'object' ? inv.companyId.name : inv.companyId}
                    </span>
                  )}
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="font-bold text-slate-800 text-base">₹{inv.grandTotal}</div>
                  {(Number(inv.advanceAmount || 0) > 0 || Number(inv.codAmount || 0) > 0) && (
                    <div className="text-[10px] font-semibold text-amber-700">
                      Adv: ₹{inv.advanceAmount || 0} | COD: ₹{inv.codAmount || 0}
                    </div>
                  )}
                  <span className={`mt-1 px-2 py-0.5 text-[11px] font-semibold rounded-full inline-flex items-center ${
                    inv.paymentStatus === 'paid' ? 'bg-green-100 text-green-700' :
                    inv.paymentStatus === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
                  }`}>
                    {inv.paymentStatus === 'paid' ? <CheckCircle size={11} className="mr-1" /> :
                     inv.paymentStatus === 'pending' ? <Clock size={11} className="mr-1" /> : <XCircle size={11} className="mr-1" />}
                    {inv.paymentStatus}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{inv.customerName}</p>
                  <p className="text-slate-500">{inv.customerPhone}</p>
                </div>
                <div className="text-right text-[11px] text-slate-500 flex-shrink-0">
                  {new Date(inv.createdAt).toLocaleString('en-IN', {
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
                {renderInvoiceActions(inv)}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[780px] text-left">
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
                  <td className="p-4 font-bold text-slate-800">
                    <div>₹{inv.grandTotal}</div>
                    {(Number(inv.advanceAmount || 0) > 0 || Number(inv.codAmount || 0) > 0) && (
                      <div className="text-[10px] font-semibold text-amber-700 mt-0.5">
                        Adv: ₹{inv.advanceAmount || 0} | COD: ₹{inv.codAmount || 0}
                      </div>
                    )}
                  </td>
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
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full flex items-center w-fit ${
                      inv.paymentStatus === 'paid' ? 'bg-green-100 text-green-700' : 
                      inv.paymentStatus === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {inv.paymentStatus === 'paid' ? <CheckCircle size={12} className="mr-1"/> : 
                       inv.paymentStatus === 'pending' ? <Clock size={12} className="mr-1"/> : <XCircle size={12} className="mr-1"/>}
                      {inv.paymentStatus}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    {renderInvoiceActions(inv)}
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

      {/* ── Invoice Preview Modal (Exact Unified Layout) ───────────────── */}
      {showPreviewModal && selectedInvoice && (() => {
        const company = getCompanyConfig(selectedInvoice.companyId) || allCompaniesList[0] || staticCompanies.smgroups || {};
        const templateProps = buildInvoiceTemplateProps(selectedInvoice, company);

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden border border-slate-100 flex flex-col max-h-[95vh]"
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

              {/* Modal Body with viewport fit scaling */}
              <div className="p-3 sm:p-4 overflow-y-auto flex-1 flex flex-col items-center bg-slate-100" ref={modalPreviewWrapperRef}>
                {selectedInvoice.approvalPhoto && (
                  <div className="w-full max-w-[794px] bg-white p-2.5 rounded-lg border border-slate-200 mb-3 flex flex-col items-center shadow-xs">
                    <span className="text-[11px] uppercase font-bold text-slate-500 mb-1.5">Approval Photo Proof</span>
                    <img
                      src={`${backendUrl}${selectedInvoice.approvalPhoto}`}
                      alt="Approval Proof"
                      className="max-h-36 object-contain rounded border border-slate-200 cursor-pointer"
                      onClick={() => window.open(`${backendUrl}${selectedInvoice.approvalPhoto}`, '_blank')}
                    />
                  </div>
                )}
                <InvoiceA4Template
                  {...templateProps}
                  scale={modalScale}
                />
              </div>

              <div className="bg-slate-50 px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-100 flex flex-wrap justify-end gap-2">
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
};

export default AdminInvoices;

