import { Fragment, useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Search, Download, Filter, FileText, CheckCircle, CheckCircle2, Clock, XCircle, Loader2, Trash2, Edit2, Calendar, RotateCcw, Plus, Eye, Upload, Truck, PackageCheck, Package, ExternalLink, ClipboardCheck, Camera } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { socket } from '../../services/socket';
import InvoiceA4Template, { buildInvoiceTemplateProps } from '../../components/InvoiceA4Template';
import ProofMediaViewerModal from '../../components/ProofMediaViewerModal';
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
  const [viewProofOrder, setViewProofOrder] = useState(null);

  const fetchFulfillmentStatuses = async () => {
    try {
      const [reqRes, courierRes] = await Promise.all([
        api.get('/commerce/my-requirements').catch(() => ({ data: { orders: [] } })),
        api.get('/commerce/couriers').catch(() => ({ data: { orders: [] } }))
      ]);
      const allOrders = [
        ...(reqRes.data?.orders || []),
        ...(courierRes.data?.orders || [])
      ];
      const map = {};
      allOrders.forEach((ord) => {
        const key = String(ord.invoiceNumber || ord.orderNumber || '').trim();
        if (!key) return;
        const stage = ord.fulfillmentStage || (ord.orderStatus === 'Delivered' ? 'Delivered' : ord.orderStatus === 'Dispatched' ? 'InTransit' : 'Requirement');
        const proofMedia = Array.isArray(ord.proofMedia) && ord.proofMedia.length > 0
          ? ord.proofMedia
          : (ord.proofStockPhoto ? [ord.proofStockPhoto] : []);
        const labelUrls = Array.isArray(ord.shippingLabelUrls) && ord.shippingLabelUrls.length > 0
          ? ord.shippingLabelUrls
          : (ord.shippingLabelUrl ? [ord.shippingLabelUrl] : []);
        const entry = {
          stage,
          order: ord,
          customerName: ord.customerName || '',
          customerPhone: ord.phone || '',
          proofUrl: proofMedia[0] || '',
          proofMedia,
          labelUrls,
          courierPartner: ord.packingDetails?.courierPartner || '',
          awbNumber: ord.packingDetails?.awbNumber || ''
        };
        map[key] = entry;
        if (ord.orderNumber && ord.orderNumber !== key) {
          map[String(ord.orderNumber).trim()] = entry;
        }
      });
      setReqStatuses(map);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchFulfillmentStatuses();
    const interval = setInterval(fetchFulfillmentStatuses, 30000);
    return () => clearInterval(interval);
  }, []);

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

  const handleRaiseRequirement = async (inv) => {
    const items = Array.isArray(inv.items) && inv.items.length > 0 ? inv.items : [];
    const firstItem = items[0] || {};
    const toastId = toast.loading(`Raising requirement for ${inv.invoiceNumber || 'invoice'}...`);
    try {
      const payload = {
        invoiceNumber: inv.invoiceNumber || inv.invoiceNo || '',
        customerName: inv.customerName || inv.customer?.name || 'Customer',
        phone: inv.customerPhone || inv.phone || inv.customer?.phone || '',
        address: inv.customerAddress || inv.address || inv.customer?.address || '',
        placeOfSupply: inv.placeOfSupply || 'Tamil Nadu',
        productName: firstItem.name || firstItem.productName || 'Order Item',
        sku: firstItem.sku || firstItem.barcode || '',
        qty: Number(firstItem.qty || firstItem.quantity || 1),
        unitPrice: Number(firstItem.rate || firstItem.price || firstItem.unitPrice || inv.grandTotal || 0),
        items: items.map((it) => ({
          productName: it.name || it.productName || 'Order Item',
          sku: it.sku || it.barcode || '',
          qty: Number(it.qty || it.quantity || 1),
          unitPrice: Number(it.rate || it.price || it.unitPrice || 0)
        }))
      };
      const res = await api.post('/commerce/orders/raise-requirement', payload);
      if (inv._id) {
        api.patch(`/invoices/${inv._id}/requirement-status`, { requirementStatus: 'Requirement' }).catch(() => {});
      }
      toast.success(res.data?.message || `Requirement raised for ${inv.invoiceNumber}!`, { id: toastId });
      await fetchFulfillmentStatuses();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to raise requirement', { id: toastId });
    }
  };

  const renderFulfillmentTracker = (inv) => {
    const info = findReqInfo(inv);
    const stage = info?.stage || inv.requirementStatus || '';
    if (!stage) return null;

    // 5 clear stages with distinct icons so anyone can read status in 1 second
    const steps = [
      { id: 'raised', label: 'Raised', Icon: ClipboardCheck, activeBg: 'bg-blue-600 text-white border-blue-600', doneBg: 'bg-blue-50 text-blue-700 border-blue-300', activeText: 'text-blue-700', line: 'bg-blue-500' },
      { id: 'proof', label: 'Proof Uploaded', Icon: Camera, activeBg: 'bg-teal-600 text-white border-teal-600', doneBg: 'bg-teal-50 text-teal-700 border-teal-300', activeText: 'text-teal-700', line: 'bg-teal-500' },
      { id: 'courier', label: 'Waiting for Courier', Icon: Package, activeBg: 'bg-amber-500 text-white border-amber-500', doneBg: 'bg-amber-50 text-amber-700 border-amber-300', activeText: 'text-amber-700', line: 'bg-amber-500' },
      { id: 'transit', label: 'In Transit', Icon: Truck, activeBg: 'bg-violet-600 text-white border-violet-600', doneBg: 'bg-violet-50 text-violet-700 border-violet-300', activeText: 'text-violet-700', line: 'bg-violet-500' },
      { id: 'delivered', label: 'Delivered', Icon: CheckCircle2, activeBg: 'bg-emerald-600 text-white border-emerald-600', doneBg: 'bg-emerald-50 text-emerald-700 border-emerald-300', activeText: 'text-emerald-700', line: 'bg-emerald-500' }
    ];

    let activeIdx = 0; // 0 = Raised (waiting for proof)
    if (stage === 'ProofUploaded' || stage === 'ReadyForPickup') activeIdx = 2; // Proof uploaded -> waiting for courier
    else if (stage === 'InTransit') activeIdx = 3;
    else if (stage === 'Delivered') activeIdx = 4;

    const proofCount = info?.proofMedia?.length || (info?.proofUrl ? 1 : 0);
    const labelUrls = (info?.labelUrls || []).map((u) => (u.startsWith('http') ? u : `${backendUrl}${u}`));

    const handleStepClick = (stepId) => {
      if (stepId === 'raised') {
        handlePreview(inv);
      } else if (stepId === 'proof') {
        if (info?.order && proofCount > 0) {
          setViewProofOrder(info.order);
        } else {
          toast('No proof photo uploaded yet');
        }
      } else if (stepId === 'courier') {
        navigate('/admin/couriers');
      } else if (stepId === 'transit') {
        if (info?.awbNumber && /^https?:\/\//i.test(info.awbNumber)) {
          window.open(info.awbNumber, '_blank');
        } else if (labelUrls[0]) {
          window.open(labelUrls[0], '_blank');
        } else {
          navigate('/admin/couriers');
        }
      } else if (stepId === 'delivered') {
        if (info?.order && proofCount > 0) {
          setViewProofOrder(info.order);
        } else {
          navigate('/admin/couriers');
        }
      }
    };

    const stripTone =
      stage === 'Delivered'
        ? 'bg-emerald-50/75 border-t border-emerald-200'
        : stage === 'InTransit'
        ? 'bg-violet-50/75 border-t border-violet-200'
        : stage === 'ProofUploaded' || stage === 'ReadyForPickup'
        ? 'bg-amber-50/70 border-t border-amber-200'
        : 'bg-blue-50/65 border-t border-blue-200';

    const stepsBar = (
      <div className="flex items-center flex-1 min-w-0 overflow-x-auto">
        {steps.map((st, idx) => {
          const StepIcon = st.Icon;
          const isCompleted = idx < activeIdx || (stage === 'Delivered' && idx === 4);
          const isCurrent = idx === activeIdx && stage !== 'Delivered';
          const isClickable = isCompleted || isCurrent;
          return (
            <Fragment key={st.id}>
              <button
                type="button"
                onClick={() => isClickable && handleStepClick(st.id)}
                disabled={!isClickable}
                title={isClickable ? `Click to view ${st.label}` : st.label}
                className={`flex items-center gap-2 shrink-0 rounded-full px-1.5 py-1 border border-transparent transition-all duration-150 ${
                  isClickable
                    ? 'cursor-pointer hover:bg-white hover:border-slate-300 hover:shadow-xs active:scale-[0.98]'
                    : 'cursor-default'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all ${
                    isCurrent
                      ? st.activeBg + ' shadow-xs'
                      : isCompleted
                      ? st.doneBg
                      : 'bg-white text-slate-400 border-slate-300'
                  }`}
                >
                  <StepIcon size={13} strokeWidth={2.4} />
                </span>
                <span
                  className={`text-xs whitespace-nowrap pr-1 ${
                    isCurrent
                      ? `font-extrabold ${st.activeText}`
                      : isCompleted
                      ? 'font-bold text-slate-900'
                      : 'font-semibold text-slate-500'
                  }`}
                >
                  {st.label}
                </span>
              </button>
              {idx < steps.length - 1 && (
                <div
                  className={`h-[2px] flex-1 min-w-[16px] max-w-[44px] mx-2 rounded-full ${
                    idx < activeIdx ? st.line : 'bg-slate-200'
                  }`}
                />
              )}
            </Fragment>
          );
        })}
      </div>
    );

    const actionChips = (
      <div className="flex items-center gap-1.5 flex-wrap justify-end">
        {proofCount > 0 && info?.order && (
          <button
            type="button"
            onClick={() => setViewProofOrder(info.order)}
            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer transition-colors"
          >
            <PackageCheck size={13} />
            <span>View Proof ({proofCount})</span>
          </button>
        )}
        {info?.courierPartner && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-violet-50 text-violet-800 border border-violet-200">
            <Truck size={12} />
            <span>{info.courierPartner}</span>
          </span>
        )}
        {info?.awbNumber && /^https?:\/\//i.test(info.awbNumber) && (
          <a
            href={info.awbNumber}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-violet-600 text-white hover:bg-violet-700 transition-colors"
          >
            <span>Track</span>
            <ExternalLink size={11} />
          </a>
        )}
        {labelUrls.map((url, idx) => (
          <a
            key={url}
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
          >
            <span>{labelUrls.length > 1 ? `Label ${idx + 1}` : 'Label'}</span>
            <ExternalLink size={11} />
          </a>
        ))}
      </div>
    );

    return { stripTone, stepsBar, actionChips };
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
    if (inv.createdBy && typeof inv.createdBy === 'object' && inv.createdBy.name && inv.createdBy.name !== 'Staff Member') {
      return inv.createdBy.name;
    }
    const creatorId = typeof inv.createdBy === 'object' ? (inv.createdBy?._id || inv.createdBy?.id) : inv.createdBy;
    if (creatorId) {
      const foundInEmployees = employees.find(e => String(e._id) === String(creatorId));
      if (foundInEmployees && foundInEmployees.name) {
        return foundInEmployees.name;
      }
    }
    if (inv.creatorName && inv.creatorName !== 'Staff Member') return inv.creatorName;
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
      <div className="flex flex-col items-end gap-1.5">
        {/* Top row: Primary actions with crisp labels */}
        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          {!stage && (
            <button
              type="button"
              onClick={() => handleRaiseRequirement(inv)}
              className="px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-900 text-white hover:bg-black cursor-pointer transition-colors shadow-xs"
              title="Raise Requirement to Inventory"
            >
              Raise Req
            </button>
          )}
          <button
            type="button"
            onClick={() => handlePreview(inv)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer transition-colors"
            title="View & Preview Invoice"
          >
            <Eye size={13} />
            <span>View</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownload(inv)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 cursor-pointer transition-colors"
            title="Download PDF"
          >
            <Download size={13} />
            <span>PDF</span>
          </button>
        </div>

        {/* Bottom row: Secondary compact icon actions */}
        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
          {(inv.paymentStatus || 'pending').toLowerCase() === 'pending' && (
            <>
              <label
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-100 transition-colors cursor-pointer"
                title="Upload Payment Proof & Mark Paid"
              >
                <Upload size={13} />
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
                    type="button"
                    onClick={() => handleStatusUpdate(inv._id, 'paid')}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                    title="Approve / Mark Paid"
                  >
                    <CheckCircle size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate(inv._id, 'cancel')}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer"
                    title="Cancel Invoice"
                  >
                    <XCircle size={13} />
                  </button>
                </>
              )}
            </>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate(`/admin/edit-invoice/${inv._id}`)}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
              title="Edit Invoice"
            >
              <Edit2 size={13} />
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleDelete(inv._id)}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer"
              title="Delete Invoice"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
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

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200/80 text-[11px] font-bold uppercase tracking-wider text-[#DC2C2B]">
            <FileText size={12} />
            <span>Billing &amp; Sales</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Invoices</h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium">
            Track tax invoices, payment status, and inventory dispatch in one place.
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
            to="/admin/create-invoice"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl transition-all shadow-sm hover:shadow-md font-extrabold text-xs"
          >
            <Plus size={16} className="text-[#DC2C2B]" />
            <span>New Invoice</span>
          </Link>
        </div>
      </div>

      {/* Summary Cards — Clickable Filter Cards (Native EMS Hierarchy) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setPaymentTypeFilter('all')}
          className={`text-left bg-white rounded-2xl p-4 border transition-all shadow-xs hover:shadow-sm flex flex-col justify-between min-w-0 cursor-pointer ${
            paymentTypeFilter === 'all'
              ? 'border-slate-400 ring-2 ring-slate-200 shadow-sm'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide truncate">Total Revenue</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
              <span>{filteredInvoices.length}</span>
              <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
            </span>
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
              ₹{totalInvoicedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] font-medium text-slate-500 mt-1.5 truncate">
              {selectedEmployee ? `Created by ${selectedEmployee.name}` : `Across ${filteredInvoices.length} invoices`}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPaymentTypeFilter('prepaid')}
          className={`text-left bg-emerald-50/40 rounded-2xl p-4 border transition-all shadow-xs hover:shadow-sm flex flex-col justify-between min-w-0 cursor-pointer ${
            paymentTypeFilter === 'prepaid'
              ? 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm'
              : 'border-emerald-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide truncate">Amount Paid</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
              <span>{paidInvoices.length}</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            </span>
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums leading-none">
              ₹{totalPaidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] font-medium text-emerald-700/80 mt-1.5 truncate">
              {paidInvoices.length > 0
                ? `${((totalPaidAmount / (totalInvoicedAmount || 1)) * 100).toFixed(1)}% settled`
                : 'No settled invoices'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPaymentTypeFilter('unpaid')}
          className={`text-left bg-amber-50/40 rounded-2xl p-4 border transition-all shadow-xs hover:shadow-sm flex flex-col justify-between min-w-0 cursor-pointer ${
            paymentTypeFilter === 'unpaid'
              ? 'border-amber-400 ring-2 ring-amber-100 shadow-sm'
              : 'border-amber-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wide truncate">Amount Pending</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700">
              <span>{pendingInvoices.length}</span>
              <span className={`w-2 h-2 rounded-full bg-amber-500 shrink-0 ${pendingInvoices.length > 0 ? 'animate-pulse' : ''}`} />
            </span>
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-amber-700 tabular-nums leading-none">
              ₹{totalPendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <p className="text-[11px] font-medium text-amber-700/80 mt-1.5 truncate">
              {pendingInvoices.length > 0
                ? `${((totalPendingAmount / (totalInvoicedAmount || 1)) * 100).toFixed(1)}% pending approval`
                : 'All invoices settled'}
            </p>
          </div>
        </button>
      </div>

      {/* Period Tabs + Search & Dropdown Filters (Compact EMS Bar) */}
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

          {(dateFilter !== 'all' || selectedEmployeeId || searchTerm || paymentTypeFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setDateFilter('all');
                setSelectedEmployeeId('');
                setPaymentTypeFilter('all');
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="sm:col-span-2 relative">
            <Search size={15} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search invoice #, customer, phone, state, or item..."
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
          <select
            value={paymentTypeFilter}
            onChange={(e) => setPaymentTypeFilter(e.target.value)}
            className="input-saas w-full text-sm py-2 font-medium"
          >
            <option value="all">All Payments</option>
            <option value="prepaid">Prepaid (Paid)</option>
            <option value="cod">COD</option>
            <option value="unpaid">Unpaid (Pending)</option>
            <option value="gst">GST Bill</option>
            <option value="non_gst">Non-GST Bill</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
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
              {(() => {
                const t = renderFulfillmentTracker(inv);
                if (!t) return null;
                return (
                  <div className={`${t.stripTone} -mx-4 -mb-4 mt-2 px-4 py-3 space-y-2`}>
                    {t.stepsBar}
                    {t.actionChips}
                  </div>
                );
              })()}
            </div>
          ))}
        </div>

        {/* Desktop Clean Card-Per-Invoice View (>= md) */}
        <div className="hidden md:block bg-slate-100/75 p-4 space-y-3.5">
          {/* Subtle Column Header Strip */}
          {!loading && filteredInvoices.length > 0 && (
            <div className="flex items-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <div className="flex-1 min-w-0 px-5 grid grid-cols-12 items-center gap-3">
                <div className="col-span-3">Invoice</div>
                <div className="col-span-3">Customer</div>
                <div className="col-span-3">Amount</div>
                <div className="col-span-3">Date &amp; Status</div>
              </div>
              <div className="w-[320px] shrink-0 px-4 text-right">Actions</div>
            </div>
          )}

          {loading ? (
            <div className="bg-white rounded-xl border border-slate-300 p-12 text-center shadow-sm">
              <Loader2 size={32} className="animate-spin text-slate-500 inline" />
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-300 p-10 text-center text-slate-500 text-sm font-medium shadow-sm">
              No invoices found.
            </div>
          ) : filteredInvoices.map((inv) => {
            const tracker = renderFulfillmentTracker(inv);

            return (
              <div
                key={inv._id}
                className="bg-white rounded-xl border-[1.5px] border-slate-300 shadow-sm hover:border-slate-400 hover:shadow transition-all overflow-hidden flex items-stretch"
              >
                {/* LEFT COLUMN: Invoice Details + Bottom Fulfillment Steps */}
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="px-5 py-4 grid grid-cols-12 items-center gap-3 flex-1">
                    {/* Col 1: Invoice No + Creator + Company */}
                    <div className="col-span-3 min-w-0">
                      <button
                        onClick={() => handlePreview(inv)}
                        className="font-black text-slate-900 hover:text-[#DC2C2B] hover:underline text-left cursor-pointer transition-colors text-[15px] block"
                        title="Click to preview invoice"
                      >
                        {inv.invoiceNumber}
                      </button>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        By <span className="font-semibold text-slate-700">{getInvoicedByEmployee(inv)}</span>
                      </p>
                      {inv.companyId && (
                        <span className="inline-block text-[10.5px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 mt-1 truncate max-w-full">
                          {typeof inv.companyId === 'object' ? inv.companyId.name : inv.companyId}
                        </span>
                      )}
                    </div>

                    {/* Col 2: Customer */}
                    <div className="col-span-3 min-w-0">
                      <p className="text-[15px] font-bold text-slate-900 truncate">{inv.customerName}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{inv.customerPhone}</p>
                    </div>

                    {/* Col 3: Amount */}
                    <div className="col-span-3 min-w-0">
                      <div className="text-[15px] font-black text-slate-900 tabular-nums">₹{inv.grandTotal}</div>
                      {(Number(inv.advanceAmount || 0) > 0 || Number(inv.codAmount || 0) > 0) && (
                        <div className="text-xs font-semibold text-amber-700 mt-0.5 truncate">
                          Adv: ₹{inv.advanceAmount || 0} · COD: ₹{inv.codAmount || 0}
                        </div>
                      )}
                    </div>

                    {/* Col 4: Date + Payment Status */}
                    <div className="col-span-3 min-w-0 space-y-1.5">
                      <p className="text-xs font-medium text-slate-500 leading-tight">
                        {new Date(inv.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true
                        })}
                      </p>
                      <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full inline-flex items-center capitalize ${
                        inv.paymentStatus === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : inv.paymentStatus === 'pending'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {inv.paymentStatus === 'paid' ? <CheckCircle size={12} className="mr-1" /> :
                         inv.paymentStatus === 'pending' ? <Clock size={12} className="mr-1" /> : <XCircle size={12} className="mr-1" />}
                        {inv.paymentStatus}
                      </span>
                    </div>
                  </div>

                  {tracker && (
                    <div className={`${tracker.stripTone} h-[56px] px-5 flex items-center`}>
                      {tracker.stepsBar}
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: Single straight full-height vertical line from TOP to BOTTOM */}
                <div className="w-[320px] shrink-0 border-l-[1.5px] border-slate-400 flex flex-col justify-between">
                  <div className="px-4 py-4 flex items-center justify-end flex-1">
                    {renderInvoiceActions(inv)}
                  </div>
                  {tracker && (
                    <div className={`${tracker.stripTone} h-[56px] px-4 flex items-center justify-end`}>
                      {tracker.actionChips}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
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
                  className="px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-sm font-bold shadow-sm transition-colors flex items-center cursor-pointer"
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
      <ProofMediaViewerModal
        order={viewProofOrder}
        isOpen={Boolean(viewProofOrder)}
        onClose={() => setViewProofOrder(null)}
        backendBase={backendUrl}
      />
    </motion.div>
  );
};

export default AdminInvoices;

