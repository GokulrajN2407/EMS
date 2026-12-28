import React, { useState, useEffect, useContext, useCallback, useMemo } from 'react';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import CoiLeadStatusBadge from '../components/CoiLeadStatusBadge';
import CoiLeadModal, { COI_LEAD_STATUSES, COI_LEAD_TYPES } from '../components/CoiLeadModal';
import CoiLeadDetailsModal from '../components/CoiLeadDetailsModal';
import { exportToExcel } from '../utils/excelExport';
import { generateCoiReportPdf } from '../utils/coiReportPdf';
import { formatPhoneNumber } from '../utils/phoneUtils';
import { 
  GraduationCap, 
  Plus, 
  Search, 
  Filter, 
  Phone, 
  MapPin, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  DollarSign, 
  User, 
  Copy, 
  Check, 
  ChevronLeft, 
  ChevronRight, 
  RefreshCw, 
  X, 
  FileSpreadsheet, 
  Download, 
  AlertCircle, 
  Edit, 
  Trash2, 
  Loader2,
  FileText,
  Briefcase,
  Users
} from 'lucide-react';

const CoiTrainerLeadsPage = () => {
  const { user } = useContext(AuthContext);
  const isAdmin = user?.role === 'admin';

  const isCoiOrAdmin =
    isAdmin ||
    (user?.department || '').toLowerCase().includes('coi') ||
    (user?.department || '').toLowerCase().includes('information') ||
    (user?.department || '').toLowerCase().includes('hr') ||
    (user?.designation || '').toLowerCase().includes('hr') ||
    (user?.designation || '').toLowerCase().includes('pr') ||
    (user?.designation || '').toLowerCase().includes('information');

  // Leads & Stats state
  const [leads, setLeads] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [stats, setStats] = useState({
    totalLeads: 0,
    newInquiry: 0,
    screening: 0,
    interviewScheduled: 0,
    demoSession: 0,
    shortlisted: 0,
    salaryNegotiation: 0,
    hired: 0,
    completed: 0,
    onHold: 0,
    rejected: 0,
    activeInPipeline: 0,
    hiringSuccessRate: 0,
    overdueFollowUps: 0,
    todayFollowUps: 0,
    upcomingFollowUps: 0
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  // Filters state
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCompany, setSelectedCompany] = useState('all');
  const [selectedTrainerCategory, setSelectedTrainerCategory] = useState('all');
  const [selectedTretQualified, setSelectedTretQualified] = useState('all');
  const [selectedLeadType, setSelectedLeadType] = useState('all');
  const [selectedAssignedTo, setSelectedAssignedTo] = useState('all');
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

  // Clipboard copy state
  const [copiedId, setCopiedId] = useState(null);

  // Distinct statuses extracted from loaded leads
  const availableStatuses = useMemo(() => {
    const set = new Set(COI_LEAD_STATUSES);
    leads.forEach(l => {
      if (l.status && l.status.trim()) set.add(l.status.trim());
    });
    return Array.from(set);
  }, [leads]);

  // Fetch employees list for Assigned Person filter
  useEffect(() => {
    API.get('/coi-leads/employees')
      .then(res => setEmployees(res.data || []))
      .catch(err => console.error('Failed to load employees:', err));
  }, []);

  // Fetch Stats
  const fetchStats = useCallback(async () => {
    try {
      const params = {
        assignedTo: selectedAssignedTo !== 'all' ? selectedAssignedTo : undefined,
        company: selectedCompany !== 'all' ? selectedCompany : undefined,
        trainerCategory: selectedTrainerCategory !== 'all' ? selectedTrainerCategory : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined
      };
      const res = await API.get('/coi-leads/stats', { params });
      setStats(res.data);
    } catch (err) {
      console.error('Fetch COI Stats Error:', err);
    }
  }, [selectedAssignedTo, selectedCompany, selectedTrainerCategory, startDate, endDate]);

  // Fetch Leads List
  const fetchLeads = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit: 15,
        search: search.trim() || undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        company: selectedCompany !== 'all' ? selectedCompany : undefined,
        trainerCategory: selectedTrainerCategory !== 'all' ? selectedTrainerCategory : undefined,
        tretQualified: selectedTretQualified !== 'all' ? selectedTretQualified : undefined,
        leadType: selectedLeadType !== 'all' ? selectedLeadType : undefined,
        assignedTo: selectedAssignedTo !== 'all' ? selectedAssignedTo : undefined,
        followUpFilter: followUpFilter !== 'all' ? followUpFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      };

      const res = await API.get('/coi-leads', { params });
      setLeads(res.data.leads || []);
      setTotalPages(res.data.pagination?.pages || 1);
      setTotalRecords(res.data.pagination?.total || 0);
    } catch (err) {
      console.error('Fetch COI Leads Error:', err);
      setError(err.response?.data?.message || 'Failed to load trainer leads.');
    } finally {
      setLoading(false);
    }
  }, [page, search, selectedStatus, selectedCompany, selectedTrainerCategory, selectedTretQualified, selectedLeadType, selectedAssignedTo, followUpFilter, startDate, endDate]);

  useEffect(() => {
    fetchStats();
    fetchLeads();
  }, [fetchStats, fetchLeads]);

  const handleResetFilters = () => {
    setSearch('');
    setSelectedStatus('all');
    setSelectedCompany('all');
    setSelectedTrainerCategory('all');
    setSelectedTretQualified('all');
    setSelectedLeadType('all');
    setSelectedAssignedTo('all');
    setFollowUpFilter('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const handleCopyPhone = (phone, id) => {
    navigator.clipboard.writeText(formatPhoneNumber(phone));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDeleteLead = async (id, name) => {
    if (!window.confirm(`Are you sure you want to permanently delete trainer lead for "${name}"?`)) {
      return;
    }

    try {
      setDeletingId(id);
      await API.delete(`/coi-leads/${id}`);
      fetchStats();
      fetchLeads();
    } catch (err) {
      console.error('Delete Lead Error:', err);
      alert(err.response?.data?.message || 'Failed to delete trainer lead.');
    } finally {
      setDeletingId(null);
    }
  };

  // 1. Export as Excel (.xlsx)
  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const params = {
        limit: 'all',
        search: search.trim() || undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        company: selectedCompany !== 'all' ? selectedCompany : undefined,
        trainerCategory: selectedTrainerCategory !== 'all' ? selectedTrainerCategory : undefined,
        tretQualified: selectedTretQualified !== 'all' ? selectedTretQualified : undefined,
        leadType: selectedLeadType !== 'all' ? selectedLeadType : undefined,
        assignedTo: selectedAssignedTo !== 'all' ? selectedAssignedTo : undefined,
        followUpFilter: followUpFilter !== 'all' ? followUpFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      };

      const res = await API.get('/coi-leads', { params });
      const exportList = res.data.leads || [];

      if (exportList.length === 0) {
        alert('No trainer leads available to export for current filters.');
        return;
      }

      const formattedData = exportList.map((item, index) => {
        const contactDate = item.initialContactDate
          ? new Date(item.initialContactDate)
          : (item.createdAt ? new Date(item.createdAt) : null);

        const formattedDate = contactDate
          ? `${contactDate.toLocaleDateString('en-IN')} ${contactDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`
          : 'N/A';

        const salaryDisplay = item.salaryAmount && Number(item.salaryAmount) > 0
          ? `₹${Number(item.salaryAmount).toLocaleString('en-IN')} / ${item.salaryType || 'Month'}`
          : (item.salaryRemarks || 'Negotiable');

        return {
          'S.No': index + 1,
          'Trainer Name': item.trainerName || '',
          'Target Company': item.company || 'The SM Groups',
          'Trainer Category': item.trainerCategory || 'New Trainer',
          'Contact Phone': formatPhoneNumber(item.phoneNumber),
          'Email': item.email || '',
          'Aadhaar Number': item.aadharNumber || '',
          'PAN Number': item.panNumber || '',
          'TRET Qualified': item.tretQualified || 'Not Qualified',
          'Location': item.location || 'N/A',
          'Lead Type': item.leadType || 'Trainer Hiring',
          'Assigned Person (Who Spoke)': item.assignedPersonName || item.assignedTo?.name || 'COI Team',
          'Staff ID': item.assignedPersonStaffId || item.assignedTo?.employeeId || '',
          'First Spoke (Date & Time)': formattedDate,
          'Current Status': item.status || 'New',
          'Salary Amount & Basis': salaryDisplay,
          'Salary Discussion Notes': item.salaryRemarks || '',
          'Experience': item.experienceYears || '',
          'Next Follow-up Date': item.nextFollowUpDate
            ? new Date(item.nextFollowUpDate).toLocaleDateString('en-IN')
            : 'None',
          'Discussion Remarks': item.remarks || '',
          'Total Follow-ups': item.interactionHistory?.length || 0,
          'Record Created Date': item.createdAt
            ? new Date(item.createdAt).toLocaleDateString('en-IN')
            : ''
        };
      });

      const dateTag = new Date().toISOString().split('T')[0];
      const filename = `THE_SM_GROUPS_COI_Trainer_Leads_${dateTag}`;
      exportToExcel(formattedData, filename, 'Trainer Leads');
    } catch (err) {
      console.error('Export Excel Error:', err);
      alert('Failed to export trainer leads to Excel.');
    } finally {
      setExporting(false);
    }
  };

  // 2. Export as PDF (.pdf)
  const handleExportPdf = async () => {
    try {
      setExporting(true);
      const params = {
        limit: 'all',
        search: search.trim() || undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        company: selectedCompany !== 'all' ? selectedCompany : undefined,
        trainerCategory: selectedTrainerCategory !== 'all' ? selectedTrainerCategory : undefined,
        tretQualified: selectedTretQualified !== 'all' ? selectedTretQualified : undefined,
        leadType: selectedLeadType !== 'all' ? selectedLeadType : undefined,
        assignedTo: selectedAssignedTo !== 'all' ? selectedAssignedTo : undefined,
        followUpFilter: followUpFilter !== 'all' ? followUpFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      };

      const res = await API.get('/coi-leads', { params });
      const exportList = res.data.leads || [];

      if (exportList.length === 0) {
        alert('No trainer leads available to generate PDF report.');
        return;
      }

      generateCoiReportPdf(exportList, {
        generatedBy: user?.name || 'COI Representative',
        filterDescription: selectedStatus !== 'all' ? `Status: ${selectedStatus}` : 'All Statuses'
      });
    } catch (err) {
      console.error('Export PDF Error:', err);
      alert('Failed to generate PDF report.');
    } finally {
      setExporting(false);
    }
  };

  if (!isCoiOrAdmin) {
    return (
      <div className="min-h-[55vh] flex flex-col items-center justify-center text-center p-8 bg-white rounded-3xl border border-slate-200/90 shadow-xs space-y-4 max-w-md mx-auto my-12 animate-fade-in">
        <div className="w-16 h-16 rounded-2xl bg-red-50 text-[#DC2C2B] flex items-center justify-center">
          <GraduationCap className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-black text-slate-900 tracking-tight">Access Restricted</h2>
        <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
          The COI Trainer Hiring & Leads module is exclusively accessible to members of the <strong>COI (Center Of Information)</strong> team and Admin.
        </p>
        <button
          type="button"
          onClick={() => window.location.href = '/employee'}
          className="px-5 py-2.5 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs"
        >
          Return to Workspace
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* 1. Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            COI Trainer Leads
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track trainer inquiries, follow-ups, remuneration, and hiring status
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting}
            className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            {exporting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#DC2C2B]" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting}
            className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingLead(null);
              setIsAddModalOpen(true);
            }}
            className="h-9 px-4 bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Register Trainer</span>
          </button>
        </div>
      </div>

      {/* 2. Clickable KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <button
          type="button"
          onClick={() => { setSelectedStatus('all'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-white p-3.5 rounded-lg border transition-all cursor-pointer ${
            selectedStatus === 'all' && followUpFilter === 'all'
              ? 'border-slate-300 shadow-xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Profiles</span>
            <Users className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{stats.totalLeads}</div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('First Talk'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-white p-3.5 rounded-lg border transition-all cursor-pointer ${
            selectedStatus === 'First Talk'
              ? 'border-indigo-400 ring-1 ring-indigo-100 shadow-xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">First Talk</span>
            <Phone className="w-3.5 h-3.5 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{stats.screening}</div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Interview Scheduled'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-white p-3.5 rounded-lg border transition-all cursor-pointer ${
            selectedStatus === 'Interview Scheduled'
              ? 'border-amber-400 ring-1 ring-amber-100 shadow-xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Interviews</span>
            <Calendar className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{stats.interviewScheduled + stats.demoSession}</div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Shortlisted'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-white p-3.5 rounded-lg border transition-all cursor-pointer ${
            selectedStatus === 'Shortlisted'
              ? 'border-cyan-400 ring-1 ring-cyan-100 shadow-xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Shortlisted</span>
            <Briefcase className="w-3.5 h-3.5 text-cyan-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{stats.shortlisted}</div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Salary Negotiation'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-white p-3.5 rounded-lg border transition-all cursor-pointer ${
            selectedStatus === 'Salary Negotiation'
              ? 'border-orange-400 ring-1 ring-orange-100 shadow-xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Salary Talk</span>
            <DollarSign className="w-3.5 h-3.5 text-orange-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{stats.salaryNegotiation}</div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('all'); setFollowUpFilter('overdue'); setPage(1); }}
          className={`text-left bg-white p-3.5 rounded-lg border transition-all cursor-pointer ${
            followUpFilter === 'overdue'
              ? 'border-rose-400 ring-1 ring-rose-100 shadow-xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Follow-up</span>
            <Clock className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-bold text-slate-900 tabular-nums">{stats.todayFollowUps + stats.overdueFollowUps}</span>
            {stats.overdueFollowUps > 0 && (
              <span className="text-[11px] font-semibold text-rose-600">
                {stats.overdueFollowUps} overdue
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => { setSelectedStatus('Hired / Confirmed'); setFollowUpFilter('all'); setPage(1); }}
          className={`text-left bg-white p-3.5 rounded-lg border transition-all cursor-pointer ${
            selectedStatus === 'Hired / Confirmed'
              ? 'border-emerald-400 ring-1 ring-emerald-100 shadow-xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Hired</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-bold text-slate-900 tabular-nums">{stats.hired}</span>
            <span className="text-[11px] font-medium text-emerald-700">{stats.hiringSuccessRate}%</span>
          </div>
        </button>
      </div>

      {/* 3. Unified Table Container */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {/* Filter Toolbar */}
        <div className="p-3.5 border-b border-slate-200 bg-slate-50/50 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search trainer, phone, PAN..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="input-saas w-full pl-8 text-xs py-1.5 bg-white"
              />
            </div>

            <select
              value={selectedAssignedTo}
              onChange={(e) => {
                setSelectedAssignedTo(e.target.value);
                setPage(1);
              }}
              className="input-saas w-full text-xs py-1.5 bg-white text-slate-700 font-medium"
            >
              <option value="all">All Coordinators</option>
              {employees.map(emp => (
                <option key={emp._id} value={emp._id}>
                  {emp.name} ({emp.employeeId})
                </option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
              className="input-saas w-full text-xs py-1.5 bg-white text-slate-700 font-medium"
            >
              <option value="all">All Statuses</option>
              {availableStatuses.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={selectedCompany}
              onChange={(e) => {
                setSelectedCompany(e.target.value);
                setPage(1);
              }}
              className="input-saas w-full text-xs py-1.5 bg-white text-slate-700 font-medium"
            >
              <option value="all">All Companies</option>
              <option value="The SM Groups">The SM Groups</option>
              <option value="Chemy Reach Pvt Ltd">Chemy Reach Pvt Ltd</option>
            </select>

            <select
              value={selectedTrainerCategory}
              onChange={(e) => {
                setSelectedTrainerCategory(e.target.value);
                setPage(1);
              }}
              className="input-saas w-full text-xs py-1.5 bg-white text-slate-700 font-medium"
            >
              <option value="all">All Trainer Types</option>
              <option value="New Trainer">New Trainer</option>
              <option value="Old Trainer">Old Trainer</option>
            </select>

            <select
              value={selectedTretQualified}
              onChange={(e) => {
                setSelectedTretQualified(e.target.value);
                setPage(1);
              }}
              className="input-saas w-full text-xs py-1.5 bg-white text-slate-700 font-medium"
            >
              <option value="all">All TRET Status</option>
              <option value="Qualified">TRET Qualified</option>
              <option value="Not Qualified">Not Qualified</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-slate-600 font-medium mr-1">Follow-up:</span>
              {[
                { id: 'all', label: `All (${stats.totalLeads})` },
                { id: 'overdue', label: `Overdue (${stats.overdueFollowUps})` },
                { id: 'today', label: `Today (${stats.todayFollowUps})` },
                { id: 'upcoming', label: `Upcoming (${stats.upcomingFollowUps})` }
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
                <span className="text-slate-600">From</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  className="input-saas text-xs py-1 px-2 bg-white w-[130px]"
                />
                <span className="text-slate-600">To</span>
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

              {(search || selectedStatus !== 'all' || selectedCompany !== 'all' || selectedTrainerCategory !== 'all' || selectedTretQualified !== 'all' || selectedAssignedTo !== 'all' || followUpFilter !== 'all' || startDate || endDate) && (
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

        {/* Trainer Leads Table */}
        {loading ? (
          <div className="p-16 text-center text-slate-500 space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#DC2C2B]" />
            <p className="text-xs font-medium">Loading COI trainer leads...</p>
          </div>
        ) : error ? (
          <div className="p-12 text-center text-rose-600 space-y-2">
            <AlertCircle className="w-6 h-6 mx-auto" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        ) : leads.length === 0 ? (
          <div className="p-16 text-center text-slate-500 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">No trainer leads found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {search || selectedStatus !== 'all' || followUpFilter !== 'all'
                ? 'No trainer records match the filter criteria. Try clearing filters.'
                : 'No trainer hiring leads registered yet. Click Register Trainer to start tracking.'}
            </p>
            <button
              onClick={() => {
                setEditingLead(null);
                setIsAddModalOpen(true);
              }}
              className="mt-2 px-4 py-2 bg-[#DC2C2B] text-white text-xs font-semibold rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
            >
              Register First Trainer
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto bg-slate-50/80 px-3 py-2">
            <table className="w-full text-left border-separate border-spacing-y-2.5 text-xs">
              <thead>
                <tr className="text-xs font-semibold text-slate-600">
                  <th className="pl-4 pr-2 py-1.5 w-10 text-center">#</th>
                  <th className="px-3 py-1.5">Trainer</th>
                  <th className="px-3 py-1.5">Company</th>
                  <th className="px-3 py-1.5">Contact</th>
                  <th className="px-3 py-1.5">Assigned</th>
                  <th className="px-3 py-1.5">First Spoke</th>
                  <th className="px-3 py-1.5">Status</th>
                  <th className="px-3 py-1.5">Salary</th>
                  <th className="px-3 py-1.5">Notes</th>
                  <th className="pr-4 pl-3 py-1.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, idx) => {
                  const serialNo = (page - 1) * 15 + idx + 1;
                  const contactDate = lead.initialContactDate
                    ? new Date(lead.initialContactDate)
                    : (lead.createdAt ? new Date(lead.createdAt) : null);

                  const formattedDate = contactDate
                    ? contactDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                    : 'N/A';

                  const formattedTime = contactDate
                    ? contactDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
                    : '';

                  const salaryDisplay = lead.salaryAmount && Number(lead.salaryAmount) > 0
                    ? `₹${Number(lead.salaryAmount).toLocaleString('en-IN')}`
                    : '';

                  return (
                    <tr
                      key={lead._id}
                      className="bg-white hover:bg-slate-50/60 transition-colors"
                    >
                      {/* S.No */}
                      <td className="pl-4 pr-2 py-3.5 text-center font-medium text-slate-600 tabular-nums border-y border-l border-slate-200 rounded-l-md align-top">
                        {serialNo}
                      </td>

                      {/* Trainer */}
                      <td className="px-3 py-3.5 whitespace-nowrap border-y border-slate-200 align-top">
                        <button
                          type="button"
                          onClick={() => setSelectedLeadIdForDetails(lead._id)}
                          className="font-semibold text-slate-900 hover:text-[#DC2C2B] text-left text-[13px] block cursor-pointer"
                          title={lead.trainerName}
                        >
                          {lead.trainerName}
                        </button>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium border ${
                            lead.trainerCategory === 'Old Trainer'
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}>
                            {lead.trainerCategory === 'Old Trainer' ? 'Old' : 'New'}
                          </span>
                          {lead.tretQualified === 'Qualified' && (
                            <span className="px-1.5 py-0.5 rounded text-[11px] font-medium border bg-amber-50 text-amber-800 border-amber-200">
                              TRET
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Company */}
                      <td className="px-3 py-3.5 whitespace-nowrap border-y border-slate-200 align-top">
                        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border ${
                          lead.company === 'Chemy Reach Pvt Ltd'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : 'bg-red-50 text-[#DC2C2B] border-red-200'
                        }`}>
                          {lead.company || 'The SM Groups'}
                        </span>
                        {lead.leadType && lead.leadType !== 'Trainer Hiring' && (
                          <span className="block text-[11px] text-slate-600 mt-1">
                            {lead.leadType}
                          </span>
                        )}
                      </td>

                      {/* Contact */}
                      <td className="px-3 py-3.5 whitespace-nowrap border-y border-slate-200 align-top">
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`tel:${lead.phoneNumber}`}
                            className="font-medium text-slate-800 hover:text-[#DC2C2B] hover:underline tabular-nums text-xs"
                            title="Click to call"
                          >
                            {formatPhoneNumber(lead.phoneNumber)}
                          </a>
                          <button
                            onClick={() => handleCopyPhone(lead.phoneNumber, lead._id)}
                            className="p-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                            title="Copy phone number"
                          >
                            {copiedId === lead._id ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        {lead.email && (
                          <div className="text-[11px] text-slate-600 truncate max-w-[170px] mt-0.5" title={lead.email}>
                            {lead.email}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-700">
                          {lead.location && (
                            <span className="inline-flex items-center gap-1 font-semibold bg-blue-50 border border-blue-200 text-blue-700 px-1.5 py-0.5 rounded-md">
                              <MapPin className="w-3 h-3 text-blue-600" />
                              {lead.location}
                            </span>
                          )}
                          {lead.aadharNumber && (
                            <span className="text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] tabular-nums">
                              Aadhar: {lead.aadharNumber}
                            </span>
                          )}
                          {lead.panNumber && (
                            <span className="text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                              PAN: {lead.panNumber}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Assigned */}
                      <td className="px-3 py-3.5 whitespace-nowrap border-y border-slate-200 align-top">
                        <span className="font-medium text-xs text-slate-900 block truncate max-w-[130px]" title={lead.assignedPersonName || lead.assignedTo?.name}>
                          {lead.assignedPersonName || lead.assignedTo?.name || 'COI Team'}
                        </span>
                        <span className="text-[11px] text-slate-600 block mt-1">
                          {lead.assignedPersonStaffId || lead.assignedTo?.employeeId || 'Coordinator'}
                        </span>
                      </td>

                      {/* First Spoke */}
                      <td className="px-3 py-3.5 whitespace-nowrap border-y border-slate-200 align-top">
                        <span className="font-medium text-slate-800 block">
                          {formattedDate}
                        </span>
                        {formattedTime && (
                          <span className="text-[11px] text-slate-600 block mt-1 tabular-nums">
                            {formattedTime}
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-3 py-3.5 whitespace-nowrap border-y border-slate-200 align-top">
                        <CoiLeadStatusBadge status={lead.status} />
                      </td>

                      {/* Salary */}
                      <td className="px-3 py-3.5 whitespace-nowrap border-y border-slate-200 align-top">
                        {salaryDisplay ? (
                          <div>
                            <span className="font-semibold text-slate-900 text-xs tabular-nums block">
                              {salaryDisplay}
                            </span>
                            <span className="text-[11px] text-slate-600 block mt-0.5">
                              / {lead.salaryType || 'Monthly'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-600 text-[11px]">
                            {lead.salaryRemarks || 'Negotiable'}
                          </span>
                        )}
                      </td>

                      {/* Notes */}
                      <td className="px-3 py-3.5 min-w-[140px] max-w-[200px] border-y border-slate-200 align-top">
                        <p className="text-xs text-slate-700 line-clamp-2 leading-snug" title={lead.remarks}>
                          {lead.remarks || 'Initial call logged'}
                        </p>
                        {lead.interactionHistory?.length > 1 && (
                          <span className="text-[11px] text-slate-600 font-medium block mt-1">
                            {lead.interactionHistory.length} notes
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="pr-4 pl-3 py-3.5 text-right whitespace-nowrap border-y border-r border-slate-200 rounded-r-md align-top">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedLeadIdForDetails(lead._id)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 rounded border border-slate-200 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Follow-up
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingLead(lead);
                              setIsAddModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            title="Edit Trainer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLead(lead._id, lead.trainerName)}
                              disabled={deletingId === lead._id}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer disabled:opacity-40"
                              title="Delete Lead"
                            >
                              {deletingId === lead._id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {leads.length > 0 && (
          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div>
              Showing <span className="font-semibold text-slate-900">{leads.length}</span> of{' '}
              <span className="font-semibold text-slate-900">{totalRecords}</span> trainer candidates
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

      {/* Add / Edit Trainer Modal */}
      <CoiLeadModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingLead(null);
        }}
        onSaved={() => {
          fetchStats();
          fetchLeads();
        }}
        lead={editingLead}
        currentUser={user}
      />

      {/* Details & Discussion History Timeline Modal */}
      <CoiLeadDetailsModal
        isOpen={Boolean(selectedLeadIdForDetails)}
        onClose={() => setSelectedLeadIdForDetails(null)}
        leadId={selectedLeadIdForDetails}
        onLeadUpdated={() => {
          fetchStats();
          fetchLeads();
        }}
        onEditClick={(leadToEdit) => {
          setSelectedLeadIdForDetails(null);
          setEditingLead(leadToEdit);
          setIsAddModalOpen(true);
        }}
      />
    </div>
  );
};

export default CoiTrainerLeadsPage;
