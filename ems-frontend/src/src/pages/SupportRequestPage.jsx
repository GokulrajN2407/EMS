import React, { useEffect, useState } from 'react';
import {
  LifeBuoy,
  Plus,
  Paperclip,
  CheckCircle2,
  XCircle,
  Clock,
  Play,
  UploadCloud,
  FileText,
  X,
  Eye,
  Search,
  User,
  Users,
  Target,
  Flag,
  ChevronDown,
  ChevronUp,
  Link2,
  ExternalLink,
  AlertTriangle
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { downloadFile } from '../utils/downloadFile';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const STATUS_BADGES = {
  pending_dept_head: 'bg-amber-100 text-amber-800',
  pending_support_head: 'bg-blue-100 text-blue-800',
  approved_for_member: 'bg-purple-100 text-purple-800',
  in_progress: 'bg-indigo-100 text-indigo-800',
  pending_requester_verify: 'bg-cyan-100 text-cyan-900',
  pending_admin_approval: 'bg-teal-100 text-teal-900',
  resolved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800'
};

const STATUS_LABELS = {
  pending_dept_head: 'Pending Requester Head',
  pending_support_head: 'Pending Target Dept Head',
  approved_for_member: 'Assigned to Target Team',
  in_progress: 'In Progress',
  pending_requester_verify: 'Proof Uploaded — Verify Doc',
  pending_admin_approval: 'Verified — Pending Admin',
  resolved: 'Approved & Resolved',
  rejected: 'Rejected'
};

const DEPT_HEAD_MAP = {
  'sales and marketing': 'P.GANGA',
  'market and account': 'P.GANGA',
  'coi (center of information)': 'Gokulnath R D & S Raja',
  coi: 'Gokulnath R D & S Raja',
  'software development': 'Sankarganesh Rathinavel',
  it: 'Sankarganesh Rathinavel'
};

const formatDeptHeads = (headName, deptName) => {
  const d = String(deptName || '').trim().toLowerCase();
  if (d === 'coi' || d === 'coi (center of information)') {
    return 'Gokulnath R D & S Raja';
  }
  return headName || '-';
};

const CO_HEADS_BY_DEPT = {
  coi: ['s raja', 'gokulnath r d'],
  'coi (center of information)': ['s raja', 'gokulnath r d']
};

const isHeadOrCoHead = (userName, headName, deptName) => {
  const u = String(userName || '').trim().toLowerCase();
  if (!u) return false;
  if (headName && u === String(headName).trim().toLowerCase()) return true;
  const coList = CO_HEADS_BY_DEPT[String(deptName || '').trim().toLowerCase()] || [];
  return coList.includes(u);
};

const FLOW_STEPS = [
  {
    key: 'raised',
    label: 'Raised',
    Icon: User,
    activeCls: 'bg-blue-700 border-blue-700 text-white',
    labelCls: 'text-blue-800',
    lineCls: 'bg-blue-600'
  },
  {
    key: 'req_head',
    label: 'Requester Head',
    Icon: Users,
    activeCls: 'bg-amber-600 border-amber-600 text-white',
    labelCls: 'text-amber-800',
    lineCls: 'bg-amber-500'
  },
  {
    key: 'target_head',
    label: 'Target Head',
    Icon: Target,
    activeCls: 'bg-purple-700 border-purple-700 text-white',
    labelCls: 'text-purple-800',
    lineCls: 'bg-purple-600'
  },
  {
    key: 'work',
    label: 'Proof Upload',
    Icon: UploadCloud,
    activeCls: 'bg-slate-800 border-slate-800 text-white',
    labelCls: 'text-slate-900',
    lineCls: 'bg-slate-700'
  },
  {
    key: 'done',
    label: 'Resolved',
    Icon: Flag,
    activeCls: 'bg-emerald-600 border-emerald-600 text-white',
    labelCls: 'text-emerald-700',
    lineCls: 'bg-emerald-600'
  }
];

const getStepIndex = (status) => {
  switch (status) {
    case 'pending_dept_head':
      return 1;
    case 'pending_support_head':
      return 2;
    case 'approved_for_member':
    case 'in_progress':
      return 3;
    case 'pending_requester_verify':
    case 'pending_admin_approval':
      return 4;
    case 'resolved':
      return 5;
    default:
      return -1; // rejected
  }
};

const PRIORITY_STYLES = {
  urgent: 'text-rose-700 font-semibold',
  high: 'text-amber-700 font-semibold',
  medium: 'text-slate-600 font-medium',
  low: 'text-slate-500 font-medium'
};

const formatBytes = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

function ExcelPreview({ url }) {
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErr('');
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load spreadsheet');
        return r.arrayBuffer();
      })
      .then((buf) => {
        if (!active) return;
        const wb = XLSX.read(buf, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
        setRows(data.slice(0, 100));
      })
      .catch((e) => active && setErr(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [url]);

  if (loading) return <p className="text-xs text-slate-500 p-4">Loading spreadsheet preview...</p>;
  if (err) return <p className="text-xs text-red-600 p-4">{err}</p>;
  if (!rows.length) return <p className="text-xs text-slate-400 p-4">Empty spreadsheet</p>;

  return (
    <div className="w-full h-[48vh] overflow-auto bg-white rounded border border-slate-200">
      <table className="w-full text-xs text-left border-collapse">
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className={ri === 0 ? 'bg-slate-100 font-bold sticky top-0' : 'border-t border-slate-100'}>
              {(Array.isArray(r) ? r : []).map((cell, ci) => (
                <td key={ci} className="px-2.5 py-1.5 border-r border-slate-100 whitespace-nowrap">
                  {String(cell ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SupportRequestPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [referenceData, setReferenceData] = useState('');
  const [priority, setPriority] = useState('medium');
  const [department, setDepartment] = useState('');
  const [files, setFiles] = useState([]);

  const [proofFilesMap, setProofFilesMap] = useState({});
  const [proofDriveLinkMap, setProofDriveLinkMap] = useState({});
  const [proofUploadProgress, setProofUploadProgress] = useState({});
  const [assignMemberMap, setAssignMemberMap] = useState({});
  const [viewDocsReq, setViewDocsReq] = useState(null);
  const [selectedDocIdx, setSelectedDocIdx] = useState(0);
  const [remarkInput, setRemarkInput] = useState('');
  const [prePreview, setPrePreview] = useState(null);
  const [proofDragReqId, setProofDragReqId] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // { title, message, confirmLabel, variant, onConfirm }
  const [statusTab, setStatusTab] = useState('all'); // all | active | verify | resolved | rejected
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDetailsMap, setExpandedDetailsMap] = useState({});
  const [collapsedCardsMap, setCollapsedCardsMap] = useState({});
  const [openProofBoxMap, setOpenProofBoxMap] = useState({});
  const [dataRemarkModalReq, setDataRemarkModalReq] = useState(null);
  const [dataRemarkText, setDataRemarkText] = useState('');
  const [savingDataRemark, setSavingDataRemark] = useState(false);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [reqRes, deptRes, empRes] = await Promise.all([
        api.get('/support-requests'),
        api.get('/departments').catch(() => ({ data: [] })),
        api.get('/employees').catch(() => ({ data: [] }))
      ]);
      setRequests(reqRes.data?.data || []);
      const deptList = deptRes.data?.data || deptRes.data || [];
      const empList = empRes.data?.data || empRes.data || [];
      setEmployees(
        Array.isArray(empList)
          ? empList.filter((e) => !['relieved', 'inactive', 'terminated'].includes(String(e.status || '').toLowerCase()))
          : []
      );
      if (Array.isArray(deptList) && deptList.length > 0) {
        const names = Array.from(new Set(deptList.map((d) => d.name).filter(Boolean)));
        setDepartments(names);
        if (!department && names.length > 0) setDepartment(names[0]);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load support requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    const onSupportUpdated = () => fetchAll();
    window.addEventListener('ems:support-updated', onSupportUpdated);
    return () => window.removeEventListener('ems:support-updated', onSupportUpdated);
  }, []);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file)
    }));
    setFiles((prev) => [...prev, ...incoming].slice(0, 10));
  };

  const removeFile = (idx) => {
    setFiles((prev) => {
      const target = prev[idx];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer?.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !department) {
      toast.error('Title, description, and department are required');
      return;
    }
    if (files.length === 0) {
      toast.error('Please attach at least one supporting document (Image, PDF, Excel, or Word)');
      return;
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      formData.append('referenceData', referenceData);
      formData.append('priority', priority);
      formData.append('department', department);
      files.forEach(({ file }) => formData.append('attachments', file));

      await api.post('/support-requests', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      toast.success('Support request submitted');
      files.forEach((f) => f.previewUrl && URL.revokeObjectURL(f.previewUrl));
      setShowForm(false);
      setTitle('');
      setDescription('');
      setReferenceData('');
      setFiles([]);
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit support request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeptHeadAction = async (req, action) => {
    const remarks = action === 'reject' ? window.prompt('Rejection reason (optional):') || '' : '';
    const chosenId = assignMemberMap[req._id];
    const chosenEmp = employees.find((e) => String(e._id) === String(chosenId));
    try {
      await api.patch(`/support-requests/${req._id}/dept-head-action`, {
        action,
        remarks,
        assignedMember: chosenEmp?._id || undefined,
        assignedMemberName: chosenEmp?.name || undefined
      });
      toast.success(`Request ${action === 'approve' ? 'approved' : 'rejected'}`);
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Action failed');
    }
  };

  const handleSupportHeadAction = async (req, action) => {
    const remarks = action === 'reject' ? window.prompt('Rejection reason (optional):') || '' : '';
    const chosenId = assignMemberMap[req._id];
    const chosenEmp = employees.find((e) => String(e._id) === String(chosenId));
    try {
      await api.patch(`/support-requests/${req._id}/support-head-action`, {
        action,
        remarks,
        assignedMember: chosenEmp?._id || undefined,
        assignedMemberName: chosenEmp?.name || undefined
      });
      toast.success(`Request ${action === 'approve' ? 'approved to team' : 'rejected'}`);
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Action failed');
    }
  };

  const handleMemberStatus = async (id, status) => {
    try {
      await api.patch(`/support-requests/${id}/member-status`, { status });
      toast.success(`Marked as ${status.replace('_', ' ')}`);
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Update failed');
    }
  };

  const addProofFiles = (reqId, fileList) => {
    const incoming = Array.from(fileList || []).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file)
    }));
    if (!incoming.length) return;
    setProofFilesMap((prev) => {
      const existing = prev[reqId] || [];
      const merged = [...existing, ...incoming];
      if (merged.length > 10) {
        merged.slice(10).forEach((item) => item?.previewUrl && URL.revokeObjectURL(item.previewUrl));
      }
      return { ...prev, [reqId]: merged.slice(0, 10) };
    });
  };

  const removeProofFile = (reqId, idx) => {
    setProofFilesMap((prev) => {
      const existing = prev[reqId] || [];
      const target = existing[idx];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return { ...prev, [reqId]: existing.filter((_, i) => i !== idx) };
    });
  };

  const handleUploadProof = async (id) => {
    const list = proofFilesMap[id] || [];
    const driveLink = String(proofDriveLinkMap[id] || '').trim();
    if (list.length === 0 && !driveLink) {
      toast.error('Please upload at least one proof document or paste a Drive link');
      return;
    }
    if (driveLink && !/^https?:\/\//i.test(driveLink)) {
      toast.error('Drive link must start with https:// or http://');
      return;
    }
    try {
      const fd = new FormData();
      list.forEach((item) => fd.append('proofAttachments', item.file || item));
      if (driveLink) fd.append('proofDriveLink', driveLink);
      setProofUploadProgress((prev) => ({ ...prev, [id]: 1 }));
      await api.patch(`/support-requests/${id}/upload-proof`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(99, Math.round((evt.loaded * 100) / evt.total));
            setProofUploadProgress((prev) => ({ ...prev, [id]: pct }));
          }
        }
      });
      setProofUploadProgress((prev) => ({ ...prev, [id]: 100 }));
      setTimeout(() => setProofUploadProgress((prev) => ({ ...prev, [id]: 0 })), 1200);
      toast.success('Proof submitted and sent to raised team for verification');
      list.forEach((item) => item?.previewUrl && URL.revokeObjectURL(item.previewUrl));
      setProofFilesMap((prev) => ({ ...prev, [id]: [] }));
      setProofDriveLinkMap((prev) => ({ ...prev, [id]: '' }));
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to upload proof');
    }
  };

  const handleRequesterVerify = async (id, action, remarkText = '') => {
    try {
      await api.patch(`/support-requests/${id}/requester-verify`, { action, remark: remarkText });
      toast.success(
        action === 'approve'
          ? 'Proof accepted & request marked Resolved!'
          : 'Remark sent back to team for re-upload'
      );
      setRemarkInput('');
      setViewDocsReq(null);
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Verification failed');
    }
  };

  const handleDeleteSupportDoc = async (reqId, idx, mode) => {
    if (!window.confirm('Delete this document permanently?')) return;
    try {
      const res = await api.delete(`/support-requests/${reqId}/attachment/${idx}?type=${mode}`);
      const updated = res.data?.data;
      if (updated) {
        setRequests((prev) => prev.map((r) => (r._id === reqId ? updated : r)));
        const nextDocs = mode === 'proof' ? updated.proofAttachments : updated.attachments;
        if (!nextDocs || nextDocs.length === 0) {
          setViewDocsReq(null);
        } else {
          setSelectedDocIdx((i) => Math.min(i, nextDocs.length - 1));
          setViewDocsReq({ req: updated, mode, docs: nextDocs });
        }
      }
      toast.success('Document deleted');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete document');
    }
  };

  const handleAdminApprove = async (id) => {
    try {
      await api.patch(`/support-requests/${id}/admin-approve`);
      toast.success('Support request approved & resolved');
      fetchAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Approval failed');
    }
  };

  const handleSubmitDataRemark = async (e) => {
    e.preventDefault();
    const text = dataRemarkText.trim();
    if (!text) {
      toast.error('Please mention what data is missing');
      return;
    }
    try {
      setSavingDataRemark(true);
      await api.patch(`/support-requests/${dataRemarkModalReq._id}/data-remark`, { remark: text });
      toast.success(`Missing data remark sent to ${dataRemarkModalReq.requestedByName || 'requester'} (mandatory popup)`);
      setDataRemarkModalReq(null);
      setDataRemarkText('');
      fetchAll();
      window.dispatchEvent(new Event('ems:support-updated'));
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to send missing data remark');
    } finally {
      setSavingDataRemark(false);
    }
  };

  const norm = (s = '') => String(s).trim().toLowerCase();
  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin';
  const selectedHead = DEPT_HEAD_MAP[norm(department)] || 'Department Head';
  const backendOrigin = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');

  const tabCounts = {
    all: requests.length,
    active: requests.filter((r) =>
      ['pending_dept_head', 'pending_support_head', 'approved_for_member', 'in_progress'].includes(r.status)
    ).length,
    verify: requests.filter((r) =>
      ['pending_requester_verify', 'pending_admin_approval'].includes(r.status)
    ).length,
    resolved: requests.filter((r) => r.status === 'resolved').length,
    rejected: requests.filter((r) => r.status === 'rejected').length
  };

  const filteredRequests = requests.filter((r) => {
    if (statusTab === 'active' && !['pending_dept_head', 'pending_support_head', 'approved_for_member', 'in_progress'].includes(r.status)) {
      return false;
    }
    if (statusTab === 'verify' && !['pending_requester_verify', 'pending_admin_approval'].includes(r.status)) {
      return false;
    }
    if (statusTab === 'resolved' && r.status !== 'resolved') return false;
    if (statusTab === 'rejected' && r.status !== 'rejected') return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return [
      r.requestNumber,
      r.title,
      r.description,
      r.department,
      r.requestedByName,
      r.departmentHeadName,
      r.supportTeamHeadName,
      r.assignedMemberName,
      r.targetTeamLeaderName
    ].some((v) => String(v || '').toLowerCase().includes(q));
  });

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-300 shadow-sm">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <LifeBuoy className="w-6 h-6 text-red-600" />
            Request Support
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            Raise a request, track each step clearly, upload proof, and accept to resolve.
          </p>
        </div>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-xl shadow-xs transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Close Form' : 'New Support Request'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-sm space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Subject / Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief summary of the support needed"
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-gray-600 uppercase">Target Department *</label>
                {department && (
                  <span className="text-[11px] font-semibold text-red-600">Head: {selectedHead}</span>
                )}
              </div>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              >
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Description *</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue or requirement in detail..."
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Reference Data / Details (Optional)</label>
            <textarea
              rows={2}
              value={referenceData}
              onChange={(e) => setReferenceData(e.target.value)}
              placeholder="Order IDs, links, or extra reference notes..."
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase mb-2">
              <Paperclip className="w-3.5 h-3.5 inline mr-1" />
              Attach Supporting Documents (Image, PDF, Excel, Word) *
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`relative border-2 border-dashed rounded-2xl p-6 text-center transition ${dragActive ? 'border-red-500 bg-red-50' : 'border-gray-200 bg-gray-50 hover:border-gray-300'
                }`}
            >
              <UploadCloud className="w-8 h-8 mx-auto text-red-500 mb-2" />
              <p className="text-sm font-semibold text-gray-700">
                Drag & drop files here, or{' '}
                <label className="text-red-600 hover:underline cursor-pointer">
                  browse
                  <input
                    type="file"
                    multiple
                    accept="image/*,.pdf,.xls,.xlsx,.csv,.doc,.docx,.txt"
                    onChange={(e) => addFiles(e.target.files)}
                    className="hidden"
                  />
                </label>
              </p>
              <p className="text-xs text-gray-400 mt-1">
                At least 1 document is required (Images, PDF, Excel, Word up to 20 MB each)
              </p>
            </div>

            {files.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                {files.map(({ file, previewUrl }, idx) => {
                  const isImage = file.type?.startsWith('image/');
                  const isPdf = file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-3 p-2.5 bg-white border border-gray-200 rounded-xl shadow-sm"
                    >
                      {isImage ? (
                        <img
                          src={previewUrl}
                          alt={file.name}
                          className="w-12 h-12 object-cover rounded-lg border border-gray-100 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                          <FileText className="w-6 h-6" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-gray-800 truncate">{file.name}</p>
                        <p className="text-[11px] text-gray-400">{formatBytes(file.size)}</p>
                        {(isImage || isPdf) && (
                          <button
                            type="button"
                            onClick={() => window.open(previewUrl, '_blank')}
                            className="text-[11px] font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 mt-0.5"
                          >
                            <Eye className="w-3 h-3" /> Preview
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="p-1 text-gray-400 hover:text-red-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-sm disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Support Request'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-300 shadow-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'all', label: 'All', count: tabCounts.all },
            { id: 'active', label: 'In Progress', count: tabCounts.active },
            { id: 'verify', label: 'Verify Proof', count: tabCounts.verify },
            { id: 'resolved', label: 'Resolved', count: tabCounts.resolved },
            ...(tabCounts.rejected > 0 ? [{ id: 'rejected', label: 'Rejected', count: tabCounts.rejected }] : [])
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${statusTab === tab.id
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10.5px] font-bold tabular-nums ${statusTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, title, dept, person..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 focus:bg-white focus:border-blue-500 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition"
          />
        </div>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-300 text-center text-slate-500 text-sm">Loading support requests...</div>
        ) : filteredRequests.length === 0 ? (
          <div className="bg-white p-10 rounded-2xl border border-slate-300 text-center text-slate-500 text-sm">
            No support requests match your filter.
          </div>
        ) : (
          filteredRequests.map((req) => {
            const canDeptHead =
              req.status === 'pending_dept_head' &&
              (isAdmin || isHeadOrCoHead(user?.name, req.departmentHeadName, req.requesterDepartment));
            const canSupportHead =
              req.status === 'pending_support_head' &&
              (isAdmin || isHeadOrCoHead(user?.name, req.supportTeamHeadName, req.department));
            const sameHead =
              req.departmentHeadName &&
              req.supportTeamHeadName &&
              norm(req.departmentHeadName) === norm(req.supportTeamHeadName);
            const showAssignDropdown = canSupportHead || (canDeptHead && sameHead);
            const targetDeptEmployees = employees.filter(
              (e) => norm(e.department) === norm(req.department)
            );
            const assignCandidates = targetDeptEmployees.length > 0 ? targetDeptEmployees : employees;

            const myEmpRecord = employees.find((e) => String(e._id) === String(user?._id));
            const effectiveUserDept = user?.department || myEmpRecord?.department || '';
            const canTargetTeamUpload =
              ['approved_for_member', 'in_progress'].includes(req.status) &&
              (norm(effectiveUserDept) === norm(req.department) ||
                norm(user?.name) === norm(req.supportTeamHeadName) ||
                (req.assignedMemberName && norm(user?.name) === norm(req.assignedMemberName)) ||
                (req.targetTeamLeaderName && norm(user?.name) === norm(req.targetTeamLeaderName)));
            const canRequesterVerify =
              req.status === 'pending_requester_verify' &&
              (isAdmin ||
                String(req.requestedBy) === String(user?._id) ||
                isHeadOrCoHead(user?.name, req.departmentHeadName, req.requesterDepartment));
            const canAdminApprove = req.status === 'pending_admin_approval' && isAdmin;
            const queuedProofs = proofFilesMap[req._id] || [];
            const activeStep = getStepIndex(req.status);
            const isCollapsed = !!collapsedCardsMap[req._id];
            const showDetails = !!expandedDetailsMap[req._id];

            return (
              <div
                key={req._id}
                className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden"
              >
                {/* Top Header Bar */}
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap text-xs">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-bold text-slate-900 tracking-wide">
                      {req.requestNumber}
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="text-slate-800 font-semibold">
                      {req.department}
                    </span>
                    {req.priority && PRIORITY_STYLES[String(req.priority).toLowerCase()] && (
                      <>
                        <span className="text-slate-300">|</span>
                        <span className={`px-2 py-0.5 rounded capitalize text-[11px] font-semibold ${
                          String(req.priority).toLowerCase() === 'urgent'
                            ? 'bg-rose-50 text-rose-700'
                            : String(req.priority).toLowerCase() === 'high'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}>
                          {req.priority}
                        </span>
                      </>
                    )}
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_BADGES[req.status] || 'bg-slate-100 text-slate-700'}`}>
                      {STATUS_LABELS[req.status] || req.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {req.createdAt && (
                      <div className="text-xs text-slate-700 inline-flex items-center gap-1.5 font-semibold">
                        <Clock className="w-3.5 h-3.5 text-slate-600" />
                        <span>
                          {new Date(req.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                          })}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedCardsMap((prev) => ({ ...prev, [req._id]: !prev[req._id] }))
                      }
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                      title={isCollapsed ? 'Expand card' : 'Collapse card'}
                    >
                      {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                <div className="px-4 py-3 space-y-3">
                  {/* Title & Description */}
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-bold text-slate-900 leading-snug">{req.title}</h3>
                    <p className="text-[13px] text-slate-800 leading-relaxed whitespace-pre-wrap break-words">{req.description}</p>
                    {req.referenceData && (
                      <p className="text-xs text-slate-800 pt-0.5 whitespace-pre-wrap break-words">
                        <span className="font-semibold text-slate-900">Reference Note:</span> {req.referenceData}
                      </p>
                    )}
                    {req.proofRemark && (
                      <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-md mt-1.5">
                        Raised Team Remark: {req.proofRemark} — Please re-upload proof document.
                      </p>
                    )}
                    {req.dataRemarkPending && req.dataRemark && (
                      <div className="text-xs bg-rose-50 border border-rose-200 px-3 py-2 rounded-md mt-1.5 space-y-0.5">
                        <div className="font-bold text-rose-800 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Waiting for Missing Data from {req.requestedByName || 'Requester'}</span>
                        </div>
                        <p className="text-slate-900 font-medium whitespace-pre-wrap">{req.dataRemark}</p>
                        {req.dataRemarkBy && (
                          <p className="text-[11px] text-rose-700">Flagged by {req.dataRemarkBy}</p>
                        )}
                      </div>
                    )}
                    {!req.dataRemarkPending && req.dataRemarkResponse && (
                      <div className="text-xs bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-md mt-1.5 space-y-0.5">
                        <div className="font-bold text-emerald-800">
                          Missing Data Provided by {req.requestedByName || 'Requester'}:
                        </div>
                        <p className="text-slate-900 font-medium whitespace-pre-wrap">{req.dataRemarkResponse}</p>
                      </div>
                    )}
                  </div>

                  {/* Centered 4-Column People Row with thin dividers */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-slate-100 pt-2.5 divide-x divide-slate-200">
                    {[
                      { label: 'Raised By', value: req.requestedByName || '-' },
                      { label: 'Requester Head', value: formatDeptHeads(req.departmentHeadName, req.requesterDepartment) },
                      { label: 'Target Head', value: formatDeptHeads(req.supportTeamHeadName, req.department) },
                      {
                        label: 'Assigned To',
                        value: ['pending_dept_head', 'pending_support_head'].includes(req.status)
                          ? 'Not Assigned Yet'
                          : req.assignedMemberName || req.targetTeamLeaderName || 'All Team Members'
                      }
                    ].map((col) => (
                      <div key={col.label} className="text-center px-2.5 py-0.5 min-w-0">
                        <div className="text-[10.5px] font-semibold text-slate-600">{col.label}</div>
                        <div className="text-xs font-bold text-slate-900 truncate mt-0.5">{col.value}</div>
                      </div>
                    ))}
                  </div>

                  {/* Centered Icon Stepper — Compact */}
                  {activeStep >= 0 ? (
                    <div className="relative pt-1 pb-0.5 overflow-x-auto">
                      <div className="flex items-start justify-between min-w-[440px] px-2 relative">
                        {FLOW_STEPS.map((step, i) => {
                          const StepIcon = step.Icon;
                          const done = activeStep > i;
                          const current = activeStep === i;
                          return (
                            <React.Fragment key={step.key}>
                              <div className="flex flex-col items-center relative z-10 w-24 shrink-0">
                                <div
                                  className={`w-7 h-7 rounded-full flex items-center justify-center border-2 ${
                                    done || current
                                      ? step.activeCls
                                      : 'bg-white border-slate-300 text-slate-500'
                                  }`}
                                >
                                  <StepIcon className="w-3.5 h-3.5" />
                                </div>
                                <span
                                  className={`text-[11px] font-semibold mt-1 text-center leading-tight ${
                                    done || current
                                      ? step.labelCls
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {step.label}
                                </span>
                              </div>
                              {i < FLOW_STEPS.length - 1 && (
                                <div
                                  className={`flex-1 h-[2px] mt-[13px] -mx-4 ${
                                    activeStep > i ? step.lineCls : 'bg-slate-200'
                                  }`}
                                />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-rose-700 pt-1">
                      This request was rejected.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100">
                    {req.attachments?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocIdx(0);
                          setViewDocsReq({ req, mode: 'reference', docs: req.attachments });
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-400 hover:border-blue-600 rounded-lg text-xs font-semibold shadow-sm active:scale-[0.98] transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>View Reference Docs</span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[11px] font-bold">
                          {req.attachments.length}
                        </span>
                      </button>
                    )}
                    {req.proofAttachments?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocIdx(0);
                          setRemarkInput('');
                          setViewDocsReq({ req, mode: 'proof', docs: req.proofAttachments });
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-500 hover:border-emerald-600 rounded-lg text-xs font-semibold shadow-sm active:scale-[0.98] transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>View Proof Docs</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                          {req.proofAttachments.length}
                        </span>
                      </button>
                    )}
                    {req.proofDriveLink && (
                      <a
                        href={req.proofDriveLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-800 text-slate-700 hover:text-white border border-slate-300 hover:border-slate-800 rounded-lg text-xs font-semibold shadow-sm active:scale-[0.98] transition cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Open Drive Link</span>
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                      </a>
                    )}
                    {!['resolved', 'rejected'].includes(req.status) &&
                      (isAdmin ||
                        norm(effectiveUserDept) === norm(req.department) ||
                        norm(user?.name) === norm(req.supportTeamHeadName) ||
                        (req.assignedMemberName && norm(user?.name) === norm(req.assignedMemberName)) ||
                        (req.targetTeamLeaderName && norm(user?.name) === norm(req.targetTeamLeaderName))) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDataRemarkModalReq(req);
                            setDataRemarkText(req.dataRemarkPending ? req.dataRemark || '' : '');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-400 hover:border-amber-600 rounded-lg text-xs font-semibold shadow-sm transition cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{req.dataRemarkPending ? 'Update Missing Data Remark' : 'Request Missing Data'}</span>
                        </button>
                      )}
                    {canTargetTeamUpload && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenProofBoxMap((prev) => ({ ...prev, [req._id]: !prev[req._id] }))
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white border border-slate-900 rounded-lg text-xs font-semibold shadow-sm transition cursor-pointer"
                      >
                        <UploadCloud className="w-3.5 h-3.5 shrink-0" />
                        <span>{openProofBoxMap[req._id] ? 'Hide Proof Upload' : 'Upload Proof'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDetailsMap((prev) => ({ ...prev, [req._id]: !prev[req._id] }))
                      }
                      className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
                    >
                      {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>{showDetails ? 'Hide Details' : 'View Details'}</span>
                    </button>
                  </div>

                  {showAssignDropdown && (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-blue-900">
                        Assign Target Team Leader / Member ({req.department}):
                      </span>
                      <select
                        value={assignMemberMap[req._id] || ''}
                        onChange={(e) =>
                          setAssignMemberMap((prev) => ({ ...prev, [req._id]: e.target.value }))
                        }
                        className="flex-1 min-w-[200px] px-3 py-1.5 border border-blue-200 rounded-lg text-xs bg-white"
                      >
                        <option value="">Default (Team Leader / All Team Members)</option>
                        {assignCandidates.map((emp) => (
                          <option key={emp._id} value={emp._id}>
                            {emp.name} {emp.designation ? `(${emp.designation})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {canTargetTeamUpload && (openProofBoxMap[req._id] || queuedProofs.length > 0 || Boolean(proofDriveLinkMap[req._id]?.trim())) && (
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">
                          Upload Completion Proof Docs <span className="text-red-600">* Required</span>
                        </span>
                      </div>
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setProofDragReqId(req._id);
                        }}
                        onDragLeave={() => setProofDragReqId(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setProofDragReqId(null);
                          if (e.dataTransfer?.files?.length) {
                            addProofFiles(req._id, e.dataTransfer.files);
                          }
                        }}
                        className={`border-2 border-dashed rounded-xl p-4 text-center transition ${proofDragReqId === req._id
                          ? 'border-red-500 bg-red-50'
                          : 'border-slate-300 hover:border-red-400 bg-white'
                          }`}
                      >
                        <UploadCloud className="w-6 h-6 mx-auto text-red-500 mb-1" />
                        <p className="text-xs font-semibold text-gray-700">
                          Upload Completion Proof Docs — Drag & drop here, or{' '}
                          <label className="text-red-600 hover:underline cursor-pointer">
                            browse
                            <input
                              type="file"
                              multiple
                              accept="image/*,.pdf,.xls,.xlsx,.csv,.doc,.docx,.txt"
                              onChange={(e) => {
                                addProofFiles(req._id, e.target.files);
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          At least 1 document is required before submitting completion proof (max 10 files)
                        </p>
                      </div>
                      {queuedProofs.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                          {queuedProofs.map((entry, idx) => {
                            const f = entry.file || entry;
                            const previewUrl = entry.previewUrl || '';
                            const isImage = f.type?.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(f.name || '');
                            const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
                            return (
                              <div
                                key={`${f.name}-${idx}`}
                                className="flex items-center gap-2.5 p-2 bg-white border border-slate-200 rounded-xl shadow-sm"
                              >
                                {isImage && previewUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => setPrePreview({ url: previewUrl, name: f.name, isImage: true, isPdf: false })}
                                    className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 shrink-0 hover:opacity-90"
                                    title="Click to preview"
                                  >
                                    <img
                                      src={previewUrl}
                                      alt={f.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ) : (
                                  <div className="w-12 h-12 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                                    <FileText className="w-5 h-5" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-slate-800 truncate" title={f.name}>{f.name}</p>
                                  <p className="text-[10px] text-slate-400">{formatBytes(f.size)}</p>
                                  {(isImage || isPdf) && previewUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setPrePreview({ url: previewUrl, name: f.name, isImage, isPdf })}
                                      className="text-[11px] font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 mt-0.5"
                                    >
                                      <Eye className="w-3 h-3" /> Preview
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeProofFile(req._id, idx)}
                                  className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg shrink-0"
                                  title="Remove file"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {proofUploadProgress[req._id] > 0 && (
                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-2.5 space-y-1">
                          <div className="flex justify-between text-[11px] font-bold text-blue-800">
                            <span>
                              {proofUploadProgress[req._id] < 100 ? '⏳ Uploading proof documents...' : '✅ Upload Complete!'}
                            </span>
                            <span>{proofUploadProgress[req._id]}%</span>
                          </div>
                          <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-600 transition-all duration-200"
                              style={{ width: `${proofUploadProgress[req._id]}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <div className="space-y-1.5 pt-1">
                        <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-slate-500" />
                          <span>Google Drive Link (Optional if files uploaded)</span>
                        </label>
                        <input
                          type="url"
                          value={proofDriveLinkMap[req._id] || ''}
                          onChange={(e) =>
                            setProofDriveLinkMap((prev) => ({ ...prev, [req._id]: e.target.value }))
                          }
                          placeholder="https://drive.google.com/drive/folders/..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-500"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-600">
                          {queuedProofs.length > 0 && proofDriveLinkMap[req._id]?.trim()
                            ? `${queuedProofs.length} file(s) + Drive link ready`
                            : queuedProofs.length > 0
                            ? `${queuedProofs.length} file(s) ready to submit`
                            : proofDriveLinkMap[req._id]?.trim()
                            ? 'Drive link ready to submit'
                            : 'Attach files or paste a Drive link'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUploadProof(req._id)}
                          className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer transition"
                        >
                          Submit Proof to Raised Team
                        </button>
                      </div>
                    </div>
                  )}

                    {canDeptHead || canSupportHead || canRequesterVerify || canAdminApprove || (canTargetTeamUpload && req.status === 'approved_for_member') ? (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
                    {canDeptHead && (
                      <>
                        <button
                          onClick={() =>
                            setConfirmAction({
                              title: sameHead ? 'Confirm Dept Head Approval?' : 'Confirm Requester Head Approval?',
                              message: `${req.requestNumber} — ${req.title}. ${sameHead
                                ? 'This will approve the request and assign it to the selected target team.'
                                : 'This will forward the request to the Target Department Head for assignment.'
                                }`,
                              confirmLabel: 'Yes, Approve',
                              variant: 'emerald',
                              onConfirm: () => handleDeptHeadAction(req, 'approve')
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />{' '}
                          {sameHead ? 'Dept Head Approve & Assign Team' : 'Requester Head Approve'}
                        </button>
                        <button
                          onClick={() =>
                            setConfirmAction({
                              title: 'Reject Support Request?',
                              message: `Are you sure you want to reject ${req.requestNumber} — ${req.title}?`,
                              confirmLabel: 'Yes, Reject',
                              variant: 'red',
                              onConfirm: () => handleDeptHeadAction(req, 'reject')
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {canSupportHead && (
                      <>
                        <button
                          onClick={() =>
                            setConfirmAction({
                              title: 'Confirm Target Head Approval?',
                              message: `Approve ${req.requestNumber} — ${req.title} and assign it to the selected team member?`,
                              confirmLabel: 'Yes, Approve & Assign',
                              variant: 'blue',
                              onConfirm: () => handleSupportHeadAction(req, 'approve')
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Target Head Approve & Assign Team
                        </button>
                        <button
                          onClick={() =>
                            setConfirmAction({
                              title: 'Reject Support Request?',
                              message: `Are you sure you want to reject ${req.requestNumber} — ${req.title}?`,
                              confirmLabel: 'Yes, Reject',
                              variant: 'red',
                              onConfirm: () => handleSupportHeadAction(req, 'reject')
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {canTargetTeamUpload && req.status === 'approved_for_member' && (
                      <button
                        onClick={() => handleMemberStatus(req._id, 'in_progress')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg"
                      >
                        <Play className="w-3.5 h-3.5" /> Start Work
                      </button>
                    )}
                    {canRequesterVerify && (
                      <>
                        <button
                          onClick={() =>
                            setConfirmAction({
                              title: 'Accept Proof & Resolve?',
                              message: `Confirm you checked the proof documents for ${req.requestNumber} — ${req.title}. This will mark the request Approved & Resolved immediately.`,
                              confirmLabel: 'Yes, Accept & Resolve',
                              variant: 'teal',
                              onConfirm: () => handleRequesterVerify(req._id, 'approve')
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Accept Proof & Resolve
                        </button>
                        <button
                          onClick={() => {
                            const r = window.prompt('Enter remark for re-upload:');
                            if (r && r.trim()) {
                              setConfirmAction({
                                title: 'Send Back for Re-upload?',
                                message: `Send remark "${r.trim()}" back to the target team for ${req.requestNumber}?`,
                                confirmLabel: 'Yes, Send Remark',
                                variant: 'amber',
                                onConfirm: () => handleRequesterVerify(req._id, 'remark', r.trim())
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg"
                        >
                          <Clock className="w-3.5 h-3.5" /> Remark & Re-upload
                        </button>
                      </>
                    )}
                    {canAdminApprove && (
                      <button
                        onClick={() =>
                          setConfirmAction({
                            title: 'Confirm Final Admin Approval?',
                            message: `This will mark ${req.requestNumber} — ${req.title} as Resolved & Approved.`,
                            confirmLabel: 'Yes, Final Approve',
                            variant: 'emerald',
                            onConfirm: () => handleAdminApprove(req._id)
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Admin Final Approve
                      </button>
                    )}
                  </div>
                    ) : null}

                  {showDetails && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Activity Timeline
                      </p>
                      {Array.isArray(req.approvalHistory) && req.approvalHistory.length > 0 ? (
                        <div className="space-y-2">
                          {req.approvalHistory.map((h, idx) => (
                            <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-200/70 last:border-b-0 pb-1.5 last:pb-0">
                              <div className="text-slate-700">
                                <span className="font-semibold text-slate-900">{h.byName || 'System'}</span>{' '}
                                <span className="capitalize text-slate-600">
                                  — {h.stage === 'member_action' && h.action === 'assigned' ? 'Started work' : h.action || h.stage}
                                </span>
                                {h.remarks && h.remarks !== 'Started work' ? <span className="text-slate-500"> ({h.remarks})</span> : null}
                              </div>
                              {h.at && (
                                <span className="text-[11px] text-slate-400 shrink-0">
                                  {new Date(h.at).toLocaleString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: true
                                  })}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">No activity logs recorded yet.</p>
                      )}
                    </div>
                  )}
                </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {viewDocsReq && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-6xl w-full p-6 space-y-4 shadow-2xl border-2 border-slate-200 max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-3 shrink-0">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {viewDocsReq.req.requestNumber} — {viewDocsReq.req.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {viewDocsReq.mode === 'proof' ? 'Completion Proof Documents' : 'Reference Documents'} ({viewDocsReq.docs.length})
                </p>
              </div>
              <button onClick={() => setViewDocsReq(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 flex-1 min-h-0 overflow-hidden">
              <div className="space-y-2 overflow-y-auto pr-1 max-h-[68vh]">
                {viewDocsReq.docs.map((att, i) => {
                  const fileUrl = att.url?.startsWith('http') ? att.url : `${backendOrigin}${att.url}`;
                  const isImg = att.mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(att.originalName || '');
                  const active = i === selectedDocIdx;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedDocIdx(i)}
                      className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border transition ${active ? 'bg-red-50 border-red-400' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                    >
                      {isImg ? (
                        <img src={fileUrl} alt={att.originalName} className="w-10 h-10 object-cover rounded-lg border shrink-0" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-red-100 text-red-700 flex items-center justify-center shrink-0 font-bold text-[10px]">
                          DOC
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-800 truncate">{att.originalName}</p>
                        <p className="text-[10px] text-slate-400">{formatBytes(att.size)}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-3 bg-slate-100 rounded-xl border border-slate-200 flex flex-col p-3 min-h-[420px] max-h-[68vh]">
                {(() => {
                  const att = viewDocsReq.docs[selectedDocIdx];
                  if (!att) return <p className="text-xs text-slate-400 m-auto">Select a document to preview</p>;
                  const fileUrl = att.url?.startsWith('http') ? att.url : `${backendOrigin}${att.url}`;
                  const isImg = att.mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(att.originalName || '');
                  const isPdf = att.mimeType === 'application/pdf' || /\.pdf$/i.test(att.originalName || '');
                  const isExcel = /\.(xlsx|xls|csv)$/i.test(att.originalName || '');
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200 shrink-0">
                        <span className="text-xs font-bold text-slate-800 truncate">{att.originalName}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => downloadFile(fileUrl, att.originalName)}
                            className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Download
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSupportDoc(viewDocsReq.req._id, selectedDocIdx, viewDocsReq.mode)}
                              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto bg-white rounded-lg border border-slate-200 p-2">
                        {isImg ? (
                          <img src={fileUrl} alt={att.originalName} className="max-h-[48vh] max-w-full object-contain rounded" />
                        ) : isPdf ? (
                          <iframe src={`${fileUrl}#navpanes=0&view=FitH`} title={att.originalName} className="w-full h-[48vh] rounded bg-white" />
                        ) : isExcel ? (
                          <ExcelPreview url={fileUrl} />
                        ) : (
                          <div className="text-center space-y-2 p-6">
                            <p className="text-sm font-bold text-slate-700">{att.originalName}</p>
                            <button
                              type="button"
                              onClick={() => downloadFile(fileUrl, att.originalName)}
                              className="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Download Document
                            </button>
                          </div>
                        )}
                      </div>
                      {viewDocsReq.mode === 'proof' &&
                        viewDocsReq.req.status === 'pending_requester_verify' &&
                        (isAdmin ||
                          String(viewDocsReq.req.requestedBy?._id || viewDocsReq.req.requestedBy) === String(user?._id) ||
                          isHeadOrCoHead(user?.name, viewDocsReq.req.departmentHeadName, viewDocsReq.req.requesterDepartment)) && (
                          <div className="pt-2.5 mt-2 border-t border-slate-200 flex items-center gap-2 shrink-0">
                            <input
                              type="text"
                              placeholder="Add remark if doc needs correction..."
                              value={remarkInput}
                              onChange={(e) => setRemarkInput(e.target.value)}
                              className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                            />
                            <button
                              type="button"
                              disabled={!remarkInput.trim()}
                              onClick={() =>
                                setConfirmAction({
                                  title: 'Send Back for Re-upload?',
                                  message: `Send remark "${remarkInput.trim()}" back to the target team for ${viewDocsReq.req.requestNumber}?`,
                                  confirmLabel: 'Yes, Send Remark',
                                  variant: 'amber',
                                  onConfirm: () => handleRequesterVerify(viewDocsReq.req._id, 'remark', remarkInput)
                                })
                              }
                              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                            >
                              Remark & Re-upload
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  title: 'Accept Proof & Resolve?',
                                  message: `Confirm you checked the proof documents for ${viewDocsReq.req.requestNumber}. This will mark the request Approved & Resolved immediately.`,
                                  confirmLabel: 'Yes, Accept & Resolve',
                                  variant: 'teal',
                                  onConfirm: () => handleRequesterVerify(viewDocsReq.req._id, 'approve')
                                })
                              }
                              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg"
                            >
                              Accept Proof & Resolve
                            </button>
                          </div>
                        )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {prePreview && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/80 flex items-center justify-center p-4"
          onClick={() => setPrePreview(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <span className="text-sm font-bold text-slate-900 truncate">{prePreview.name}</span>
              <button
                type="button"
                onClick={() => setPrePreview(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-900 flex items-center justify-center overflow-auto p-3">
              {prePreview.isImage ? (
                <img
                  src={prePreview.url}
                  alt={prePreview.name}
                  className="max-h-[75vh] w-auto object-contain rounded"
                />
              ) : prePreview.isPdf ? (
                <iframe
                  src={prePreview.url}
                  title={prePreview.name}
                  className="w-full h-[75vh] bg-white rounded"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}

      {dataRemarkModalReq && (
        <div
          className="fixed inset-0 z-[85] bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setDataRemarkModalReq(null)}
        >
          <form
            onSubmit={handleSubmitDataRemark}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Request Missing Data
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {dataRemarkModalReq.requestNumber} · {dataRemarkModalReq.requestedByName || 'Requester'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDataRemarkModalReq(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">
                What data is missing? *
              </label>
              <textarea
                value={dataRemarkText}
                onChange={(e) => setDataRemarkText(e.target.value)}
                rows={4}
                placeholder="Mention clearly what data is missing (e.g., college name, SPOC phone number, date, poster size, Excel file...)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-600 resize-y"
                required
              />
              <p className="text-[11px] text-slate-600">
                This will show as a <strong>mandatory popup</strong> to <strong>{dataRemarkModalReq.requestedByName || 'the requester'}</strong>. They must submit the missing data before closing it.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDataRemarkModalReq(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDataRemark}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {savingDataRemark ? 'Sending...' : 'Send Mandatory Remark'}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmAction && (
        <div
          className="fixed inset-0 z-[80] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{confirmAction.title}</h3>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-3">
              {confirmAction.message}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmAction.onConfirm;
                  setConfirmAction(null);
                  if (fn) await fn();
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold text-white transition ${confirmAction.variant === 'red'
                  ? 'bg-red-600 hover:bg-red-700'
                  : confirmAction.variant === 'amber'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : confirmAction.variant === 'blue'
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : confirmAction.variant === 'teal'
                        ? 'bg-teal-600 hover:bg-teal-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
              >
                {confirmAction.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
