import React, { useState, useEffect, useContext, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import AdminMarketingLeads from './AdminMarketingLeads';
import LeadStatusBadge from '../components/LeadStatusBadge';
import FollowUpBadge from '../components/FollowUpBadge';
import LeadModal from '../components/LeadModal';
import LeadDetailsModal from '../components/LeadDetailsModal';
import LeadHistoryModal from '../components/LeadHistoryModal';
import StoveMediaViewerModal from '../components/StoveMediaViewerModal';
import PaymentQrModal from '../components/PaymentQrModal';
import QuickStockModal, { HighStockStrip } from '../components/QuickStockModal';
import ForwardLeadModal from '../components/ForwardLeadModal';
import { findStoveProduct } from '../constants/stoveProducts';
import { formatPhoneNumber } from '../utils/phoneUtils';
import { generateStoveWhatsAppUrl, copyImageToClipboard, triggerMediaDownload, shareStoveToWhatsApp, getLeadBillUrl, getLeadPaymentProofUrl } from '../utils/stoveMediaUtils';
import { 
  Target, 
  Plus, 
  Search, 
  Filter, 
  Phone, 
  MapPin, 
  ShoppingBag, 
  Flame,
  QrCode, 
  Calendar, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  Sparkles, 
  TrendingUp, 
  MessageSquare, 
  Edit, 
  Copy, 
  Check, 
  ChevronLeft, 
  ChevronRight, 
  RefreshCw,
  X,
  FileSpreadsheet,
  AlertCircle,
  Send,
  Image as ImageIcon,
  Truck,
  FileText,
  Users,
  ExternalLink,
  ArrowRightLeft,
  Package
} from 'lucide-react';

const OFFICE_MAPS_URL = 'https://maps.app.goo.gl/NxP117QnMtWrWHtS8';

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

const EmployeeMarketingLeads = () => {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  if (user?.employeeId === 'TSMG018') {
    return <AdminMarketingLeads />;
  }

  // Lead visibility scope: 'my' = assigned to me (default), 'all' = see all company leads
  const [leadScope, setLeadScope] = useState('my');

  // Leads & Stats state
  const [leads, setLeads] = useState([]);
  const [allStoves, setAllStoves] = useState([]);
  const [stats, setStats] = useState({
    totalLeads: 0,
    newLeads: 0,
    contactedLeads: 0,
    directVisitLeads: 0,
    interestedLeads: 0,
    followUpRequiredLeads: 0,
    orderConfirmedLeads: 0,
    convertedLeads: 0,
    deliveredLeads: 0,
    notInterestedLeads: 0,
    myAssignedLeads: 0,
    conversionRate: 0,
    overdueFollowUps: 0,
    todayFollowUps: 0,
    upcomingFollowUps: 0,
    pendingFollowUpsList: []
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Daily Calling Number state
  const [todayCallingNumber, setTodayCallingNumber] = useState('');
  const [callingNumberInput, setCallingNumberInput] = useState('');
  const [isCallingModalOpen, setIsCallingModalOpen] = useState(false);
  const [savingCallingNumber, setSavingCallingNumber] = useState(false);
  const [forwardingLead, setForwardingLead] = useState(null);
  const [showForwardedList, setShowForwardedList] = useState(false);
  const [copiedOfficeMap, setCopiedOfficeMap] = useState(false);

  const handleCopyOfficeMap = async () => {
    try {
      await navigator.clipboard.writeText(OFFICE_MAPS_URL);
      setCopiedOfficeMap(true);
      setTimeout(() => setCopiedOfficeMap(false), 2000);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const fetchTodayCallingNumber = async () => {
      try {
        const res = await API.get('/leads/calling-number/today');
        const num = res.data?.record?.phoneNumber || '';
        setTodayCallingNumber(num);
        setCallingNumberInput(num);
        if (!num) {
          setIsCallingModalOpen(true);
        }
      } catch (err) {
        console.error('Failed to fetch today calling number:', err);
      }
    };
    fetchTodayCallingNumber();
  }, []);

  const handleSaveCallingNumber = async (e) => {
    e.preventDefault();
    if (!callingNumberInput.trim()) return;
    try {
      setSavingCallingNumber(true);
      const res = await API.post('/leads/calling-number/today', { phoneNumber: callingNumberInput.trim() });
      const saved = res.data?.record?.phoneNumber || callingNumberInput.trim();
      setTodayCallingNumber(saved);
      setCallingNumberInput(saved);
      setIsCallingModalOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save calling number.');
    } finally {
      setSavingCallingNumber(false);
    }
  };

  // Filters state
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPurpose, setSelectedPurpose] = useState('all');
  const [followUpFilter, setFollowUpFilter] = useState('all'); // 'all', 'overdue', 'today', 'upcoming'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Pagination state
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Modal controls
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [selectedLeadIdForDetails, setSelectedLeadIdForDetails] = useState(null);
  const [historyLead, setHistoryLead] = useState(null);
  const [expandedStoves, setExpandedStoves] = useState({});
  const [isPaymentQrOpen, setIsPaymentQrOpen] = useState(false);
  const [isQuickStockOpen, setIsQuickStockOpen] = useState(false);
  const [isStoveMediaViewerOpen, setIsStoveMediaViewerOpen] = useState(false);
  const [selectedStoveForMedia, setSelectedStoveForMedia] = useState(null);
  const [selectedCustomerPhoneForMedia, setSelectedCustomerPhoneForMedia] = useState('');
  const [selectedCustomerNameForMedia, setSelectedCustomerNameForMedia] = useState('');

  // Clipboard copy state
  const [copiedId, setCopiedId] = useState(null);

  // Fetch Stats
  const fetchStats = useCallback(async () => {
    try {
      const res = await API.get('/leads/stats', {
        params: { scope: leadScope }
      });
      setStats(res.data);
    } catch (err) {
      console.error('Fetch Stats Error:', err);
    }
  }, [leadScope]);

  // Fetch Leads List
  const fetchLeads = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);

      const searchDigits = search.replace(/\D/g, '');
      const isFullPhoneLookup = searchDigits.length >= 10;

      const params = {
        page,
        limit: 15,
        search: search.trim() || undefined,
        scope: isFullPhoneLookup ? 'all' : leadScope,
        employeeId: !isFullPhoneLookup && leadScope === 'my' ? 'my' : undefined,
        status: isFullPhoneLookup ? undefined : (selectedStatus !== 'all' ? selectedStatus : undefined),
        purchasePurpose: isFullPhoneLookup ? undefined : (selectedPurpose !== 'all' ? selectedPurpose : undefined),
        followUpFilter: isFullPhoneLookup ? undefined : (followUpFilter !== 'all' ? followUpFilter : undefined),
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
  }, [page, search, leadScope, selectedStatus, selectedPurpose, followUpFilter, startDate, endDate]);

  useEffect(() => {
    fetchStats();
    fetchLeads();
    API.get('/stoves')
      .then(res => setAllStoves(res.data?.stoves || []))
      .catch(err => console.error('Failed to load stoves', err));
  }, [fetchStats, fetchLeads]);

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

  // Reset all filters
  const handleResetFilters = () => {
    setSearch('');
    setSelectedStatus('all');
    setSelectedPurpose('all');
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

  const handleLeadSaved = (savedLead, action) => {
    fetchStats();
    if (savedLead?._id && action !== 'create') {
      setLeads((prev) =>
        prev.map((l) => (l._id === savedLead._id ? { ...l, ...savedLead } : l))
      );
    } else {
      fetchLeads({ silent: true });
    }
  };

  return (
    <div className="space-y-3.5 pb-10">
      {/* Compact Header Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Marketing Leads
          </h1>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setLeadScope('my');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                leadScope === 'my'
                  ? 'bg-[#DC2C2B] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>Assigned to Me</span>
              <span className={`text-[11px] px-1.5 rounded ${
                leadScope === 'my' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
              }`}>
                {stats.myAssignedLeads || 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLeadScope('all');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                leadScope === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>All Company</span>
              <span className={`text-[11px] px-1.5 rounded ${
                leadScope === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
              }`}>
                {stats.totalLeads}
              </span>
            </button>
          </div>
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
            className="h-9 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-200 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Check live stove & product stock (highest stock first)"
          >
            <Package className="w-3.5 h-3.5 text-emerald-600" />
            <span>Live Stock</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/employee/stoves')}
            className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 text-[#DC2C2B]" />
            <span>Stove Media</span>
          </button>

          <button
            onClick={() => {
              setEditingLead(null);
              setIsAddModalOpen(true);
            }}
            className="h-9 px-3.5 bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      {/* Live High-Stock Quick Strip */}
      <HighStockStrip onOpenModal={() => setIsQuickStockOpen(true)} />

      {/* Forwarded For You Priority Strip (Ultra-Compact 1-Line Bar) */}
      {Array.isArray(stats.forwardedForYou) && stats.forwardedForYou.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg px-3 py-1.5 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950 shrink-0">
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#DC2C2B]" />
                <span>Forwarded For You ({stats.forwardedForYou.length})</span>
              </div>
              {!showForwardedList && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {stats.forwardedForYou.slice(0, 4).map((fLead) => (
                    <button
                      key={fLead._id}
                      type="button"
                      onClick={() => setSelectedLeadIdForDetails(fLead._id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-amber-100 border border-amber-200 text-[11px] font-semibold text-slate-900 cursor-pointer"
                      title={`Click to update ${fLead.customerName} (${fLead.phoneNumber})`}
                    >
                      <span className="truncate max-w-[95px]">{fLead.customerName}</span>
                      {fLead.preferredLanguage && (
                        <span className="text-[10px] font-bold text-[#DC2C2B]">
                          ({fLead.preferredLanguage})
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowForwardedList((prev) => !prev)}
              className="px-2.5 py-0.5 rounded bg-white hover:bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-950 cursor-pointer shrink-0"
            >
              {showForwardedList ? 'Hide' : 'View All'}
            </button>
          </div>

          {showForwardedList && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
              {stats.forwardedForYou.map((fLead) => {
                const showCustomNote = fLead.forwardReason && !fLead.forwardReason.startsWith('Language:');
                return (
                  <div
                    key={fLead._id}
                    className="bg-white border border-amber-200 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 truncate max-w-[115px]">
                          {fLead.customerName}
                        </span>
                        {fLead.preferredLanguage && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                            {fLead.preferredLanguage}
                          </span>
                        )}
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-medium truncate max-w-[95px]">
                          {fLead.forwardedFromName || 'Team'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px]">
                        <a
                          href={`tel:${fLead.phoneNumber}`}
                          className="font-mono font-semibold text-[#DC2C2B] hover:underline"
                        >
                          {formatPhoneNumber(fLead.phoneNumber)}
                        </a>
                        {fLead.customerLocation && (
                          <span className="text-slate-600 truncate">• {fLead.customerLocation}</span>
                        )}
                      </div>

                      {showCustomNote && (
                        <p className="text-[10px] text-slate-600 truncate" title={fLead.forwardReason}>
                          {fLead.forwardReason}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedLeadIdForDetails(fLead._id)}
                      className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Update
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Commercial CRM Colored KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <button
          type="button"
          onClick={() => { setSelectedStatus('all'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-slate-100/90 px-3 py-2.5 rounded-xl border border-slate-200 border-l-4 border-l-slate-800 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'all' && followUpFilter === 'all' ? 'ring-1 ring-slate-400' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Total</span>
            <Target className="w-3.5 h-3.5 text-slate-700 shrink-0" />
          </div>
          <p className="text-xl font-black text-slate-950 tabular-nums mt-0.5 leading-none">{stats.totalLeads}</p>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('New Lead'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-blue-50 px-3 py-2.5 rounded-xl border border-blue-200 border-l-4 border-l-blue-600 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'New Lead' ? 'ring-1 ring-blue-500' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">New</span>
            <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          </div>
          <p className="text-xl font-black text-blue-900 tabular-nums mt-0.5 leading-none">{stats.newLeads}</p>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Direct Visit'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-purple-50 px-3 py-2.5 rounded-xl border border-purple-200 border-l-4 border-l-purple-600 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'Direct Visit' ? 'ring-1 ring-purple-500' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold text-purple-800 uppercase tracking-wider truncate">Direct Visit</span>
            <MapPin className="w-3.5 h-3.5 text-purple-600 shrink-0" />
          </div>
          <p className="text-xl font-black text-purple-950 tabular-nums mt-0.5 leading-none">{stats.directVisitLeads || 0}</p>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Interested'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-amber-50 px-3 py-2.5 rounded-xl border border-amber-200 border-l-4 border-l-amber-500 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'Interested' ? 'ring-1 ring-amber-500' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">Interested</span>
            <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          </div>
          <p className="text-xl font-black text-amber-950 tabular-nums mt-0.5 leading-none">{stats.interestedLeads}</p>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Follow-up Required'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-rose-50 px-3 py-2.5 rounded-xl border border-rose-200 border-l-4 border-l-[#DC2C2B] shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'Follow-up Required' ? 'ring-1 ring-[#DC2C2B]' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider">Follow-up</span>
            <Clock className="w-3.5 h-3.5 text-[#DC2C2B] shrink-0" />
          </div>
          <p className="text-xl font-black text-rose-950 tabular-nums mt-0.5 leading-none">{stats.followUpRequiredLeads}</p>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Converted'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-emerald-50 px-3 py-2.5 rounded-xl border border-emerald-200 border-l-4 border-l-emerald-600 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'Converted' ? 'ring-1 ring-emerald-500' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">Converted</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </div>
          <p className="text-xl font-black text-emerald-950 tabular-nums mt-0.5 leading-none">{stats.convertedLeads}</p>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Delivered'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-gradient-to-br from-white to-teal-50 px-3 py-2.5 rounded-xl border border-teal-200 border-l-4 border-l-teal-600 shadow-xs hover:shadow-sm transition-all cursor-pointer ${
            selectedStatus === 'Delivered' ? 'ring-1 ring-teal-500' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold text-teal-800 uppercase tracking-wider">Delivered</span>
            <Truck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
          </div>
          <p className="text-xl font-black text-teal-950 tabular-nums mt-0.5 leading-none">{stats.deliveredLeads || 0}</p>
        </button>
      </div>

      {/* Slim Follow-up Alert Bar */}
      {(stats.overdueFollowUps > 0 || stats.todayFollowUps > 0) && (
        <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="font-bold text-slate-900">Follow-up Reminders:</span>
            {stats.overdueFollowUps > 0 && (
              <span className="font-bold text-rose-700">
                {stats.overdueFollowUps} Overdue
              </span>
            )}
            {stats.todayFollowUps > 0 && (
              <span className="font-semibold text-amber-800">
                {stats.todayFollowUps} Scheduled Today
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {stats.overdueFollowUps > 0 && (
              <button
                onClick={() => {
                  setFollowUpFilter('overdue');
                  setPage(1);
                }}
                className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                Overdue Leads
              </button>
            )}
            {stats.todayFollowUps > 0 && (
              <button
                onClick={() => {
                  setFollowUpFilter('today');
                  setPage(1);
                }}
                className="px-2.5 py-1 text-[11px] font-bold rounded-md bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
              >
                Today&apos;s Calls
              </button>
            )}
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200/90 shadow-xs space-y-2.5">
        {/* Row 1: Search & Dropdowns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Free text search */}
          <div className="relative md:col-span-6">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by customer name, phone, city, stove..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="input-saas w-full pl-10 text-xs sm:text-sm py-2"
            />
          </div>

          {/* Lead Status Filter */}
          <div className="md:col-span-3">
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
              className="input-saas w-full text-xs sm:text-sm py-2 font-medium text-slate-700"
            >
              <option value="all">All Lead Statuses</option>
              {LEAD_STATUSES.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Purchase Purpose Filter */}
          <div className="md:col-span-3">
            <select
              value={selectedPurpose}
              onChange={(e) => {
                setSelectedPurpose(e.target.value);
                setPage(1);
              }}
              className="input-saas w-full text-xs sm:text-sm py-2 font-medium text-slate-700"
            >
              <option value="all">All Purchase Purposes</option>
              {PURCHASE_PURPOSES.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Follow-up Tabs, Date Range & Reset */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
          {/* Follow-up Quick Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] mr-1">Follow-up:</span>
            {[
              { id: 'all', label: 'All Leads' },
              { id: 'overdue', label: `Overdue (${stats.overdueFollowUps})`, highlight: stats.overdueFollowUps > 0 },
              { id: 'today', label: `Today (${stats.todayFollowUps})`, highlight: stats.todayFollowUps > 0 },
              { id: 'upcoming', label: `Upcoming (${stats.upcomingFollowUps})` }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setFollowUpFilter(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                  followUpFilter === tab.id
                    ? 'bg-[#DC2C2B] text-white shadow-2xs'
                    : tab.highlight
                    ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Date Range & Clear Filters */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 shrink-0">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="input-saas text-xs py-1 px-2.5 max-w-[140px]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 shrink-0">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="input-saas text-xs py-1 px-2.5 max-w-[140px]"
              />
            </div>

            {(search || selectedStatus !== 'all' || selectedPurpose !== 'all' || followUpFilter !== 'all' || startDate || endDate) && (
              <button
                onClick={handleResetFilters}
                className="text-xs text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 transition-colors px-2 py-1 rounded-lg hover:bg-rose-50 border border-rose-200"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Leads Table Container */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-slate-500 space-y-2">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-[#DC2C2B]" />
            <p className="text-xs font-semibold">Loading customer leads...</p>
          </div>
        ) : error ? (
          <div className="p-12 text-center text-rose-600 space-y-2">
            <AlertCircle className="w-8 h-8 mx-auto" />
            <p className="text-sm font-semibold">{error}</p>
          </div>
        ) : leads.length === 0 ? (
          <div className="p-16 text-center text-slate-500 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Target className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800">No Customer Leads Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {search || selectedStatus !== 'all' || followUpFilter !== 'all'
                ? 'No leads matched your filter criteria. Try clearing search or filters.'
                : 'You have not added any customer leads yet. Click "+ Add New Lead" to replace Excel tracking.'}
            </p>
            <button
              onClick={() => {
                setEditingLead(null);
                setIsAddModalOpen(true);
              }}
              className="px-4 py-2 bg-[#DC2C2B] text-white text-xs font-bold rounded-xl shadow-xs hover:bg-[#B91C1C] transition-all"
            >
              + Add First Lead
            </button>
          </div>
        ) : (
          <div className="w-full space-y-3">
            {leads.map((lead) => {
              const isTerminal = ['Converted', 'Not Interested'].includes(lead.status);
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
                            onClick={() => handleCopyPhone(formatPhoneNumber(lead.phoneNumber), lead._id)}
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
                      <LeadStatusBadge status={lead.status} />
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
                            {(lead.assignedTo?.name || lead.createdByName || 'D')[0].toUpperCase()}
                          </div>
                        )}
                        <div className="font-bold text-slate-900">
                          {lead.assignedTo?.name || lead.createdByName || 'Direct'}
                        </div>
                      </div>
                      {(lead.preferredLanguage || lead.forwardedFromName) && (
                        <div className="text-xs font-semibold text-amber-800 mt-0.5">
                          {String(lead.assignedTo?._id || lead.assignedTo) === String(user?._id)
                            ? 'Forwarded For You'
                            : 'Forwarded'}
                          {lead.preferredLanguage ? ` (${lead.preferredLanguage})` : ''}
                          {lead.forwardedFromName ? ` from ${lead.forwardedFromName}` : ''}
                        </div>
                      )}
                      {lead.pendingForward?.status === 'Pending' && (
                        <div className="text-xs font-semibold text-blue-800 mt-0.5">
                          Pending Forward → {lead.pendingForward.targetEmployeeName} ({lead.pendingForward.language})
                        </div>
                      )}
                    </div>

                    {/* Purpose & Stove */}
                    <div className="min-w-0 md:px-4">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
                        Purpose &amp; Stove
                      </div>
                      <div className="font-semibold text-slate-900">
                        {lead.purchasePurpose || 'General'}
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
                                setSelectedStoveForMedia(product?.productId || product?.id || lead.stoveModel);
                                setSelectedCustomerPhoneForMedia(lead.phoneNumber || lead.normalizedPhone || lead.phone || '');
                                setSelectedCustomerNameForMedia(lead.customerName || lead.name || '');
                                setIsStoveMediaViewerOpen(true);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#DC2C2B] hover:underline cursor-pointer"
                              title="View photos & demo videos"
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
                              title="Share stove specs & photo directly to customer's WhatsApp"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </button>
                          </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Remarks, Payment & Delivery */}
                    <div className="min-w-0 md:pl-4">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1">
                        Notes &amp; Payment
                      </div>
                      {lead.remarks ? (
                        <p className="text-[13px] text-slate-800 font-medium break-words" title={lead.remarks}>
                          {lead.remarks}
                        </p>
                      ) : (
                        <p className="text-[13px] text-slate-500">No remarks yet</p>
                      )}
                      <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                        {((lead.fulfillmentStatus && lead.fulfillmentStatus !== 'None') || lead.linkedOrderId) && (() => {
                          const stage = lead.fulfillmentStatus && lead.fulfillmentStatus !== 'None' ? lead.fulfillmentStatus : 'Requirement';
                          return (
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded font-bold border ${
                                stage === 'Delivered'
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                  : stage === 'InTransit'
                                  ? 'bg-violet-100 text-violet-900 border-violet-300'
                                  : stage === 'ProofUploaded'
                                  ? 'bg-blue-100 text-blue-900 border-blue-300'
                                  : 'bg-amber-100 text-amber-900 border-amber-300'
                              }`}
                            >
                              {stage === 'Delivered'
                                ? '✅ Delivered'
                                : stage === 'InTransit'
                                ? `🚚 In Transit${lead.deliveryDetails?.trackingNumber ? ` (${lead.deliveryDetails.trackingNumber})` : ''}`
                                : stage === 'ProofUploaded'
                                ? '📦 Ready for Add Courier'
                                : '⏳ Waiting for Inventory Team (Proof)'}
                            </span>
                          );
                        })()}
                        {lead.paymentDetails?.amountPaid > 0 && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-emerald-900 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded font-bold">
                            <span>💰 ₹{Number(lead.paymentDetails.amountPaid).toLocaleString('en-IN')}</span>
                            <span className="font-semibold text-[10px] text-emerald-800">
                              {lead.paymentDetails.paymentStatus === 'Fully Paid' ? 'Full' : 'Adv'}
                            </span>
                            {lead.paymentDetails.paymentProofUrl && (
                              <a
                                href={getLeadPaymentProofUrl(lead.paymentDetails.paymentProofUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-800 hover:text-emerald-950 ml-0.5"
                                title="View payment proof screenshot"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        )}
                        {lead.deliveryDetails?.deliveryMethod && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-blue-900 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded font-bold">
                            <Truck className="w-3 h-3 text-blue-700" />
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
                            <FileText className="w-3 h-3 text-emerald-700" />
                            <span>Bill Attached</span>
                            <ExternalLink className="w-3 h-3 text-emerald-700" />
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
                      title="View Details & Update Status"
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
                      disabled={lead.pendingForward?.status === 'Pending'}
                      onClick={() => setForwardingLead(lead)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-40 rounded-lg transition-colors shadow-2xs cursor-pointer disabled:cursor-not-allowed"
                      title={
                        lead.pendingForward?.status === 'Pending'
                          ? 'Forward request pending Admin approval'
                          : 'Request forward to another colleague (language transfer)'
                      }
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
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        {leads.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div>
              Showing <strong className="text-slate-900">{leads.length}</strong> of{' '}
              <strong className="text-slate-900">{totalRecords}</strong> customer leads
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition-colors flex items-center gap-1 font-semibold"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>

              <span className="px-2 font-bold text-slate-800">
                Page {page} of {totalPages}
              </span>

              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition-colors flex items-center gap-1 font-semibold"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <LeadModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingLead(null);
        }}
        onSaved={handleLeadSaved}
        lead={editingLead}
        isAdmin={false}
        currentUser={user}
      />

      {/* Lead Details & Customer Interaction History Modal */}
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
        isAdmin={false}
      />

      {/* Stove Media Viewer Modal for Staff */}
      <StoveMediaViewerModal
        isOpen={isStoveMediaViewerOpen}
        onClose={() => setIsStoveMediaViewerOpen(false)}
        stoveNameOrId={selectedStoveForMedia}
        customerPhone={selectedCustomerPhoneForMedia}
        customerName={selectedCustomerNameForMedia}
      />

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

      {/* Daily Calling Number Modal */}
      {isCallingModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => todayCallingNumber && setIsCallingModalOpen(false)}>
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-sm overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Today&apos;s Calling Number</h3>
              {todayCallingNumber && (
                <button type="button" onClick={() => setIsCallingModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <form onSubmit={handleSaveCallingNumber} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1.5">
                  Which company number are you using to call customers today?
                </label>
                <input
                  type="text"
                  required
                  value={callingNumberInput}
                  onChange={(e) => setCallingNumberInput(e.target.value)}
                  placeholder="Enter calling phone number"
                  className="input-saas w-full text-sm py-2 font-medium text-slate-900"
                  autoFocus
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                {todayCallingNumber && (
                  <button
                    type="button"
                    onClick={() => setIsCallingModalOpen(false)}
                    className="px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingCallingNumber || !callingNumberInput.trim()}
                  className="px-4 py-1.5 rounded-md bg-[#DC2C2B] hover:bg-[#B91C1C] text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {savingCallingNumber ? 'Saving...' : 'Save Number'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <PaymentQrModal isOpen={isPaymentQrOpen} onClose={() => setIsPaymentQrOpen(false)} />
      <QuickStockModal isOpen={isQuickStockOpen} onClose={() => setIsQuickStockOpen(false)} />
    </div>
  );
};

export default EmployeeMarketingLeads;

