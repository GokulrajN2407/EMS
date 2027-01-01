import React, { useState, useEffect, useContext, useCallback } from 'react';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import toast from 'react-hot-toast';
import {
  Building2,
  GraduationCap,
  Plus,
  Search,
  ExternalLink,
  Phone,
  Mail,
  MapPin,
  Calendar,
  FileText,
  Upload,
  Eye,
  Pencil,
  Trash2,
  MessageSquarePlus,
  X,
  RefreshCw,
  Clock,
  CheckCircle2,
  Paperclip,
  Download,
  BookOpen
} from 'lucide-react';

const USER_MANUAL_URL = '/manuals/placement-internship-user-manual.pdf';
const USER_MANUAL_FILENAME = 'Placement_And_Internship_Leads_User_Manual.pdf';

const STATUS_LIST = [
  'New',
  'Contacted',
  'Follow-up',
  'Proposal Sent',
  'Interested',
  'Confirmed / MoU',
  'On Hold',
  'Closed / Not Interested'
];

const PRIORITY_LIST = ['Normal', 'High', 'Urgent'];

const STATUS_STYLES = {
  New: 'bg-slate-100 text-slate-800 border-slate-300',
  Contacted: 'bg-sky-50 text-sky-800 border-sky-200',
  'Follow-up': 'bg-amber-50 text-amber-800 border-amber-200',
  'Proposal Sent': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Interested: 'bg-violet-50 text-violet-800 border-violet-200',
  'Confirmed / MoU': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'On Hold': 'bg-orange-50 text-orange-800 border-orange-200',
  'Closed / Not Interested': 'bg-rose-50 text-rose-700 border-rose-200'
};

const getAssetUrl = (url = '') => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  const base = API?.defaults?.baseURL || '';
  const origin = base.replace(/\/api\/?$/, '');
  return `${origin}${url.startsWith('/') ? url : `/${url}`}`;
};

