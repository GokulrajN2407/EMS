import React, { useState, useEffect, useContext, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import LeadStatusBadge from '../components/LeadStatusBadge';
import FollowUpBadge from '../components/FollowUpBadge';
import LeadModal from '../components/LeadModal';
import LeadDetailsModal from '../components/LeadDetailsModal';
import LeadHistoryModal from '../components/LeadHistoryModal';
import StoveMediaManagerModal from '../components/StoveMediaManagerModal';
import PaymentQrModal from '../components/PaymentQrModal';
import QuickStockModal, { HighStockStrip } from '../components/QuickStockModal';
import ForwardLeadModal from '../components/ForwardLeadModal';
import { exportToExcel } from '../utils/excelExport';
import { findStoveProduct } from '../constants/stoveProducts';
import { formatPhoneNumber } from '../utils/phoneUtils';
import { generateStoveWhatsAppUrl, copyImageToClipboard, triggerMediaDownload, shareStoveToWhatsApp, getLeadBillUrl, getLeadPaymentProofUrl } from '../utils/stoveMediaUtils';
import { 
  Target, 
  Plus, 
  Search, 
  Filter, 
  Phone, 
  PhoneCall, 
  MapPin, 
  ShoppingBag, 
  Flame, 
  Calendar, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  Sparkles, 
  TrendingUp, 
  MessageSquare, 
  Edit, 
  Trash2, 
  Copy, 
  Check, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown,
  ChevronUp,
  RefreshCw,
  X,
  FileSpreadsheet,
  Users,
  Award,
  BarChart3,
  Download,
  Upload,
  QrCode,
  AlertCircle,
  Send,
  Image as ImageIcon,
  Loader2,
  Truck,
  FileText,
  ExternalLink,
  ArrowRightLeft,
  Package
} from 'lucide-react';

const PURCHASE_PURPOSES = [
  'Home / Personal Use',
  'Hotel / Restaurant',
  'Catering',
  'Commercial Use',
  'Reselling / Dealer',
  'Other'
];

const LEAD_STATUSES = [
  'New Lead',
  'Direct Visit',
  'Call Not Attended',
  'Interested',
  'Follow-up Required',
  'Converted',
  'Delivered',
  'Not Interested'
];

const AdminMarketingLeads = () => {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  // Leads & Stats state
  const [leads, setLeads] = useState([]);
  const [stats, setStats] = useState({
    totalLeads: 0,
    newLeads: 0,
    contactedLeads: 0,
    interestedLeads: 0,
    followUpRequiredLeads: 0,
    convertedLeads: 0,
    notInterestedLeads: 0,
    conversionRate: 0,
    overdueFollowUps: 0,
    todayFollowUps: 0,
    upcomingFollowUps: 0,
    employeePerformance: []
  });

  const [marketingEmployees, setMarketingEmployees] = useState([]);
  const [allStoves, setAllStoves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);

  // Filters state
  const [search, setSearch] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState('all');
  const [showDetailedMetrics, setShowDetailedMetrics] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPurpose, setSelectedPurpose] = useState('all');
  const [stoveModelFilter, setStoveModelFilter] = useState('');
  const [followUpFilter, setFollowUpFilter] = useState('all'); // 'all', 'overdue', 'today', 'upcoming'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Pagination state
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Modal controls
  const [forwardingLead, setForwardingLead] = useState(null);
  const [pendingForwardRequests, setPendingForwardRequests] = useState([]);
  const [reviewingForwardId, setReviewingForwardId] = useState(null);
  const [copiedOfficeMap, setCopiedOfficeMap] = useState(false);

  const handleCopyOfficeMap = async () => {
    try {
      await navigator.clipboard.writeText('https://maps.app.goo.gl/NxP117QnMtWrWHtS8');
      setCopiedOfficeMap(true);
      setTimeout(() => setCopiedOfficeMap(false), 2000);
    } catch {
      // ignore
    }
  };
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [selectedLeadIdForDetails, setSelectedLeadIdForDetails] = useState(null);
  const [historyLead, setHistoryLead] = useState(null);
  const [expandedStoves, setExpandedStoves] = useState({});
  const [isPaymentQrOpen, setIsPaymentQrOpen] = useState(false);
  const [isQuickStockOpen, setIsQuickStockOpen] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState([]);
  const [selectingAllMatching, setSelectingAllMatching] = useState(false);
  const [isBulkForwardOpen, setIsBulkForwardOpen] = useState(false);
  const [bulkTargetEmpIds, setBulkTargetEmpIds] = useState([]);
  const [bulkForwardShuffle, setBulkForwardShuffle] = useState(true);
  const [isBulkForwarding, setIsBulkForwarding] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [isStoveMediaModalOpen, setIsStoveMediaModalOpen] = useState(false);
  const [selectedStoveIdForMedia, setSelectedStoveIdForMedia] = useState(null);

  // Bulk Excel Import & Assign state
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [bulkNumbers, setBulkNumbers] = useState([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkSelectedEmployees, setBulkSelectedEmployees] = useState([]);
  const [bulkShuffle, setBulkShuffle] = useState(true);
  const [bulkPriority, setBulkPriority] = useState('Medium');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkDuplicateCount, setBulkDuplicateCount] = useState(0);
  const [bulkCheckingDuplicates, setBulkCheckingDuplicates] = useState(false);
  const [isDraggingBulkFile, setIsDraggingBulkFile] = useState(false);

  // Daily Calling Number Logs state
  const [isCallingLogsOpen, setIsCallingLogsOpen] = useState(false);
  const [callingLogDate, setCallingLogDate] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()));
  const [callingLogs, setCallingLogs] = useState([]);
  const [loadingCallingLogs, setLoadingCallingLogs] = useState(false);

  const fetchCallingLogs = async (dateVal) => {
    try {
      setLoadingCallingLogs(true);
      const res = await API.get('/leads/calling-number/logs', { params: { date: dateVal } });
      setCallingLogs(res.data?.logs || []);
    } catch (err) {
      console.error('Failed to fetch calling number logs:', err);
    } finally {
      setLoadingCallingLogs(false);
    }
  };

  const processBulkExcelFile = async (file) => {
    if (!file) return;
    setBulkFileName(file.name);
    setBulkResult(null);
    setBulkDuplicateCount(0);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const seen = new Set();
      const extracted = [];

      const extractPhone = (val) => {
        const digits = String(val || '').replace(/\D/g, '');
        let norm = digits;
        if (norm.length === 12 && norm.startsWith('91')) norm = norm.slice(2);
        else if (norm.length === 11 && norm.startsWith('0')) norm = norm.slice(1);
        return (norm.length === 10 && /^[6-9]\d{9}$/.test(norm)) ? norm : '';
      };

      workbook.SheetNames.forEach((sheetName) => {
        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });
        if (!rows.length) return;

        // Detect optional header row
        const firstRow = rows[0].map(c => String(c || '').trim().toLowerCase());
        const phoneIdx = firstRow.findIndex(h => h.includes('phone') || h.includes('mobile') || h.includes('number'));
        const nameIdx = firstRow.findIndex(h => h.includes('name') || h.includes('customer'));
        const locIdx = firstRow.findIndex(h => h.includes('location') || h.includes('city') || h.includes('place') || h.includes('address'));
        const hasHeader = phoneIdx !== -1 || nameIdx !== -1 || locIdx !== -1;

        const startRow = hasHeader ? 1 : 0;
        for (let r = startRow; r < rows.length; r++) {
          const row = rows[r];
          if (!Array.isArray(row)) continue;

          let phone = phoneIdx !== -1 ? extractPhone(row[phoneIdx]) : '';
          if (!phone) {
            for (const cell of row) {
              phone = extractPhone(cell);
              if (phone) break;
            }
          }
          if (!phone || seen.has(phone)) continue;
          seen.add(phone);

          const customerName = nameIdx !== -1 ? String(row[nameIdx] || '').trim() : '';
          const customerLocation = locIdx !== -1 ? String(row[locIdx] || '').trim() : '';
          extracted.push({ phoneNumber: phone, customerName, customerLocation });
        }
      });

      // Immediately check which numbers are already uploaded in EMS and block duplicates
      setBulkCheckingDuplicates(true);
      try {
        const dupRes = await API.post('/leads/bulk-check-duplicates', {
          phoneNumbers: extracted.map(i => i.phoneNumber)
        });
        const existingSet = new Set(dupRes.data?.existingPhones || []);
        const newOnly = extracted.filter(i => !existingSet.has(i.phoneNumber));
        setBulkDuplicateCount(extracted.length - newOnly.length);
        setBulkNumbers(newOnly);
      } catch {
        setBulkNumbers(extracted);
      } finally {
        setBulkCheckingDuplicates(false);
      }
    } catch (err) {
      console.error('Excel parse error:', err);
      alert('Failed to read Excel file. Please upload a valid .xlsx, .xls, or .csv file.');
    }
  };

  const handleBulkFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) processBulkExcelFile(file);
    e.target.value = '';
  };

  const handleBulkFileDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingBulkFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) processBulkExcelFile(file);
  };

  const handleDownloadSampleExcel = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Phone Number', 'Customer Name', 'Location'],
      ['9876543210', 'Karthik', 'Salem'],
      ['9123456789', '', 'Chennai'],
      ['9988776655', '', '']
    ]);
    ws['!cols'] = [{ wch: 16 }, { wch: 22 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leads');
    XLSX.writeFile(wb, 'Lead_Numbers_Template.xlsx');
  };

  const handleBulkAssignSubmit = async () => {
    if (bulkNumbers.length === 0 || bulkSelectedEmployees.length === 0) return;
    try {
      setBulkSubmitting(true);
      const res = await API.post('/leads/bulk-assign', {
        leads: bulkNumbers,
        employeeIds: bulkSelectedEmployees,
        shuffle: bulkShuffle,
        priority: bulkPriority
      });
      setBulkResult(res.data);
      fetchStats();
      fetchLeads();
      toast.success(res.data?.message || 'Leads assigned successfully!');
      setIsBulkImportOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign leads.');
    } finally {
      setBulkSubmitting(false);
    }
  };

  // Clipboard copy state
  const [copiedId, setCopiedId] = useState(null);

  // Load marketing employees list (excluding Dhanush TSMG006)
  const fetchMarketingEmployees = useCallback(async () => {
    try {
      const res = await API.get('/leads/marketing-employees');
      const list = (res.data || []).filter(e => e.employeeId !== 'TSMG006');
      setMarketingEmployees(list);
    } catch (err) {
      console.error('Failed to load marketing employees', err);
    }
  }, []);

  // Fetch Stats & Employee Performance Breakdown (excluding Dhanush TSMG006)
  const fetchStats = useCallback(async () => {
    try {
      const params = {
        employeeId: selectedEmployee !== 'all' ? selectedEmployee : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined
      };
      const res = await API.get('/leads/stats', { params });
      const data = res.data || {};
      if (Array.isArray(data.employeePerformance)) {
        data.employeePerformance = data.employeePerformance.filter(
          e => e.staffId !== 'TSMG006' && e.employeeId !== 'TSMG006'
        );
      }
      setStats(data);
    } catch (err) {
      console.error('Fetch Stats Error:', err);
    }
  }, [selectedEmployee, startDate, endDate]);

  // Fetch Leads List
  const fetchLeads = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);

      const params = {
        page,
        limit: 20,
        search: search.trim() || undefined,
        employeeId: selectedEmployee !== 'all' ? selectedEmployee : undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        purchasePurpose: selectedPurpose !== 'all' ? selectedPurpose : undefined,
        stoveModel: stoveModelFilter.trim() || undefined,
        followUpFilter: followUpFilter !== 'all' ? followUpFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      };

      const res = await API.get('/leads', { params });
      setLeads(res.data.leads || []);
      setTotalPages(res.data.pagination?.pages || 1);
      setTotalRecords(res.data.pagination?.total || 0);
    } catch (err) {
      console.error('Fetch Leads Error:', err);
      setError(err.response?.data?.message || 'Failed to load marketing leads.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, search, selectedEmployee, selectedStatus, selectedPurpose, stoveModelFilter, followUpFilter, startDate, endDate]);

  const handleSelectAllMatching = async () => {
    try {
      setSelectingAllMatching(true);
      const params = {
        idsOnly: true,
        search: search.trim() || undefined,
        employeeId: selectedEmployee !== 'all' ? selectedEmployee : undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        purchasePurpose: selectedPurpose !== 'all' ? selectedPurpose : undefined,
        stoveModel: stoveModelFilter.trim() || undefined,
        followUpFilter: followUpFilter !== 'all' ? followUpFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined
      };
      const res = await API.get('/leads', { params });
      const ids = res.data?.ids || [];
      setSelectedLeadIds(ids);
    } catch (err) {
      console.error('Select All Matching Error:', err);
      alert(err.response?.data?.message || 'Failed to select all matching leads.');
    } finally {
      setSelectingAllMatching(false);
    }
  };

  useEffect(() => {
    fetchMarketingEmployees();
    API.get('/stoves')
      .then(res => setAllStoves(res.data?.stoves || []))
      .catch(err => console.error('Failed to load stoves', err));
  }, [fetchMarketingEmployees]);

  const getLiveStove = useCallback((modelNameOrCode) => {
    if (!modelNameOrCode) return null;
    const clean = String(modelNameOrCode).trim().toLowerCase();
    return allStoves.find(s => 
      s.modelCode?.toLowerCase() === clean ||
      s.productId?.toLowerCase() === clean ||
      s.shortName?.toLowerCase() === clean ||
      s.name?.toLowerCase().includes(clean)
    ) || findStoveProduct(modelNameOrCode);
  }, [allStoves]);

  const fetchPendingForwards = useCallback(async () => {
    try {
      const res = await API.get('/leads/forward-requests', { headers: { 'x-skip-cache': 'true' } });
      setPendingForwardRequests(Array.isArray(res.data?.requests) ? res.data.requests : []);
    } catch {
      // silent
    }
  }, []);

  const handleReviewForward = async (leadId, action) => {
    setReviewingForwardId(leadId);
    try {
      await API.post(`/leads/${leadId}/forward/review`, { action });
      fetchPendingForwards();
      fetchLeads();
      fetchStats();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to review forward request');
    } finally {
      setReviewingForwardId(null);
    }
  };

  useEffect(() => {
    fetchStats();
    fetchLeads();
    fetchPendingForwards();
  }, [fetchStats, fetchLeads, fetchPendingForwards]);

  // Reset all filters
  const handleResetFilters = () => {
    setSearch('');
    setSelectedEmployee('all');
    setSelectedStatus('all');
    setSelectedPurpose('all');
    setStoveModelFilter('');
    setFollowUpFilter('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const handleCopyPhone = (phone, id) => {
    navigator.clipboard.writeText(phone);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDeleteLead = async (leadId, customerName) => {
    if (!window.confirm(`Are you sure you want to permanently delete lead for "${customerName}"?\nThis will remove all associated interaction history.`)) {
      return;
    }

    try {
      setDeletingId(leadId);
      await API.delete(`/leads/${leadId}`);
      fetchStats();
      fetchLeads();
    } catch (err) {
      console.error('Delete Lead Error:', err);
      alert(err.response?.data?.message || 'Failed to delete lead.');
    } finally {
      setDeletingId(null);
    }
  };

  // Excel Export Handler
  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const params = {
        limit: 'all',
        search: search.trim() || undefined,
        employeeId: selectedEmployee !== 'all' ? selectedEmployee : undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        purchasePurpose: selectedPurpose !== 'all' ? selectedPurpose : undefined,
        stoveModel: stoveModelFilter.trim() || undefined,
        followUpFilter: followUpFilter !== 'all' ? followUpFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      };

      const res = await API.get('/leads', { params });
      const exportList = res.data.leads || [];

      if (exportList.length === 0) {
        alert('No leads available to export for the current filters.');
        return;
      }

      const mapLeadRow = (item, index) => ({
        'S.No': index + 1,
        'Date': item.leadDate
          ? new Date(item.leadDate).toLocaleDateString('en-IN')
          : (item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-IN') : ''),
        'Customer Name': item.customerName || '',
        'Phone Number': formatPhoneNumber(item.phoneNumber),
        'Location': item.customerLocation || '-',
        'Purpose': item.purchasePurpose || '-',
        'Stove Model': item.stoveModel || '-',
        'Status': item.status || 'New Lead',
        'Next Follow-up': item.nextFollowUpDate
          ? new Date(item.nextFollowUpDate).toLocaleDateString('en-IN')
          : '-',
        'Assigned To': item.assignedTo?.name || item.createdByName || '-',
        'Notes': item.remarks || ''
      });

      const autoFitColumns = (ws, rows) => {
        if (!rows || rows.length === 0) return;
        const keys = Object.keys(rows[0]);
        ws['!cols'] = keys.map((key) => {
          const maxLen = Math.max(
            key.length,
            ...rows.map(r => String(r[key] ?? '').length)
          );
          return { wch: Math.min(Math.max(maxLen + 3, 10), 42) };
        });
      };

      const wb = XLSX.utils.book_new();

      // Sheet 1: All Leads
      const allLeadsData = exportList.map((item, idx) => mapLeadRow(item, idx));
      const allWs = XLSX.utils.json_to_sheet(allLeadsData);
      autoFitColumns(allWs, allLeadsData);
      XLSX.utils.book_append_sheet(wb, allWs, 'All Leads');

      // Group leads by employee
      const byEmployee = new Map();
      exportList.forEach((item) => {
        const empName = item.assignedTo?.name || item.createdByName || 'Unassigned';
        if (!byEmployee.has(empName)) byEmployee.set(empName, []);
        byEmployee.get(empName).push(item);
      });

      // Separate sheet per employee
      byEmployee.forEach((list, empName) => {
        const safeSheetName = empName.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Employee';
        const empRows = list.map((item, idx) => mapLeadRow(item, idx));
        const empWs = XLSX.utils.json_to_sheet(empRows);
        autoFitColumns(empWs, empRows);
        XLSX.utils.book_append_sheet(wb, empWs, safeSheetName);
      });

      // Last Sheet: Employee Status Summary
      const summaryRows = Array.from(byEmployee.entries()).map(([empName, list]) => {
        const countStatus = (st) => list.filter(l => (l.status || 'New Lead') === st).length;
        return {
          'Employee': empName,
          'Total Leads': list.length,
          'New Lead': countStatus('New Lead'),
          'Contacted': countStatus('Contacted'),
          'Call Not Attended': countStatus('Call Not Attended'),
          'Interested': countStatus('Interested'),
          'Follow-up Required': countStatus('Follow-up Required'),
          'Order Confirmed': countStatus('Order Confirmed'),
          'Converted': countStatus('Converted'),
          'Delivered': countStatus('Delivered'),
          'Not Interested': countStatus('Not Interested')
        };
      });
      const summaryWs = XLSX.utils.json_to_sheet(summaryRows);
      autoFitColumns(summaryWs, summaryRows);
      XLSX.utils.book_append_sheet(wb, summaryWs, 'Employee Summary');

      const dateTag = new Date().toISOString().split('T')[0];
      XLSX.writeFile(wb, `THE_SM_GROUPS_Marketing_Leads_${dateTag}.xlsx`);
    } catch (err) {
      console.error('Export Error:', err);
      alert('Failed to export leads to Excel.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      {/* 1. Page Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Marketing & Stove Enquiries
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage customer leads, follow-ups, and stove orders across the team
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleCopyOfficeMap}
            className={`h-9 px-3.5 text-xs font-bold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              copiedOfficeMap
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700 text-white border border-blue-700'
            }`}
            title="Copy THE SM GROUPS Office Google Maps link"
          >
            {copiedOfficeMap ? (
              <>
                <Check className="w-3.5 h-3.5 text-white" />
                <span>Copied Map Link!</span>
              </>
            ) : (
              <>
                <MapPin className="w-3.5 h-3.5 text-white" />
                <span>Copy Office Location</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsPaymentQrOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-xs shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5 text-white" />
            <span>Payment QR</span>
          </button>

          <button
            type="button"
            onClick={() => setIsQuickStockOpen(true)}
            className="h-9 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-200 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Check live stove & product stock (highest stock first)"
          >
            <Package className="w-3.5 h-3.5 text-emerald-600" />
            <span>Live Stock</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/stoves')}
            className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 text-[#DC2C2B]" />
            <span>Stove Catalogue</span>
          </button>

          <button
            onClick={handleExportExcel}
            disabled={exporting}
            className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            {exporting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#DC2C2B]" />
            ) : (
              <Download className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsCallingLogsOpen(true);
              fetchCallingLogs(callingLogDate);
            }}
            className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5 text-slate-600" />
            <span>Calling Numbers</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBulkNumbers([]);
              setBulkFileName('');
              setBulkResult(null);
              setBulkDuplicateCount(0);
              setBulkPriority('Medium');
              setBulkSelectedEmployees(marketingEmployees.map(e => e._id));
              setIsBulkImportOpen(true);
            }}
            className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#DC2C2B]" />
            <span>Upload Leads Excel</span>
          </button>

          <button
            onClick={() => {
              setEditingLead(null);
              setIsAddModalOpen(true);
            }}
            className="h-9 px-4 bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      {/* 2. Clickable KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => { setSelectedStatus('all'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-slate-100/90 px-3.5 py-2.5 rounded-xl border border-slate-200 border-l-4 border-l-slate-800 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'all' && followUpFilter === 'all' ? 'ring-1 ring-slate-400' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Total Leads</span>
            <Users className="w-3.5 h-3.5 text-slate-700 shrink-0" />
          </div>
          <div className="text-xl font-black text-slate-950 mt-0.5 tabular-nums">{stats.totalLeads || 0}</div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('New Lead'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-blue-50 px-3.5 py-2.5 rounded-xl border border-blue-200 border-l-4 border-l-blue-600 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'New Lead' ? 'ring-1 ring-blue-500' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">New Inquiries</span>
            <PhoneCall className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          </div>
          <div className="text-xl font-black text-blue-900 mt-0.5 tabular-nums">{stats.newLeads || 0}</div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('all'); setFollowUpFilter('overdue'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-rose-50 px-3.5 py-2.5 rounded-xl border border-rose-200 border-l-4 border-l-[#DC2C2B] shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            followUpFilter === 'overdue' ? 'ring-1 ring-[#DC2C2B]' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider">Follow-up Req.</span>
            <Clock className="w-3.5 h-3.5 text-[#DC2C2B] shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-xl font-black text-rose-950 tabular-nums">{stats.followUpRequiredLeads || 0}</span>
            {stats.overdueFollowUps > 0 && (
              <span className="text-[11px] font-bold text-[#DC2C2B]">
                {stats.overdueFollowUps} overdue
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Converted'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-emerald-50 px-3.5 py-2.5 rounded-xl border border-emerald-200 border-l-4 border-l-emerald-600 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'Converted' ? 'ring-1 ring-emerald-500' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Converted</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </div>
          <div className="text-xl font-black text-emerald-950 mt-0.5 tabular-nums">{stats.convertedLeads || 0}</div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Delivered'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-teal-50 px-3.5 py-2.5 rounded-xl border border-teal-200 border-l-4 border-l-teal-600 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'Delivered' ? 'ring-1 ring-teal-500' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-teal-800 uppercase tracking-wider">Delivered</span>
            <Truck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
          </div>
          <div className="text-xl font-black text-teal-950 mt-0.5 tabular-nums">{stats.deliveredLeads || 0}</div>
        </button>

        <div className="bg-gradient-to-br from-white to-amber-50 px-3.5 py-2.5 rounded-xl border border-amber-200 border-l-4 border-l-amber-500 shadow-xs">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Conversion</span>
            <TrendingUp className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          </div>
          <div className="text-xl font-black text-amber-950 mt-0.5 tabular-nums">{stats.conversionRate || 0}%</div>
        </div>
      </div>

      {/* Live High-Stock Quick Strip */}
      <HighStockStrip onOpenModal={() => setIsQuickStockOpen(true)} />

      {/* 3. Unified Table Container (Toolbar + Table + Pagination) */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {/* Filter Toolbar */}
        <div className="p-3.5 border-b border-slate-200 bg-slate-50/50 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            {/* Search */}
            <div className="relative lg:col-span-4">
              <Search className="w-4 h-4 text-slate-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search customer, phone, city..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="input-saas w-full pl-9 text-[13px] py-2 bg-white border-slate-300 text-slate-900 font-medium"
              />
            </div>

            {/* Employee */}
            <div className="lg:col-span-3">
              <select
                value={selectedEmployee}
                onChange={(e) => {
                  setSelectedEmployee(e.target.value);
                  setPage(1);
                }}
                className="input-saas w-full text-[13px] py-2 bg-white border-slate-300 text-slate-900 font-semibold"
              >
                <option value="all">All Employees</option>
                {marketingEmployees.map(emp => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name} ({emp.employeeId})
                  </option>
                ))}
              </select>
            </div>

            {/* Status */}
            <div className="lg:col-span-2">
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setPage(1);
                }}
                className="input-saas w-full text-[13px] py-2 bg-white border-slate-300 text-slate-900 font-semibold"
              >
                <option value="all">All Statuses</option>
                {LEAD_STATUSES.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {/* Purpose */}
            <div className="lg:col-span-3">
              <select
                value={selectedPurpose}
                onChange={(e) => {
                  setSelectedPurpose(e.target.value);
                  setPage(1);
                }}
                className="input-saas w-full text-[13px] py-2 bg-white border-slate-300 text-slate-900 font-semibold"
              >
                <option value="all">All Purposes</option>
                {PURCHASE_PURPOSES.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Employee Quick Filter Chips */}
          {marketingEmployees.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 text-xs">
              <span className="text-slate-600 font-medium mr-1">Employee:</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedEmployee('all');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  selectedEmployee === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>All Staff</span>
                <span className={`text-[11px] px-1.5 py-0.2 rounded ${
                  selectedEmployee === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  {marketingEmployees.length}
                </span>
              </button>

              {marketingEmployees.map((emp) => {
                const isSelected = selectedEmployee === emp._id;
                return (
                  <button
                    key={emp._id}
                    type="button"
                    onClick={() => {
                      setSelectedEmployee(isSelected ? 'all' : emp._id);
                      setPage(1);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer border ${
                      isSelected
                        ? 'bg-[#DC2C2B] text-white border-[#DC2C2B]'
                        : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span>{emp.name}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {emp.employeeId}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Second Row: Follow-up Tabs + Date Range + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-slate-500 font-medium mr-1">Follow-up:</span>
              {[
                { id: 'all', label: 'All' },
                { id: 'overdue', label: `Overdue (${stats.overdueFollowUps || 0})` },
                { id: 'today', label: `Today (${stats.todayFollowUps || 0})` },
                { id: 'upcoming', label: `Upcoming (${stats.upcomingFollowUps || 0})` }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setFollowUpFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    followUpFilter === tab.id
                      ? 'bg-[#DC2C2B] text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">From</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  className="input-saas text-xs py-1 px-2 bg-white w-[130px]"
                />
                <span className="text-slate-500">To</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  className="input-saas text-xs py-1 px-2 bg-white w-[130px]"
                />
              </div>

              {(search || selectedEmployee !== 'all' || selectedStatus !== 'all' || selectedPurpose !== 'all' || stoveModelFilter || followUpFilter !== 'all' || startDate || endDate) && (
                <button
                  onClick={handleResetFilters}
                  className="text-xs text-[#DC2C2B] hover:underline font-medium flex items-center gap-1 cursor-pointer ml-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Pending Forward Requests Approval Queue */}
        {pendingForwardRequests.length > 0 && (
          <div className="mx-3 mt-3 mb-1 p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                <ArrowRightLeft className="w-4 h-4 text-[#DC2C2B]" />
                <span>Pending Call / Lead Forward Requests ({pendingForwardRequests.length})</span>
              </div>
              <span className="text-[11px] text-amber-800 font-medium">
                Approve to transfer lead to the requested language specialist
              </span>
            </div>
            <div className="divide-y divide-amber-200/70 bg-white rounded-lg border border-amber-200 overflow-hidden">
              {pendingForwardRequests.map((reqLead) => {
                const pf = reqLead.pendingForward || {};
                const busy = reviewingForwardId === reqLead._id;
                return (
                  <div key={reqLead._id} className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">
                        {reqLead.customerName} <span className="font-mono text-slate-600 font-semibold">({reqLead.phoneNumber})</span>
                        {pf.language && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                            {pf.language}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-700 mt-0.5">
                        <strong>{pf.requestedByName}</strong> requested forward → <strong>{pf.targetEmployeeName}</strong> ({pf.targetEmployeeId})
                        {pf.note ? ` • "${pf.note}"` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReviewForward(reqLead._id, 'approve')}
                        className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReviewForward(reqLead._id, 'reject')}
                        className="px-3 py-1 rounded-md bg-white hover:bg-rose-50 disabled:opacity-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Leads Table */}
        {loading ? (
          <div className="p-16 text-center text-slate-500 space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#DC2C2B]" />
            <p className="text-xs font-medium">Loading customer leads...</p>
          </div>
        ) : error ? (
          <div className="p-12 text-center text-rose-600 space-y-2">
            <AlertCircle className="w-6 h-6 mx-auto" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        ) : leads.length === 0 ? (
          <div className="p-16 text-center text-slate-500 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">No leads found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Try adjusting your search or filters, or click Add Lead.
            </p>
          </div>
        ) : (
          <div className="w-full space-y-3 p-3 bg-slate-50/50">
            {/* Bulk Selection Bar */}
            <div className="flex items-center justify-between gap-3 flex-wrap px-3 py-2 rounded-xl bg-white border border-slate-300 shadow-2xs">
              <div className="flex items-center gap-3 flex-wrap">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={leads.length > 0 && leads.every((l) => selectedLeadIds.includes(l._id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedLeadIds(leads.map((l) => l._id));
                      } else {
                        setSelectedLeadIds([]);
                      }
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-slate-900 cursor-pointer"
                  />
                  <span>Select All on Page ({leads.length})</span>
                </label>

                {totalRecords > leads.length && selectedLeadIds.length < totalRecords && (
                  <button
                    type="button"
                    disabled={selectingAllMatching}
                    onClick={handleSelectAllMatching}
                    className="px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {selectingAllMatching
                      ? 'Selecting all...'
                      : `Select all ${totalRecords} matching leads`}
                  </button>
                )}
              </div>

              {selectedLeadIds.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-xs font-bold">
                    {selectedLeadIds.length} Selected
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkTargetEmpIds([]);
                      setBulkForwardShuffle(true);
                      setIsBulkForwardOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 rounded-lg transition-colors shadow-2xs cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>Bulk Forward / Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedLeadIds([])}
                    className="px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {leads.map((lead) => {
              const isTerminal = ['Converted', 'Not Interested'].includes(lead.status);
              const statusColorMap = {
                'Direct Visit': 'bg-purple-100 text-purple-900 border-purple-300 font-bold',
                'Interested': 'bg-blue-50 text-blue-700 border-blue-200',
                'Order Confirmed': 'bg-emerald-50 text-emerald-800 border-emerald-200',
                'Converted': 'bg-emerald-50 text-emerald-800 border-emerald-200',
                'Delivered': 'bg-teal-50 text-teal-800 border-teal-200',
                'Follow-up Required': 'bg-orange-100 text-orange-900 border-orange-300 font-bold',
                'New Lead': 'bg-sky-50 text-sky-800 border-sky-200',
                'Not Interested': 'bg-rose-50 text-rose-700 border-rose-200'
              };
              const showUserNote = lead.remarks && !lead.remarks.startsWith('Status changed from') && lead.remarks !== 'Lead details updated';
              const product = lead.stoveModel ? getLiveStove(lead.stoveModel) : null;
              const code = product?.modelCode || (lead.stoveModel?.match(/\b(M\d+|[A-Z]\d+)\b/i)?.[0]) || '';
              const displayName = product?.shortName || lead.stoveModel || '';
              const cleanName = displayName
                .replace(/^TSMG\s*(RS)?\s*/i, '')
                .replace(new RegExp(`^${code}\\s*[-–]?\\s*`, 'i'), '')
                .replace(/\(Without Fan\)/i, 'w/o Fan')
                .replace(/\(With Square Type Fan\)/i, 'Turbo Fan')
                .replace(/\(With Round Type Fan\)/i, 'Turbo Fan');

              return (
                <div
                  key={lead._id}
                  className="rounded-xl border border-slate-400 bg-white px-5 py-4 shadow-2xs hover:border-slate-500 transition-colors flex flex-col gap-3.5"
                >
                  {/* Top Row: Customer Identity (Left) + Status & Follow-up (Right) */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedLeadIds.includes(lead._id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedLeadIds((prev) => [...prev, lead._id]);
                          } else {
                            setSelectedLeadIds((prev) => prev.filter((id) => id !== lead._id));
                          }
                        }}
                        className="w-4 h-4 mt-3 rounded border-slate-300 text-slate-900 cursor-pointer shrink-0"
                        title="Select lead for bulk forward"
                      />
                      <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-[15px] flex items-center justify-center shrink-0 mt-0.5">
                        {lead.customerName ? lead.customerName[0].toUpperCase() : 'C'}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedLeadIdForDetails(lead._id)}
                            className="font-bold text-slate-900 hover:text-[#DC2C2B] transition-colors text-left text-[15px] cursor-pointer"
                            title={lead.customerName}
                          >
                            {lead.customerName}
                          </button>
                          {lead.priority && lead.priority !== 'Medium' && (
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                lead.priority === 'Urgent'
                                  ? 'bg-red-50 text-[#DC2C2B] border-red-200'
                                  : lead.priority === 'High'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {lead.priority}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[13px] text-slate-800 flex-wrap">
                          <Phone className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                          <a
                            href={`tel:${lead.phoneNumber}`}
                            className="font-mono font-bold text-slate-900 hover:text-[#DC2C2B] hover:underline"
                            title="Click to call"
                          >
                            {formatPhoneNumber(lead.phoneNumber)}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyPhone(lead.phoneNumber, lead._id)}
                            className="p-0.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                            title="Copy phone number"
                          >
                            {copiedId === lead._id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {lead.customerLocation && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 font-semibold text-xs">
                              <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                              <span>{lead.customerLocation}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Status + Follow-up + Date */}
                    <div className="flex sm:flex-col items-start sm:items-end gap-1.5 shrink-0 pr-1">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full border text-xs font-bold whitespace-nowrap ${statusColorMap[lead.status] || 'bg-slate-50 text-slate-800 border-slate-200'}`}>
                        {lead.status === 'Direct Visit' ? '🏢 Direct Visit' : lead.status === 'Order Confirmed' ? 'Converted' : lead.status}
                      </span>
                      <div className="flex items-center gap-2.5 flex-wrap text-[13px]">
                        <FollowUpBadge date={lead.nextFollowUpDate} isTerminal={isTerminal} />
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-800 whitespace-nowrap">
                          <Calendar className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                          <span>
                            Added:{' '}
                            {new Date(lead.leadDate || lead.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Middle Row: Clean 3-Column Info */}
                  <div className="pt-3 border-t border-slate-400 grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-0 md:divide-x md:divide-slate-400 text-[13px]">
                    {/* Assigned Rep & Forward Info */}
                    <div className="min-w-0 md:pr-4">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
                        Assigned To
                      </div>
                      <div className="flex items-center gap-2">
                        {lead.assignedTo?.profilePhoto ? (
                          <img
                            src={
                              lead.assignedTo.profilePhoto.startsWith('http') || lead.assignedTo.profilePhoto.startsWith('data:')
                                ? lead.assignedTo.profilePhoto
                                : `${(import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '')}${lead.assignedTo.profilePhoto}`
                            }
                            alt={lead.assignedTo.name || 'Rep'}
                            className="w-6 h-6 rounded-full object-cover border border-slate-300 shrink-0"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-slate-200 text-slate-800 font-bold text-[11px] flex items-center justify-center shrink-0">
                            {(lead.assignedTo?.name || lead.createdByName || 'M')[0].toUpperCase()}
                          </div>
                        )}
                        <div className="font-bold text-slate-900">
                          {lead.assignedTo?.name || lead.createdByName || 'Marketing Team'}{' '}
                          <span className="font-mono font-medium text-slate-700">
                            ({lead.assignedTo?.employeeId || lead.createdByEmployeeId || 'Direct'})
                          </span>
                        </div>
                      </div>
                      {(lead.preferredLanguage || lead.forwardedFromName) && (
                        <div className="text-xs font-semibold text-amber-800 mt-0.5">
                          {lead.preferredLanguage || 'Forwarded'}
                          {lead.forwardedFromName ? ` • From ${lead.forwardedFromName}` : ''}
                        </div>
                      )}
                    </div>

                    {/* Purpose & Stove */}
                    <div className="min-w-0 md:px-4">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
                        Purpose &amp; Stove
                      </div>
                      <div className="font-semibold text-slate-900">
                        {lead.purchasePurpose || 'Home / Personal'}
                      </div>
                      {lead.stoveModel && (() => {
                        const models = lead.stoveModel.split(',').map(s => s.trim()).filter(Boolean);
                        return (
                          <div className="mt-1 flex flex-col gap-1.5">
                            {models.length > 1 ? (
                              <div className="flex items-center gap-1 flex-wrap" title={lead.stoveModel}>
                                {(expandedStoves[lead._id] ? models : models.slice(0, 4)).map((m, idx) => {
                                  const prod = getLiveStove(m);
                                  const mCode = prod?.modelCode || (m.match(/\b(M\d+|[A-Z]\d+)\b/i)?.[0]) || m.slice(0, 14);
                                  return (
                                    <span
                                      key={idx}
                                      title={prod?.shortName || m}
                                      className="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-slate-900 text-white"
                                    >
                                      {mCode}
                                    </span>
                                  );
                                })}
                                {models.length > 4 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedStoves((prev) => ({ ...prev, [lead._id]: !prev[lead._id] }))
                                    }
                                    className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-800 cursor-pointer transition-colors"
                                  >
                                    {expandedStoves[lead._id] ? 'Show less' : `+${models.length - 4} more`}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {code && (
                                  <span className="px-1.5 py-0.5 rounded font-mono text-[11px] font-bold bg-slate-900 text-white">
                                    {code}
                                  </span>
                                )}
                                <span className="font-bold text-slate-900" title={displayName}>
                                  {cleanName || displayName}
                                </span>
                                {lead.isCustomizedStove && (
                                  <span
                                    title={lead.customStoveNote || 'Customized Stove'}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300"
                                  >
                                    Customized{lead.customStoveNote ? `: ${lead.customStoveNote}` : ''}
                                  </span>
                                )}
                                {(lead.customStovePrice != null && lead.customStovePrice !== '' ? `₹${Number(lead.customStovePrice).toLocaleString('en-IN')}` : product?.formattedPrice) && (
                                  <span className="font-mono font-bold text-emerald-700">
                                    {lead.customStovePrice != null && lead.customStovePrice !== ''
                                      ? `₹${Number(lead.customStovePrice).toLocaleString('en-IN')}`
                                      : product.formattedPrice}
                                  </span>
                                )}
                              </div>
                            )}
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStoveIdForMedia(product?.productId || product?.id || lead.stoveModel);
                                setIsStoveMediaModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#DC2C2B] hover:underline cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>Media</span>
                            </button>
                            <span className="text-slate-300">•</span>
                            <button
                              type="button"
                              onClick={async () => {
                                await shareStoveToWhatsApp({
                                  stove: product || { name: lead.stoveModel },
                                  customerPhone: lead.phoneNumber || lead.normalizedPhone || lead.phone,
                                  customerName: lead.customerName || lead.name
                                });
                              }}
                              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </button>
                          </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Notes, Payment & Delivery */}
                    <div className="min-w-0 md:pl-4">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
                        Notes &amp; Payment
                      </div>
                      {showUserNote ? (
                        <p className="text-[13px] text-slate-800 font-medium break-words" title={lead.remarks}>
                          {lead.remarks}
                        </p>
                      ) : (
                        <p className="text-[13px] text-slate-500">No remarks yet</p>
                      )}
                      <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                        {lead.paymentDetails?.amountPaid > 0 && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-emerald-900 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded font-bold">
                            <span>Paid ₹{Number(lead.paymentDetails.amountPaid).toLocaleString('en-IN')}</span>
                            {lead.paymentDetails.paymentProofUrl && (
                              <a
                                href={getLeadPaymentProofUrl(lead.paymentDetails.paymentProofUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline hover:text-emerald-950 ml-0.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                Proof
                              </a>
                            )}
                          </div>
                        )}
                        {lead.deliveryDetails?.deliveryMethod && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-blue-900 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded font-bold">
                            <span>{lead.deliveryDetails.deliveryMethod}</span>
                            {lead.deliveryDetails.trackingNumber && (
                              <span className="font-mono text-[10px] text-blue-800 bg-white px-1 rounded border border-blue-200">
                                {lead.deliveryDetails.trackingNumber}
                              </span>
                            )}
                          </div>
                        )}
                        {lead.billDocument?.url && (
                          <a
                            href={getLeadBillUrl(lead.billDocument.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded font-bold transition-colors"
                            title={`View attached bill: ${lead.billDocument.originalName || 'Invoice'}`}
                          >
                            <span>Invoice</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Centered Actions */}
                  <div className="pt-2.5 border-t border-slate-400 flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSelectedLeadIdForDetails(lead._id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-[#DC2C2B] rounded-lg transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Update Status</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryLead(lead)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
                      title="View full customer discussion & call history"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>History</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForwardingLead(lead)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 rounded-lg transition-colors shadow-2xs cursor-pointer"
                      title="Forward lead to another colleague (language transfer)"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Forward</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLead(lead);
                        setIsAddModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 rounded-lg transition-colors shadow-2xs cursor-pointer"
                      title="Edit Lead"
                    >
                      <Edit className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLead(lead._id, lead.customerName)}
                      disabled={deletingId === lead._id}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 rounded-lg transition-colors shadow-2xs disabled:opacity-40 cursor-pointer"
                      title="Delete Lead"
                    >
                      {deletingId === lead._id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        {leads.length > 0 && (
          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div>
              Showing <span className="font-semibold text-slate-900">{leads.length}</span> of{' '}
              <span className="font-semibold text-slate-900">{totalRecords}</span> leads
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition-colors flex items-center gap-1 font-medium cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <span className="px-2 font-medium text-slate-800">
                Page {page} of {totalPages}
              </span>

              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition-colors flex items-center gap-1 font-medium cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 6. OPTIONAL ACCORDION: FULL TEAM PERFORMANCE BREAKDOWN TABLE */}
      {stats.employeePerformance && stats.employeePerformance.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5">
          <button
            type="button"
            onClick={() => setShowDetailedMetrics(!showDetailedMetrics)}
            className="w-full flex items-center justify-between text-left text-xs font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#DC2C2B]" />
              <span>Full Marketing Team Performance & Conversion Metrics Table</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-400 font-semibold">
              <span>{showDetailedMetrics ? 'Hide Detailed Table' : 'Show Detailed Table'}</span>
              {showDetailedMetrics ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </div>
          </button>

          {showDetailedMetrics && (
            <div className="pt-4 border-t border-slate-100 mt-3 animate-fade-in">
              <div className="table-saas-container border border-slate-200 rounded-xl overflow-x-auto shadow-none">
                <table className="table-saas text-xs">
                  <thead>
                    <tr>
                      <th>Representative</th>
                      <th>Department</th>
                      <th className="text-center">Total Leads</th>
                      <th className="text-center">New</th>
                      <th className="text-center">Contacted</th>
                      <th className="text-center">Interested</th>
                      <th className="text-center">Follow-up</th>
                      <th className="text-center">Converted</th>
                      <th className="text-center">Conversion %</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.employeePerformance.map((emp) => {
                      const empIdStr = emp.employeeId?.toString() || '';
                      const isSelected = selectedEmployee === empIdStr || (emp.staffId && selectedEmployee === emp.staffId);
                      return (
                        <tr
                          key={emp.employeeId || emp.staffId}
                          className={`hover:bg-slate-50/80 transition-colors cursor-pointer ${
                            isSelected ? 'bg-red-50/50 font-semibold' : ''
                          }`}
                          onClick={() => {
                            setSelectedEmployee(isSelected ? 'all' : (empIdStr || emp.staffId || 'all'));
                            setPage(1);
                          }}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                {emp.name ? emp.name[0].toUpperCase() : 'U'}
                              </div>
                              <div>
                                <span className="font-bold text-slate-900">{emp.name}</span>
                                <span className="text-[10px] text-slate-500 block font-mono">
                                  {emp.staffId}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3 text-slate-600">
                            {emp.department || 'Sales And Marketing'}
                          </td>

                          <td className="px-4 py-3 text-center font-bold text-slate-900">
                            {emp.totalLeads}
                          </td>

                          <td className="px-4 py-3 text-center font-semibold text-blue-600">
                            {emp.newLeads}
                          </td>

                          <td className="px-4 py-3 text-center font-semibold text-indigo-600">
                            {emp.contacted}
                          </td>

                          <td className="px-4 py-3 text-center font-semibold text-blue-600">
                            {emp.interested}
                          </td>

                          <td className="px-4 py-3 text-center font-semibold text-rose-600">
                            <span>{emp.followUpRequired}</span>
                            {emp.overdueFollowUps > 0 && (
                              <span className="ml-1 text-[10px] bg-rose-100 text-rose-700 px-1 py-0.2 rounded font-bold">
                                {emp.overdueFollowUps} overdue
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-center font-bold text-emerald-600">
                            {emp.converted}
                          </td>

                          <td className="px-4 py-3 text-center font-bold text-[#DC2C2B]">
                            {emp.conversionRate}%
                          </td>

                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-all ${
                                isSelected
                                  ? 'bg-[#DC2C2B] text-white shadow-2xs'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {isSelected ? 'Filtered ✓' : 'Filter Leads'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. Modals */}
      <LeadModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingLead(null);
        }}
        onSaved={(savedLead, action) => {
          fetchStats();
          if (savedLead?._id && action !== 'create') {
            setLeads((prev) =>
              prev.map((l) => (l._id === savedLead._id ? { ...l, ...savedLead } : l))
            );
          } else {
            fetchLeads({ silent: true });
          }
        }}
        lead={editingLead}
        isAdmin={true}
        currentUser={user}
      />

      {/* Bulk Forward / Shuffle Modal */}
      {isBulkForwardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => !isBulkForwarding && setIsBulkForwardOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">Bulk Forward / Shuffle Leads</h3>
                <p className="text-xs font-medium text-slate-600">
                  Choose target employees for {selectedLeadIds.length} selected lead(s)
                </p>
              </div>
              <button
                type="button"
                disabled={isBulkForwarding}
                onClick={() => setIsBulkForwardOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="text-xs font-bold text-slate-800 mb-2">
                  Select Target Employees ({bulkTargetEmpIds.length} chosen)
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2.5 bg-slate-50">
                  {marketingEmployees.map((emp) => {
                    const checked = bulkTargetEmpIds.includes(emp._id);
                    return (
                      <label
                        key={emp._id}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-amber-50 border-amber-300 text-slate-900'
                            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setBulkTargetEmpIds((prev) => [...prev, emp._id]);
                            } else {
                              setBulkTargetEmpIds((prev) => prev.filter((id) => id !== emp._id));
                            }
                          }}
                          className="w-4 h-4 rounded border-slate-300 text-amber-600 cursor-pointer"
                        />
                        <span className="text-xs font-bold">{emp.name}</span>
                        <span className="text-[11px] font-mono text-slate-600 ml-auto">
                          {emp.employeeId}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkForwardShuffle}
                  onChange={(e) => setBulkForwardShuffle(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-amber-600 cursor-pointer"
                />
                <span>Shuffle leads randomly before splitting equally</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={isBulkForwarding}
                  onClick={() => setIsBulkForwardOpen(false)}
                  className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBulkForwarding || bulkTargetEmpIds.length === 0}
                  onClick={async () => {
                    setIsBulkForwarding(true);
                    try {
                      await API.post('/leads/bulk-forward', {
                        leadIds: selectedLeadIds,
                        employeeIds: bulkTargetEmpIds,
                        shuffle: bulkForwardShuffle
                      });
                      setSelectedLeadIds([]);
                      setIsBulkForwardOpen(false);
                      fetchLeads();
                    } catch (err) {
                      console.error('Bulk forward failed:', err);
                      alert(err.response?.data?.message || 'Failed to bulk forward leads');
                    } finally {
                      setIsBulkForwarding(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {isBulkForwarding ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                  )}
                  <span>Forward {selectedLeadIds.length} Leads</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <LeadHistoryModal
        isOpen={!!historyLead}
        onClose={() => setHistoryLead(null)}
        lead={historyLead}
      />

      <LeadDetailsModal
        isOpen={Boolean(selectedLeadIdForDetails)}
        onClose={() => setSelectedLeadIdForDetails(null)}
        leadId={selectedLeadIdForDetails}
        onLeadUpdated={(updatedLead) => {
          fetchStats();
          if (updatedLead?._id) {
            setLeads((prev) =>
              prev.map((l) => (l._id === updatedLead._id ? { ...l, ...updatedLead } : l))
            );
          } else {
            fetchLeads({ silent: true });
          }
        }}
        onEditClick={(leadToEdit) => {
          setSelectedLeadIdForDetails(null);
          setEditingLead(leadToEdit);
          setIsAddModalOpen(true);
        }}
        isAdmin={true}
      />

      <StoveMediaManagerModal
        isOpen={isStoveMediaModalOpen}
        onClose={() => setIsStoveMediaModalOpen(false)}
        initialStoveId={selectedStoveIdForMedia}
      />

      {/* Daily Calling Number Logs Modal */}
      {isCallingLogsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setIsCallingLogsOpen(false)}>
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">Employee Daily Calling Numbers</h3>
              <button type="button" onClick={() => setIsCallingLogsOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-3">
                <label className="font-medium text-slate-700">Select Date:</label>
                <input
                  type="date"
                  value={callingLogDate}
                  onChange={(e) => {
                    setCallingLogDate(e.target.value);
                    fetchCallingLogs(e.target.value);
                  }}
                  className="input-saas text-xs py-1.5 px-2.5"
                />
              </div>

              {loadingCallingLogs ? (
                <div className="py-8 text-center text-slate-500">Loading...</div>
              ) : callingLogs.length === 0 ? (
                <div className="py-8 text-center text-slate-500 border border-slate-200 rounded-md">
                  No calling numbers recorded for {callingLogDate}.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="px-3 py-2">Employee</th>
                        <th className="px-3 py-2">Staff ID</th>
                        <th className="px-3 py-2">Calling Number Used</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {callingLogs.map((log) => (
                        <tr key={log._id}>
                          <td className="px-3 py-2 font-medium text-slate-900">{log.employeeName}</td>
                          <td className="px-3 py-2 text-slate-600">{log.employeeId}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900 tabular-nums">{log.phoneNumber}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setIsCallingLogsOpen(false)}
                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Excel Import & Assign Modal */}
      {isBulkImportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setIsBulkImportOpen(false)}>
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Upload & Assign Leads Excel</h3>
              <button type="button" onClick={() => setIsBulkImportOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-medium text-slate-700">1. Upload Excel / CSV File (.xlsx, .xls, .csv)</label>
                  <button
                    type="button"
                    onClick={handleDownloadSampleExcel}
                    className="inline-flex items-center gap-1 text-[#DC2C2B] hover:underline font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Sample Format</span>
                  </button>
                </div>
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isDraggingBulkFile) setIsDraggingBulkFile(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingBulkFile(false);
                  }}
                  onDrop={handleBulkFileDrop}
                  className={`flex items-center justify-between gap-3 px-3.5 py-3.5 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
                    isDraggingBulkFile
                      ? 'border-[#DC2C2B] bg-red-50/70'
                      : 'border-slate-300 bg-slate-50/70 hover:bg-slate-50 hover:border-slate-400'
                  }`}
                >
                  <span className="text-slate-700 truncate font-medium">
                    {isDraggingBulkFile
                      ? 'Drop Excel / CSV file here...'
                      : bulkFileName
                      ? bulkFileName
                      : 'Drag & drop .xlsx, .xls, or .csv file here, or click Browse'}
                  </span>
                  <span className="px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-700 font-medium shrink-0">
                    Browse
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleBulkFileUpload}
                    className="hidden"
                  />
                </label>
                {bulkCheckingDuplicates ? (
                  <p className="mt-1.5 text-slate-600 font-medium">
                    Checking for already-uploaded numbers...
                  </p>
                ) : bulkFileName && (bulkNumbers.length > 0 || bulkDuplicateCount > 0) ? (
                  <div className="mt-1.5 space-y-1">
                    <p className="text-slate-700 font-medium">
                      <span className="text-emerald-700 font-semibold">{bulkNumbers.length} new</span> lead(s) ready to assign
                      {bulkDuplicateCount > 0 && (
                        <span className="text-rose-700 font-semibold">
                          {' '}· {bulkDuplicateCount} already uploaded (blocked)
                        </span>
                      )}
                    </p>
                    {bulkNumbers.length === 0 && (
                      <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5">
                        All numbers in this file are already uploaded in EMS. Nothing new to assign.
                      </p>
                    )}
                  </div>
                ) : null}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-medium text-slate-700">2. Select Active Employees ({bulkSelectedEmployees.length} selected)</label>
                  <div className="flex items-center gap-2.5">
                    <button type="button" onClick={() => setBulkSelectedEmployees(marketingEmployees.map(e => e._id))} className="text-[#DC2C2B] hover:underline font-medium cursor-pointer">
                      Select all
                    </button>
                    <button type="button" onClick={() => setBulkSelectedEmployees([])} className="text-slate-500 hover:underline cursor-pointer">
                      Clear
                    </button>
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-md p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {marketingEmployees.map(emp => {
                    const checked = bulkSelectedEmployees.includes(emp._id);
                    return (
                      <label
                        key={emp._id}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded border cursor-pointer transition-colors ${
                          checked ? 'bg-red-50/60 border-red-200' : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setBulkSelectedEmployees(prev =>
                              checked ? prev.filter(id => id !== emp._id) : [...prev, emp._id]
                            );
                          }}
                          className="rounded border-slate-300 text-[#DC2C2B] shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="font-medium text-slate-900 block truncate">{emp.name}</span>
                          <span className="text-[11px] text-slate-500 block">{emp.employeeId}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1.5">
                  3. Priority Level (For Easy Identification)
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'Urgent', activeCls: 'bg-[#DC2C2B] text-white border-[#DC2C2B]', idleCls: 'bg-white text-[#DC2C2B] border-red-200 hover:bg-red-50' },
                    { id: 'High', activeCls: 'bg-amber-500 text-white border-amber-500', idleCls: 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50' },
                    { id: 'Medium', activeCls: 'bg-slate-900 text-white border-slate-900', idleCls: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50' },
                    { id: 'Low', activeCls: 'bg-slate-500 text-white border-slate-500', idleCls: 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50' }
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setBulkPriority(p.id)}
                      className={`py-1.5 px-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                        bulkPriority === p.id ? p.activeCls : p.idleCls
                      }`}
                    >
                      {p.id}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={bulkShuffle}
                  onChange={(e) => setBulkShuffle(e.target.checked)}
                  className="rounded border-slate-300 text-[#DC2C2B]"
                />
                <span>Shuffle & distribute evenly across selected employees</span>
              </label>

              {bulkResult && (
                <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                  <p className="font-semibold">{bulkResult.message}</p>
                  {bulkResult.perEmployeeCounts && (
                    <p className="text-[11px] text-emerald-800">
                      {Object.entries(bulkResult.perEmployeeCounts).map(([name, cnt]) => `${name}: ${cnt}`).join(' · ')}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsBulkImportOpen(false)}
                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={bulkSubmitting || bulkCheckingDuplicates || bulkNumbers.length === 0 || bulkSelectedEmployees.length === 0}
                onClick={handleBulkAssignSubmit}
                className="px-4 py-1.5 rounded-md bg-[#DC2C2B] hover:bg-[#B91C1C] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {bulkSubmitting ? 'Assigning...' : `Assign ${bulkNumbers.length} New Leads`}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Forward Lead Modal */}
      <ForwardLeadModal
        isOpen={Boolean(forwardingLead)}
        onClose={() => setForwardingLead(null)}
        lead={forwardingLead}
        onForwarded={() => {
          fetchLeads();
          fetchStats();
        }}
      />
      <PaymentQrModal isOpen={isPaymentQrOpen} onClose={() => setIsPaymentQrOpen(false)} />
      <QuickStockModal isOpen={isQuickStockOpen} onClose={() => setIsQuickStockOpen(false)} />
    </div>
  );
};

export default AdminMarketingLeads;