const formatDate = (d) => {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (d) => {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const formatFileSize = (bytes = 0) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const isOverdueDate = (lead) => {
  if (!lead?.nextFollowUpDate) return false;
  if (['Confirmed / MoU', 'Closed / Not Interested'].includes(lead.status)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dt = new Date(lead.nextFollowUpDate);
  dt.setHours(0, 0, 0, 0);
  return dt < today;
};

const emptyForm = (entityType = 'Company') => ({
  entityType,
  name: '',
  websiteUrl: '',
  contactPerson: '',
  designation: '',
  phoneNumber: '',
  email: '',
  location: '',
  domain: '',
  purpose: '',
  expectedCount: '',
  priority: 'Normal',
  status: 'New',
  nextFollowUpDate: '',
  remarks: ''
});

export default function PlacementLeadsPage() {
  const { user } = useContext(AuthContext);
  const isAdmin = user?.role === 'admin';

  const [leads, setLeads] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    companies: 0,
    colleges: 0,
    confirmed: 0,
    followUp: 0,
    interested: 0,
    overdue: 0,
    dueToday: 0,
    upcoming: 0
  });
  const [contributors, setContributors] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [creatorFilter, setCreatorFilter] = useState('all');
  const [followUpFilter, setFollowUpFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [form, setForm] = useState(emptyForm('Company'));
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [saving, setSaving] = useState(false);

  // Follow-up Modal
  const [remarkLead, setRemarkLead] = useState(null);
  const [remarkText, setRemarkText] = useState('');
  const [remarkStatus, setRemarkStatus] = useState('Follow-up');
  const [remarkDate, setRemarkDate] = useState('');
  const [remarkFiles, setRemarkFiles] = useState([]);
  const [savingRemark, setSavingRemark] = useState(false);

  // Details & History Modal
  const [detailLead, setDetailLead] = useState(null);

  // User Manual Popup & Same-Tab PDF Viewer
  const manualStorageKey = `ems_pl_manual_seen_${user?._id || user?.id || user?.employeeId || 'guest'}`;
  const [showManualPrompt, setShowManualPrompt] = useState(false);
  const [showManualPdf, setShowManualPdf] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(manualStorageKey)) {
        setShowManualPrompt(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [manualStorageKey]);

  const dismissManualPrompt = () => {
    try {
      localStorage.setItem(manualStorageKey, '1');
    } catch {
      // ignore
    }
    setShowManualPrompt(false);
  };

  const openManualPdf = () => {
    try {
      localStorage.setItem(manualStorageKey, '1');
    } catch {
      // ignore
    }
    setShowManualPrompt(false);
    setShowManualPdf(true);
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (typeFilter) params.entityType = typeFilter;
      if (statusFilter) params.status = statusFilter;
      if (creatorFilter && creatorFilter !== 'all') params.createdByName = creatorFilter;
      if (followUpFilter) params.followUp = followUpFilter;
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;
      if (search.trim()) params.search = search.trim();

      const [leadsRes, statsRes] = await Promise.all([
        API.get('/placement-leads', { params, headers: { 'x-skip-cache': 'true' } }),
        API.get('/placement-leads/stats', { headers: { 'x-skip-cache': 'true' } })
      ]);

      setLeads(leadsRes.data?.data || []);
      if (statsRes.data?.stats) setStats(statsRes.data.stats);
      setContributors(statsRes.data?.contributors || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load placement & internship leads');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, creatorFilter, followUpFilter, fromDate, toDate, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadData();
    }, 180);
    return () => clearTimeout(t);
  }, [loadData]);

  const openCreateModal = (entityType = 'Company') => {
    setEditingLead(null);
    setForm(emptyForm(entityType));
    setSelectedFiles([]);
    setFormOpen(true);
  };

  const openEditModal = (lead) => {
    setEditingLead(lead);
    setForm({
      entityType: lead.entityType || 'Company',
      name: lead.name || '',
      websiteUrl: lead.websiteUrl || '',
      contactPerson: lead.contactPerson || '',
      designation: lead.designation || '',
      phoneNumber: lead.phoneNumber || '',
      email: lead.email || '',
      location: lead.location || '',
      domain: lead.domain || '',
      purpose: lead.purpose || '',
      expectedCount: lead.expectedCount || '',
      priority: lead.priority || 'Normal',
      status: lead.status || 'New',
      nextFollowUpDate: lead.nextFollowUpDate ? String(lead.nextFollowUpDate).slice(0, 10) : '',
      remarks: ''
    });
    setSelectedFiles([]);
    setFormOpen(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error(`Please enter ${form.entityType} name`);
      return;
    }
    if (!form.purpose.trim()) {
      toast.error('Please enter full purpose details');
      return;
    }

    try {
      setSaving(true);
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== undefined && v !== null) fd.append(k, String(v));
      });
      selectedFiles.forEach((f) => fd.append('documents', f));

      if (editingLead) {
        const res = await API.put(`/placement-leads/${editingLead._id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success(res.data?.message || 'Record updated');
        if (detailLead && detailLead._id === editingLead._id) {
          setDetailLead(res.data?.data || null);
        }
      } else {
        const res = await API.post('/placement-leads', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success(res.data?.message || 'Record added');
      }

      setFormOpen(false);
      setEditingLead(null);
      setSelectedFiles([]);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save record');
    } finally {
      setSaving(false);
    }
  };

  const openRemarkModal = (lead) => {
    setRemarkLead(lead);
    setRemarkStatus(lead.status || 'Follow-up');
    setRemarkDate(lead.nextFollowUpDate ? String(lead.nextFollowUpDate).slice(0, 10) : '');
    setRemarkText('');
    setRemarkFiles([]);
  };

  const handleSaveRemark = async (e) => {
    e.preventDefault();
    if (!remarkLead) return;
    if (!remarkText.trim()) {
      toast.error('Please enter discussion remarks');
      return;
    }
    try {
      setSavingRemark(true);
      const fd = new FormData();
      fd.append('status', remarkStatus);
      fd.append('remarks', remarkText.trim());
      fd.append('nextFollowUpDate', remarkDate || '');
      remarkFiles.forEach((f) => fd.append('documents', f));

      const res = await API.post(`/placement-leads/${remarkLead._id}/interactions`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast.success('Follow-up remark saved');
      if (detailLead && detailLead._id === remarkLead._id) {
        setDetailLead(res.data?.data || null);
      }
      setRemarkLead(null);
      setRemarkText('');
      setRemarkFiles([]);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save remark');
    } finally {
      setSavingRemark(false);
    }
  };

  const handleDeleteDocument = async (leadId, docId) => {
    if (!window.confirm('Delete this uploaded document?')) return;
    try {
      const res = await API.delete(`/placement-leads/${leadId}/documents/${docId}`);
      toast.success('Document deleted');
      const updated = res.data?.data;
      if (updated) {
        setDetailLead((prev) => (prev && prev._id === leadId ? updated : prev));
        setEditingLead((prev) => (prev && prev._id === leadId ? updated : prev));
      }
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete document');
    }
  };

  const handleDeleteLead = async (lead) => {
    if (!window.confirm(`Delete ${lead.entityType} "${lead.name}" permanently?`)) return;
    try {
      await API.delete(`/placement-leads/${lead._id}`);
      toast.success(`${lead.entityType} deleted`);
      if (detailLead?._id === lead._id) setDetailLead(null);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete record');
    }
  };

  const canModifyLead = (lead) =>
    isAdmin || String(lead?.createdBy) === String(user?._id || user?.id);

  const isCompanyForm = form.entityType === 'Company';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-[#DC2C2B]" />
            Placement &amp; Internship Leads
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Track Company &amp; College outreach, website URLs, full purpose, follow-up remarks, and uploaded documents.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openManualPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-sm font-semibold transition cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#DC2C2B]" />
            User Manual
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('Company')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-sm font-semibold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Company
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('College')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add College
          </button>
        </div>
      </div>

      {/* KPI Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            label: 'Total Records',
            value: stats.total,
            cls: 'text-slate-900',
            active: !typeFilter && !statusFilter && !followUpFilter,
            onClick: () => { setTypeFilter(''); setStatusFilter(''); setFollowUpFilter(''); }
          },
          {
            label: 'Companies',
            value: stats.companies,
            cls: 'text-blue-700',
            active: typeFilter === 'Company',
            onClick: () => setTypeFilter(typeFilter === 'Company' ? '' : 'Company')
          },
          {
            label: 'Colleges',
            value: stats.colleges,
            cls: 'text-purple-700',
            active: typeFilter === 'College',
            onClick: () => setTypeFilter(typeFilter === 'College' ? '' : 'College')
          },
          {
            label: 'Follow-up',
            value: stats.followUp,
            cls: 'text-amber-700',
            active: statusFilter === 'Follow-up',
            onClick: () => setStatusFilter(statusFilter === 'Follow-up' ? '' : 'Follow-up')
          },
          {
            label: 'Confirmed / MoU',
            value: stats.confirmed,
            cls: 'text-emerald-700',
            active: statusFilter === 'Confirmed / MoU',
            onClick: () => setStatusFilter(statusFilter === 'Confirmed / MoU' ? '' : 'Confirmed / MoU')
          },
          {
            label: 'Overdue',
            value: stats.overdue,
            cls: 'text-rose-700',
            active: followUpFilter === 'overdue',
            onClick: () => setFollowUpFilter(followUpFilter === 'overdue' ? '' : 'overdue')
          }
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className={`text-left bg-white border rounded-xl p-3.5 transition cursor-pointer ${
              card.active ? 'border-slate-900 ring-2 ring-slate-200' : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-xs font-semibold text-slate-600">{card.label}</div>
            <div className={`text-2xl font-bold mt-1 tabular-nums ${card.cls}`}>{card.value}</div>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, URL, contact, phone, purpose..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-500"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              <option value="">All Types</option>
              <option value="Company">Company</option>
              <option value="College">College</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              <option value="">All Statuses</option>
              {STATUS_LIST.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={creatorFilter}
              onChange={(e) => setCreatorFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
            >
              <option value="all">All Team Members</option>
              {contributors.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2 flex gap-2">
            <button
              type="button"
              onClick={loadData}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            {(typeFilter || statusFilter || creatorFilter !== 'all' || followUpFilter || fromDate || toDate || search) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTypeFilter('');
                  setStatusFilter('');
                  setCreatorFilter('all');
                  setFollowUpFilter('');
                  setFromDate('');
                  setToDate('');
                }}
                title="Clear all filters"
                className="px-3 py-2 border border-slate-200 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Follow-up:</span>
            {[
              { id: '', label: 'All' },
              { id: 'overdue', label: `Overdue (${stats.overdue})` },
              { id: 'today', label: `Today (${stats.dueToday})` },
              { id: 'upcoming', label: `Upcoming (${stats.upcoming})` }
            ].map((pill) => (
              <button
                key={pill.id || 'all'}
                type="button"
                onClick={() => setFollowUpFilter(pill.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  followUpFilter === pill.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>From:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2 py-1 border border-slate-200 rounded-lg text-xs"
            />
            <span>To:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2 py-1 border border-slate-200 rounded-lg text-xs"
            />
          </div>
        </div>
      </div>

      {/* Records List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading placement &amp; internship leads...</div>
        ) : leads.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-base font-semibold text-slate-800">No Company or College records yet</p>
            <p className="text-sm text-slate-500">Click <strong>Add Company</strong> or <strong>Add College</strong> to start tracking outreach, remarks, and documents.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Company / College</th>
                  <th className="px-4 py-3">Contact Details</th>
                  <th className="px-4 py-3">Purpose &amp; Latest Remark</th>
                  <th className="px-4 py-3">Status &amp; Follow-up</th>
                  <th className="px-4 py-3">Documents</th>
                  <th className="px-4 py-3">Added By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => {
                  const overdue = isOverdueDate(lead);
                  const isComp = lead.entityType === 'Company';
                  const statusCls = STATUS_STYLES[lead.status] || STATUS_STYLES.New;
                  return (
                    <tr key={lead._id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-4 py-3.5 min-w-[210px]">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${
                            isComp ? 'bg-blue-50 text-blue-700' : 'bg-purple-50 text-purple-700'
                          }`}>
                            {isComp ? <Building2 className="w-3.5 h-3.5" /> : <GraduationCap className="w-3.5 h-3.5" />}
                            {lead.entityType}
                          </span>
                          {lead.priority && lead.priority !== 'Normal' && (
                            <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                              lead.priority === 'Urgent' ? 'bg-rose-600 text-white' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {lead.priority}
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-slate-900">{lead.name}</div>
                        {lead.websiteUrl && (
                          <a
                            href={lead.websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-0.5 break-all"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            {lead.websiteUrl.replace(/^https?:\/\//i, '').slice(0, 38)}
                          </a>
                        )}
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-xs text-slate-500">
                          {lead.location && (
                            <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{lead.location}</span>
                          )}
                          {lead.domain && <span>{lead.domain}</span>}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 min-w-[175px]">
                        <div className="font-medium text-slate-800">{lead.contactPerson || '—'}</div>
                        {lead.designation && <div className="text-xs text-slate-500">{lead.designation}</div>}
                        {lead.phoneNumber && (
                          <div className="text-xs text-slate-700 mt-1 inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" /> {lead.phoneNumber}
                          </div>
                        )}
                        {lead.email && (
                          <div className="text-xs text-slate-600 mt-0.5 inline-flex items-center gap-1 break-all">
                            <Mail className="w-3 h-3 text-slate-400 shrink-0" /> {lead.email}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 max-w-[280px]">
                        <p className="text-slate-800 text-xs leading-relaxed line-clamp-3">{lead.purpose}</p>
                        {lead.expectedCount && (
                          <div className="text-xs font-medium text-slate-600 mt-1">
                            {isComp ? 'Openings:' : 'Students:'} {lead.expectedCount}
                          </div>
                        )}
                        {lead.latestRemarks && (
                          <p className="text-xs text-slate-600 mt-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 line-clamp-2">
                            <strong>Remark:</strong> {lead.latestRemarks}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 min-w-[155px]">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-semibold ${statusCls}`}>
                          {lead.status}
                        </span>
                        {lead.nextFollowUpDate && (
                          <div className={`mt-2 text-xs font-medium inline-flex items-center gap-1 ${
                            overdue ? 'text-rose-700 font-bold' : 'text-slate-600'
                          }`}>
                            <Calendar className="w-3.5 h-3.5" />
                            {formatDate(lead.nextFollowUpDate)}
                            {overdue && <span>(Overdue)</span>}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 min-w-[120px]">
                        {Array.isArray(lead.documents) && lead.documents.length > 0 ? (
                          <div className="space-y-1">
                            {lead.documents.slice(0, 2).map((doc) => (
                              <a
                                key={doc._id}
                                href={getAssetUrl(doc.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline max-w-[140px]"
                                title={doc.originalName}
                              >
                                <Paperclip className="w-3 h-3 shrink-0" />
                                <span className="truncate">{doc.originalName}</span>
                              </a>
                            ))}
                            {lead.documents.length > 2 && (
                              <div className="text-xs text-slate-500">+{lead.documents.length - 2} more</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">None</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-800">{lead.createdByName || '—'}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{formatDate(lead.lastActivityAt || lead.createdAt)}</div>
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openRemarkModal(lead)}
                            title="Add Follow-up / Remark"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold cursor-pointer"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            Remark
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailLead(lead)}
                            title="View Full Details & History"
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(lead)}
                            title="Edit Record"
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {canModifyLead(lead) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLead(lead)}
                              title="Delete Record"
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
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
      </div>

      {/* Create / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setFormOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between z-10">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingLead ? `Edit ${form.entityType}` : `Add ${form.entityType} Outreach`}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Visible immediately to Admin and the Placement &amp; Internship team.
                </p>
              </div>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-6 space-y-4">
              {/* Type Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
                {['Company', 'College'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, entityType: t }))}
                    className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                      form.entityType === t
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t === 'Company' ? <Building2 className="w-4 h-4" /> : <GraduationCap className="w-4 h-4" />}
                    {t}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isCompanyForm ? 'Company Name *' : 'College Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder={isCompanyForm ? 'e.g. Acme Engineering Pvt Ltd' : 'e.g. Salem Engineering College'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isCompanyForm ? 'Company Website URL' : 'College Website URL'}
                  </label>
                  <input
                    type="text"
                    value={form.websiteUrl}
                    onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
                    placeholder="https://example.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isCompanyForm ? 'HR / Contact Person' : 'TPO / Coordinator Name'}
                  </label>
                  <input
                    type="text"
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                    placeholder="Contact person name"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    placeholder={isCompanyForm ? 'e.g. HR Manager' : 'e.g. Placement Officer / HOD'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={form.phoneNumber}
                    onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                    placeholder="10-digit phone number"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="hr@example.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Location / City</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. Salem, Coimbatore, Chennai"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isCompanyForm ? 'Industry / Domain' : 'Department / Stream'}
                  </label>
                  <input
                    type="text"
                    value={form.domain}
                    onChange={(e) => setForm({ ...form, domain: e.target.value })}
                    placeholder={isCompanyForm ? 'e.g. IT, Manufacturing, CAD' : 'e.g. Mech, ECE, CSE, All'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Full Purpose Details *
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  placeholder={isCompanyForm
                    ? 'Explain full purpose: job openings, internship duration, stipend/salary package, hiring rounds, requirements...'
                    : 'Explain full purpose: campus drive, internship batch, MoU, hackathon, guest lecture, student count & schedule...'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-slate-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                  >
                    {STATUS_LIST.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                  >
                    {PRIORITY_LIST.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Next Follow-up</label>
                  <input
                    type="date"
                    value={form.nextFollowUpDate}
                    onChange={(e) => setForm({ ...form, nextFollowUpDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isCompanyForm ? 'Expected Openings' : 'Expected Students'}
                  </label>
                  <input
                    type="text"
                    value={form.expectedCount}
                    onChange={(e) => setForm({ ...form, expectedCount: e.target.value })}
                    placeholder={isCompanyForm ? 'e.g. 10' : 'e.g. 120'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {editingLead ? 'Add New Remark (Optional)' : 'Discussion Remarks (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  placeholder="Write what was discussed on call/email, key dates, or next steps..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              {/* Optional Document Upload */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Upload Document(s) — Optional (PDF, Word, Excel, PPT, Image · max 15 MB each)
                </label>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-5 h-5 text-slate-500 mb-1" />
                  <span className="text-xs font-medium text-slate-700">
                    Click to select files (Brochure, JD, MoU, Proposal, Letter...)
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.txt"
                    className="hidden"
                    onChange={(e) => setSelectedFiles(Array.from(e.target.files || []).slice(0, 5))}
                  />
                </label>
                {selectedFiles.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {selectedFiles.map((f, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                        <span className="truncate font-medium text-slate-800">{f.name} ({formatFileSize(f.size)})</span>
                        <button
                          type="button"
                          onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 hover:underline ml-2"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {editingLead?.documents?.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="text-xs font-semibold text-slate-500">Already uploaded:</div>
                    {editingLead.documents.map((doc) => (
                      <div key={doc._id} className="flex items-center justify-between text-xs bg-blue-50/60 border border-blue-100 rounded-lg px-3 py-1.5">
                        <a href={getAssetUrl(doc.url)} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline truncate">
                          {doc.originalName}
                        </a>
                        {canModifyLead(editingLead) && (
                          <button type="button" onClick={() => handleDeleteDocument(editingLead._id, doc._id)} className="text-rose-600 hover:underline ml-2">
                            Delete
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingLead ? 'Save Changes' : `Save ${form.entityType}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Follow-up Remark Modal */}
      {remarkLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setRemarkLead(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Add Follow-up Remark</h3>
                <p className="text-xs text-slate-500">{remarkLead.entityType}: {remarkLead.name}</p>
              </div>
              <button type="button" onClick={() => setRemarkLead(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveRemark} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={remarkStatus}
                    onChange={(e) => setRemarkStatus(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                  >
                    {STATUS_LIST.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Next Follow-up</label>
                  <input
                    type="date"
                    value={remarkDate}
                    onChange={(e) => setRemarkDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Remark / Discussion Summary *</label>
                <textarea
                  rows={3}
                  required
                  value={remarkText}
                  onChange={(e) => setRemarkText(e.target.value)}
                  placeholder="Enter call outcome, response, or next action..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Attach Document (Optional)</label>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => setRemarkFiles(Array.from(e.target.files || []).slice(0, 5))}
                  className="w-full text-xs text-slate-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setRemarkLead(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={savingRemark} className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">
                  {savingRemark ? 'Saving...' : 'Save Remark'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Details & Timeline Modal */}
      {detailLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setDetailLead(null)}>
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between z-10">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                    detailLead.entityType === 'Company' ? 'bg-blue-50 text-blue-700' : 'bg-purple-50 text-purple-700'
                  }`}>
                    {detailLead.entityType}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${STATUS_STYLES[detailLead.status] || STATUS_STYLES.New}`}>
                    {detailLead.status}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900">{detailLead.name}</h2>
              </div>
              <button type="button" onClick={() => setDetailLead(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Website URL</span>
                  {detailLead.websiteUrl ? (
                    <a href={detailLead.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline inline-flex items-center gap-1 break-all">
                      {detailLead.websiteUrl} <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  ) : <span className="text-slate-400">Not provided</span>}
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Contact Person</span>
                  <span className="text-slate-900 font-medium">
                    {detailLead.contactPerson || '—'} {detailLead.designation ? `(${detailLead.designation})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Phone / Email</span>
                  <span className="text-slate-800">{detailLead.phoneNumber || '—'} {detailLead.email ? `· ${detailLead.email}` : ''}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Location / Domain</span>
                  <span className="text-slate-800">{detailLead.location || '—'} {detailLead.domain ? `· ${detailLead.domain}` : ''}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Next Follow-up</span>
                  <span className="text-slate-800">{formatDate(detailLead.nextFollowUpDate) || 'Not scheduled'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Added By</span>
                  <span className="text-slate-800">{detailLead.createdByName || '—'} ({formatDate(detailLead.createdAt)})</span>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1.5">Full Purpose Details</h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line bg-white border border-slate-200 rounded-xl p-4">
                  {detailLead.purpose}
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-slate-600" />
                  Uploaded Documents ({detailLead.documents?.length || 0})
                </h3>
                {detailLead.documents?.length > 0 ? (
                  <div className="space-y-2">
                    {detailLead.documents.map((doc) => (
                      <div key={doc._id} className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">{doc.originalName}</div>
                          <div className="text-xs text-slate-500">
                            {formatFileSize(doc.size)} · Uploaded by {doc.uploadedByName || 'Team'} on {formatDate(doc.uploadedAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={getAssetUrl(doc.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            <Download className="w-3.5 h-3.5" /> Open
                          </a>
                          {canModifyLead(detailLead) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDocument(detailLead._id, doc._id)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">No documents uploaded yet.</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-slate-600" />
                    Activity &amp; Remarks Timeline ({detailLead.interactions?.length || 0})
                  </h3>
                  <button
                    type="button"
                    onClick={() => openRemarkModal(detailLead)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" /> Add Remark
                  </button>
                </div>
                <div className="space-y-2.5">
                  {[...(detailLead.interactions || [])].reverse().map((item) => (
                    <div key={item._id} className="border border-slate-200 rounded-xl p-3.5 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                        <span className="font-semibold text-slate-800">{item.performedBy}</span>
                        <span>{formatDateTime(item.activityDate)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        {item.previousStatus ? (
                          <span className="text-xs text-slate-600">{item.previousStatus} → <strong>{item.newStatus}</strong></span>
                        ) : (
                          <span className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {item.newStatus}
                          </span>
                        )}
                        {item.nextFollowUpDate && (
                          <span className="text-xs text-slate-500">· Follow-up: {formatDate(item.nextFollowUpDate)}</span>
                        )}
                      </div>
                      <p className="text-sm text-slate-700 whitespace-pre-line">{item.remarks}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* First-Time User Manual Welcome Popup */}
      {showManualPrompt && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={dismissManualPrompt}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md border border-slate-200 shadow-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5 text-[#DC2C2B]" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Placement &amp; Internship Guide</h3>
                  <p className="text-xs text-slate-500">Visual PDF User Manual</p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissManualPrompt}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              Learn step-by-step how to add <strong>Company</strong> &amp; <strong>College</strong> outreach records, paste website URLs, enter full purpose details, upload documents, log follow-up remarks, and track status for Admin review.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={openManualPdf}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-sm font-semibold cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Open PDF Manual
              </button>
              <button
                type="button"
                onClick={dismissManualPrompt}
                className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                Got It
              </button>
            </div>
            <p className="text-xs text-slate-500 text-center">
              You can reopen this guide anytime using the <strong>User Manual</strong> button at the top-right.
            </p>
          </div>
        </div>
      )}

      {/* Same-Tab In-Page PDF User Manual Viewer Modal */}
      {showManualPdf && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-5"
          onClick={() => setShowManualPdf(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-5xl h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#DC2C2B] shrink-0" />
                  Placement &amp; Internship Leads — User Manual (PDF)
                </h3>
                <p className="text-xs text-slate-600 truncate">
                  Complete step-by-step guide with annotated screenshots
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={USER_MANUAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Tab
                </a>
                <a
                  href={USER_MANUAL_URL}
                  download={USER_MANUAL_FILENAME}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </a>
                <button
                  type="button"
                  onClick={() => setShowManualPdf(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-4 h-4" /> Close
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-200">
              <iframe
                src={USER_MANUAL_URL}
                title="Placement and Internship Leads User Manual PDF"
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
