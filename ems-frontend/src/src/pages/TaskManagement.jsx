import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import API, { clearApiCache } from '../services/api';
import { downloadFile } from '../utils/downloadFile';
import LogoSpinner from '../components/LogoSpinner';
import useDepartments from '../hooks/useDepartments';
import { useAuth } from '../context/AuthContext';
import { 
  CheckSquare, 
  Plus, 
  Search, 
  Edit3, 
  Trash2, 
  Award, 
  X, 
  UserCheck,
  Calendar,
  AlertTriangle,
  ChevronDown,
  Clock,
  Sparkles,
  CheckCircle2,
  Ban,
  Layers,
  LayoutGrid,
  List,
  UploadCloud,
  Paperclip,
  FileText
} from 'lucide-react';

const TaskManagement = () => {
  const { user } = useAuth();
  const isMainAdmin = user?.role === 'admin';
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'cards'
  const [uploadModalTask, setUploadModalTask] = useState(null);
  const [uploadPreviews, setUploadPreviews] = useState([]); // [{ file, previewUrl }]
  const [uploadDragActive, setUploadDragActive] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState({});
  const [confirmStatusAction, setConfirmStatusAction] = useState(null); // { task, newStatus, mode }
  const { departmentNames: dynamicDeptNames } = useDepartments();
  const departments = dynamicDeptNames.length > 0 ? dynamicDeptNames : ['COI (Center Of Information)', 'Sales And Marketing', 'Software Development'];

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const [deleteTaskObj, setDeleteTaskObj] = useState(null);
  const [activeDropdownTaskId, setActiveDropdownTaskId] = useState(null);

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'Completed': 
        return 'bg-emerald-50 text-emerald-700 border-emerald-200/90 hover:bg-emerald-100/80';
      case 'Pending Review': 
        return 'bg-purple-50 text-purple-700 border-purple-200/90 hover:bg-purple-100/80';
      case 'In Progress': 
        return 'bg-sky-50 text-sky-700 border-sky-200/90 hover:bg-sky-100/80';
      case 'Cancelled': 
        return 'bg-slate-100 text-slate-600 border-slate-200/90 hover:bg-slate-200/80';
      default: 
        return 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100/80';
    }
  };

  const getStatusDotColor = (status) => {
    switch (status) {
      case 'Completed': return 'bg-emerald-500';
      case 'Pending Review': return 'bg-purple-500 animate-pulse';
      case 'In Progress': return 'bg-sky-500';
      case 'Cancelled': return 'bg-slate-400';
      default: return 'bg-amber-500';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'Completed': return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />;
      case 'Pending Review': return <Clock className="w-3.5 h-3.5 text-purple-600" />;
      case 'In Progress': return <Sparkles className="w-3.5 h-3.5 text-sky-600" />;
      case 'Cancelled': return <Ban className="w-3.5 h-3.5 text-slate-400" />;
      default: return <Clock className="w-3.5 h-3.5 text-amber-600" />;
    }
  };

  const getPriorityBadgeStyle = (priority) => {
    switch (priority) {
      case 'Urgent': return 'bg-rose-50 text-rose-700 border-rose-200/80 font-bold';
      case 'High': return 'bg-amber-50 text-amber-800 border-amber-200/80 font-bold';
      case 'Medium': return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 font-semibold';
      default: return 'bg-slate-100 text-slate-600 border-slate-200/80 font-medium';
    }
  };

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    assignedTo: '',
    points: 20,
    priority: 'Medium',
    dueDate: '',
  });

  const [successBanner, setSuccessBanner] = useState(null);
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [taskFiles, setTaskFiles] = useState([]);
  const [updatingTaskId, setUpdatingTaskId] = useState(null);
  const [viewTaskDocs, setViewTaskDocs] = useState(null);
  const [selectedDocIdx, setSelectedDocIdx] = useState(0);
  const [docRemark, setDocRemark] = useState('');
  const [savingRemark, setSavingRemark] = useState(false);
  const [cardProofFiles, setCardProofFiles] = useState({});
  const [cardUploadProgress, setCardUploadProgress] = useState({});

  const addUploadFiles = (fileList) => {
    const incoming = Array.from(fileList || []).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file)
    }));
    if (!incoming.length) return;
    setUploadPreviews((prev) => {
      const merged = [...prev, ...incoming];
      if (merged.length > 10) {
        merged.slice(10).forEach((item) => item?.previewUrl && URL.revokeObjectURL(item.previewUrl));
      }
      return merged.slice(0, 10);
    });
  };

  const removeUploadFile = (idx) => {
    setUploadPreviews((prev) => {
      const target = prev[idx];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const closeUploadModal = () => {
    uploadPreviews.forEach((item) => item?.previewUrl && URL.revokeObjectURL(item.previewUrl));
    setUploadPreviews([]);
    setUploadModalTask(null);
    setUploadDragActive(false);
  };

  const handleUploadCardProof = async (task, customFiles = null) => {
    const files = customFiles || cardProofFiles[task._id] || [];
    if (files.length === 0) return;
    try {
      const fd = new FormData();
      const nextStatus = task.status === 'Completed' ? task.status : 'Pending Review';
      fd.append('status', nextStatus);
      files.forEach((f) => fd.append('attachments', f.file || f));
      setCardUploadProgress((prev) => ({ ...prev, [task._id]: 1 }));
      const res = await API.patch(`/tasks/${task._id}/status`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(99, Math.round((evt.loaded * 100) / evt.total));
            setCardUploadProgress((prev) => ({ ...prev, [task._id]: pct }));
          }
        }
      });
      clearApiCache();
      setCardUploadProgress((prev) => ({ ...prev, [task._id]: 100 }));
      setTimeout(() => setCardUploadProgress((prev) => ({ ...prev, [task._id]: 0 })), 1200);
      setCardProofFiles((prev) => ({ ...prev, [task._id]: [] }));
      if (res?.data?._id) {
        setTasks((prev) => prev.map((t) => (t._id === task._id ? res.data : t)));
      }
      window.dispatchEvent(new CustomEvent('ems:tasks-updated'));
      if (customFiles) closeUploadModal();
      setSuccessBanner(
        nextStatus === 'Pending Review'
          ? `Uploaded ${files.length} proof document(s) for "${task.title}" and sent for review.`
          : `Uploaded ${files.length} proof document(s) for "${task.title}".`
      );
    } catch (err) {
      console.error('Failed to upload proof', err);
      setCardUploadProgress((prev) => ({ ...prev, [task._id]: 0 }));
    }
  };

  const handleDeleteTaskDoc = async (taskId, idx, mode) => {
    if (!window.confirm('Delete this document permanently for everyone?')) return;
    try {
      const typeParam = mode === 'reference' ? 'reference' : 'proof';
      const res = await API.delete(`/tasks/${taskId}/attachment/${idx}?type=${typeParam}`);
      if (res?.data?._id) {
        setTasks((prev) => prev.map((t) => (t._id === taskId ? res.data : t)));
        const nextDocs = typeParam === 'reference' ? res.data.referenceDocs : res.data.attachments;
        if (!nextDocs || nextDocs.length === 0) {
          setViewTaskDocs(null);
        } else {
          setSelectedDocIdx((i) => Math.min(i, nextDocs.length - 1));
          setViewTaskDocs({ ...res.data, _viewerMode: mode, _viewerDocs: nextDocs });
        }
      }
      setSuccessBanner('Document deleted for everyone.');
    } catch (err) {
      console.error('Failed to delete document', err);
    }
  };

  const handleSaveDocRemark = async (taskId, attachmentIndex) => {
    if (!docRemark.trim()) return;
    try {
      setSavingRemark(true);
      const res = await API.patch(`/tasks/${taskId}/attachment-remark`, {
        attachmentIndex,
        remark: docRemark.trim()
      });
      if (res?.data?._id) {
        setViewTaskDocs(res.data);
        setTasks((prev) => prev.map((t) => (t._id === taskId ? res.data : t)));
      }
      setDocRemark('');
      setSuccessBanner('Document remark saved and sent to team for re-upload!');
    } catch (err) {
      console.error('Failed to save remark', err);
    } finally {
      setSavingRemark(false);
    }
  };

  const fetchInitialData = async (silent = false) => {
    try {
      if (!silent && tasks.length === 0) setLoading(true);
      const [tasksRes, empRes] = await Promise.all([
        API.get('/tasks'),
        API.get('/employees')
      ]);
      setTasks(tasksRes.data);
      const activeEmps = empRes.data.filter(e => e.status === 'Active');
      setEmployees(activeEmps);
      if (activeEmps.length > 0 && !formData.assignedTo) {
        setFormData(prev => ({ ...prev, assignedTo: activeEmps[0]._id }));
      }
    } catch (err) {
      console.error('Failed to load tasks', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
    if (searchParams.get('add') === 'true') {
      setShowAddModal(true);
    }
  }, [searchParams]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    setSuccessBanner(null);
    setIsSubmitting(true);
    try {
      clearApiCache();
      let payload = { ...formData, status: 'In Progress' };
      let config = {};
      if (taskFiles.length > 0) {
        const fd = new FormData();
        Object.entries(payload).forEach(([k, v]) => {
          if (v !== undefined && v !== null) fd.append(k, v);
        });
        taskFiles.forEach((f) => fd.append('attachments', f));
        payload = fd;
        config = { headers: { 'Content-Type': 'multipart/form-data' } };
      }
      const res = await API.post('/tasks', payload, config);
      setTaskFiles([]);
      clearApiCache();
      setShowAddModal(false);
      resetForm();
      setSuccessBanner('Task assigned successfully! It is now active under In Progress.');
      if (res.data && res.data._id) {
        setTasks(prev => [res.data, ...prev.filter(t => t._id !== res.data._id)]);
      }
      await fetchInitialData(true);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to create task');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditTask = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    setSuccessBanner(null);
    setIsSubmitting(true);
    try {
      clearApiCache();
      const res = await API.put(`/tasks/${editTask._id}`, formData);
      clearApiCache();
      setEditTask(null);
      resetForm();
      setSuccessBanner('Task updated successfully.');
      if (res.data && res.data._id) {
        setTasks(prev => prev.map(t => t._id === res.data._id ? res.data : t));
      }
      await fetchInitialData(true);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to update task');
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestStatusChange = (task, newStatus, mode = 'status') => {
    if (!task || task.status === newStatus) return;
    setConfirmStatusAction({ task, newStatus, mode });
  };

  const handleStatusChange = async (taskId, newStatus) => {
    try {
      setUpdatingTaskId(taskId);
      setSuccessBanner(null);
      clearApiCache();
      const res = await API.patch(`/tasks/${taskId}/status`, { status: newStatus });
      clearApiCache();
      if (res.data && res.data._id) {
        setTasks(prev => prev.map(t => t._id === res.data._id ? res.data : t));
      }
      if (newStatus === 'Completed') {
        setSuccessBanner('Task completion approved successfully! Performance points awarded to employee.');
      } else if (newStatus === 'In Progress') {
        setSuccessBanner('Task sent back to employee for revision.');
      } else if (newStatus === 'Pending Review') {
        setSuccessBanner('Task status changed to Pending Review.');
      }
      await fetchInitialData(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update task status');
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleDeleteTask = async () => {
    if (!deleteTaskObj) return;
    try {
      setSuccessBanner(null);
      clearApiCache();
      const deletedId = deleteTaskObj._id;
      await API.delete(`/tasks/${deletedId}`);
      clearApiCache();
      setDeleteTaskObj(null);
      setTasks(prev => prev.filter(t => t._id !== deletedId));
      setSuccessBanner('Task deleted successfully!');
      await fetchInitialData(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete task');
    }
  };

  const isAfter7PM = () => new Date().getHours() >= 19;

  const getMinTaskDueDate = () => {
    const d = new Date();
    if (d.getHours() >= 19) d.setDate(d.getDate() + 1);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const formatAssignedDateTime = (dateVal) => {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      assignedTo: employees[0]?._id || '',
      points: 20,
      priority: 'Medium',
      dueDate: getMinTaskDueDate(),
    });
    setFormError(null);
  };

  const openEditModal = (task) => {
    setEditTask(task);
    setFormData({
      title: task.title,
      description: task.description,
      assignedTo: task.assignedTo?._id || task.assignedTo,
      points: task.points,
      priority: task.priority,
      dueDate: task.dueDate ? task.dueDate.split('T')[0] : '',
    });
  };

  const isOverdue = (task) => {
    if (!task?.dueDate || task.status === 'Completed' || task.status === 'Cancelled') return false;
    const due = new Date(task.dueDate);
    due.setHours(23, 59, 59, 999);
    return due < new Date();
  };

  const getLatestProofMeta = (task) => {
    const atts = Array.isArray(task?.attachments) ? task.attachments : [];
    if (atts.length === 0) return null;
    const withMeta = [...atts].reverse().find((a) => a?.uploadedByName);
    return {
      count: atts.length,
      uploadedByName: withMeta?.uploadedByName || '',
      uploadedAt: withMeta?.uploadedAt || null
    };
  };

  const getStatusSolidBadge = (status) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-700 text-white';
      case 'Pending Review':
        return 'bg-purple-700 text-white';
      case 'In Progress':
        return 'bg-blue-700 text-white';
      case 'Cancelled':
        return 'bg-slate-500 text-white';
      default:
        return 'bg-amber-600 text-white';
    }
  };

  const overdueTasks = tasks.filter(isOverdue).length;

  const filteredTasks = tasks.filter((t) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      (t.title || '').toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      (t.department || '').toLowerCase().includes(q) ||
      (t.assignedByName || '').toLowerCase().includes(q) ||
      (t.assignedTo?.name && t.assignedTo.name.toLowerCase().includes(q));

    const matchesStatus =
      statusFilter === 'All'
        ? true
        : statusFilter === 'Overdue'
        ? isOverdue(t)
        : t.status === statusFilter;
    const matchesPriority = priorityFilter === 'All' || t.priority === priorityFilter;
    const taskDept = t.assignedTo?.department || t.department || '';
    const matchesDept = deptFilter === 'All' || taskDept === deptFilter;

    return matchesSearch && matchesStatus && matchesPriority && matchesDept;
  });

  const totalTasks = tasks.length;
  const reviewTasks = tasks.filter(t => t.status === 'Pending Review').length;
  const pendingTasks = tasks.filter(t => t.status === 'Pending').length;
  const inProgressTasks = tasks.filter(t => t.status === 'In Progress').length;
  const completedTasks = tasks.filter(t => t.status === 'Completed').length;

  const getStatusTopBar = (status) => {
    switch (status) {
      case 'Completed': return 'bg-emerald-500';
      case 'Pending Review': return 'bg-purple-600';
      case 'In Progress': return 'bg-sky-500';
      case 'Cancelled': return 'bg-slate-400';
      default: return 'bg-amber-500';
    }
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Unified EMS Page Header & Underline Tabs */}
      <div className="bg-white border border-slate-300 rounded-lg overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#DC2C2B] text-white flex items-center justify-center shrink-0">
              <CheckSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                Task Management
              </h1>
              <p className="text-xs font-medium text-slate-600 mt-0.5">
                {isMainAdmin
                  ? 'Full tracking: assigned by, proof uploaded by, completion & approval status'
                  : 'Assign objectives, track deadlines, and monitor deliverables'}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              resetForm();
              setShowAddModal(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-bold py-2 px-4 rounded-lg transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Task</span>
          </button>
        </div>

        {/* Clean Underline Status Tabs (Mobile Scroll-Safe) */}
        <div className="border-t border-slate-200 bg-slate-50 px-2 sm:px-4 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {[
              { id: 'All', label: 'All Tasks', count: totalTasks },
              { id: 'Pending Review', label: 'Needs Review', count: reviewTasks },
              { id: 'In Progress', label: 'In Progress', count: inProgressTasks },
              { id: 'Overdue', label: 'Overdue', count: overdueTasks },
              ...(pendingTasks > 0 ? [{ id: 'Pending', label: 'Pending', count: pendingTasks }] : []),
              { id: 'Completed', label: 'Completed', count: completedTasks }
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm whitespace-nowrap border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#DC2C2B] text-[#DC2C2B] font-extrabold bg-white'
                      : 'border-transparent text-slate-700 font-semibold hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-[#DC2C2B] text-white'
                        : tab.id === 'Overdue' && tab.count > 0
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : tab.id === 'Pending Review' && tab.count > 0
                        ? 'bg-purple-100 text-purple-800 border border-purple-300'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {successBanner && (
        <div className="bg-emerald-50 border border-emerald-300 px-4 py-3 rounded-lg text-xs flex items-center justify-between font-bold text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sharp Single Bordered KPI Summary Strip — Clickable */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 bg-white border border-slate-300 rounded-lg overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        {[
          { id: 'All', label: 'Total Tasks', value: totalTasks, sub: 'All records', cls: 'text-slate-900' },
          { id: 'Pending Review', label: 'Needs Review', value: reviewTasks, sub: 'Waiting approval', cls: 'text-purple-700' },
          { id: 'In Progress', label: 'In Progress', value: inProgressTasks, sub: 'Not completed', cls: 'text-blue-700' },
          { id: 'Overdue', label: 'Overdue', value: overdueTasks, sub: 'Past due date', cls: 'text-rose-700' },
          { id: 'Completed', label: 'Completed', value: completedTasks, sub: 'Done & approved', cls: 'text-emerald-700' }
        ].map((k) => {
          const active = statusFilter === k.id;
          return (
            <button
              key={k.id}
              type="button"
              onClick={() => setStatusFilter(k.id)}
              className={`px-4 py-3 text-left transition cursor-pointer ${
                active ? 'bg-slate-100 ring-1 ring-inset ring-slate-400' : 'bg-white hover:bg-slate-50'
              }`}
            >
              <p className={`text-[11px] font-bold uppercase tracking-wider ${k.cls}`}>{k.label}</p>
              <p className={`text-2xl font-extrabold tabular-nums mt-0.5 ${k.cls}`}>{k.value}</p>
              <p className="text-[11px] font-medium text-slate-600 mt-0.5">{k.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Filter & View Mode Toolbar */}
      <div className="bg-white rounded-lg border border-slate-300 p-3 flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={
              isMainAdmin
                ? 'Search task, department, assigned by, employee...'
                : 'Search task title, department, or employee...'
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-700"
          />
        </div>
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-700"
          >
            <option value="All">All Departments</option>
            {departments.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-700"
          >
            <option value="All">All Priorities</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Urgent">Urgent</option>
          </select>
          <div className="col-span-2 sm:col-span-1 inline-flex rounded-lg border border-slate-300 overflow-hidden divide-x divide-slate-300">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold cursor-pointer ${
                viewMode === 'table' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold cursor-pointer ${
                viewMode === 'cards' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
          </div>
        </div>
      </div>

      {/* Tasks Content: Table View OR Clean Uniform Cards View */}
      {loading ? (
        <LogoSpinner label="Syncing enterprise tasks..." />
      ) : filteredTasks.length === 0 ? (
        <div className="card-saas text-center py-16 space-y-3 border border-slate-200/80">
          <CheckSquare className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-700">No tasks found</h3>
          <p className="text-xs text-slate-500">Try another status tab, adjust filters, or create a new task.</p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-lg border border-slate-300 overflow-hidden">
          {/* Mobile Compact Register Cards */}
          <div className="lg:hidden divide-y divide-slate-200">
            {filteredTasks.map((task) => {
              const overdue = isOverdue(task);
              const proofMeta = getLatestProofMeta(task);
              const isDone = task.status === 'Completed';
              return (
                <div key={task._id} className="p-3.5 space-y-2.5 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getStatusSolidBadge(task.status)}`}>
                        {task.status === 'Pending Review' ? 'Needs Review' : task.status}
                      </span>
                      {overdue && (
                        <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-rose-50 border border-rose-300 text-rose-700 text-[10px] font-bold uppercase">
                          Overdue
                        </span>
                      )}
                      <h3 className="text-sm font-extrabold text-slate-900 mt-1.5 leading-snug">{task.title}</h3>
                      {task.description && (
                        <p className="text-xs text-slate-700 mt-0.5 line-clamp-2">{task.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => openEditModal(task)} className="p-1.5 rounded border border-slate-300 bg-white text-slate-700" title="Edit">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setDeleteTaskObj(task)} className="p-1.5 rounded border border-slate-300 bg-white text-rose-700" title="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs font-semibold text-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>Team: <strong>{task.assignedTo?.name || task.department || 'Unassigned'}</strong></span>
                    <span className={overdue ? 'text-rose-700 font-bold' : ''}>Due: {new Date(task.dueDate).toLocaleDateString('en-GB')}</span>
                    <span>{task.priority} · {task.points} pts</span>
                  </div>

                  {isMainAdmin && (
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 text-[11px] space-y-1">
                      <div className="text-slate-900">
                        <span className="font-bold">Assigned By:</span> {task.assignedByName || 'Admin'}
                        {task.createdAt ? ` · ${formatAssignedDateTime(task.createdAt)}` : ''}
                      </div>
                      <div className="text-slate-900">
                        <span className="font-bold">Proof Uploaded:</span>{' '}
                        {proofMeta
                          ? `${proofMeta.uploadedByName || 'Uploaded'} (${proofMeta.count})${proofMeta.uploadedAt ? ` · ${formatAssignedDateTime(proofMeta.uploadedAt)}` : ''}`
                          : 'No proof uploaded yet'}
                      </div>
                      {isDone && (
                        <div className="text-emerald-800 font-bold">
                          Completed{task.approvedByName ? ` by ${task.approvedByName}` : ''}
                          {task.completedAt ? ` · ${formatAssignedDateTime(task.completedAt)}` : ''}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {task.referenceDocs?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocIdx(0);
                          setDocRemark('');
                          setViewTaskDocs({ ...task, _viewerMode: 'reference', _viewerDocs: task.referenceDocs });
                        }}
                        className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-900 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Paperclip className="w-3.5 h-3.5" /> Ref ({task.referenceDocs.length})
                      </button>
                    )}
                    {task.attachments?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocIdx(0);
                          setDocRemark(task.attachments[0]?.remark || '');
                          setViewTaskDocs({ ...task, _viewerMode: 'proof', _viewerDocs: task.attachments });
                        }}
                        className="px-2.5 py-1.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Proof ({task.attachments.length})
                      </button>
                    )}
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => { setUploadPreviews([]); setUploadModalTask(task); }}
                        className="px-2.5 py-1.5 rounded border border-slate-300 bg-slate-100 text-slate-900 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <UploadCloud className="w-3.5 h-3.5" /> Add Proof
                      </button>
                    )}
                  </div>

                  {task.status === 'Pending Review' ? (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => requestStatusChange(task, 'In Progress', 'revise')}
                        className="py-2 rounded-lg border border-amber-400 bg-amber-50 text-amber-900 text-xs font-bold"
                      >
                        Revise
                      </button>
                      <button
                        type="button"
                        onClick={() => requestStatusChange(task, 'Completed', 'approve')}
                        className="py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold"
                      >
                        Approve &amp; Complete
                      </button>
                    </div>
                  ) : (
                    <select
                      value={task.status}
                      onChange={(e) => requestStatusChange(task, e.target.value, 'status')}
                      className="w-full py-2 px-3 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900"
                    >
                      <option value="In Progress">In Progress (Not Completed)</option>
                      <option value="Pending Review">Needs Review</option>
                      <option value="Completed">Completed</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Enterprise Task Register Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider">
                  <th className="py-3 px-3 text-center w-10 border-r border-slate-700">#</th>
                  <th className="py-3 px-3.5 min-w-[230px] border-r border-slate-700">Task &amp; Team</th>
                  <th className="py-3 px-3 text-center w-[140px] border-r border-slate-700">Status</th>
                  <th className="py-3 px-3 w-[115px] border-r border-slate-700">Due Date</th>
                  {isMainAdmin && (
                    <th className="py-3 px-3.5 min-w-[250px] border-r border-slate-700">Admin Tracking (Assigned / Proof)</th>
                  )}
                  <th className="py-3 px-3 w-[155px] border-r border-slate-700">Files &amp; Proof</th>
                  <th className="py-3 px-3 text-center w-[155px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTasks.map((task, idx) => {
                  const overdue = isOverdue(task);
                  const proofMeta = getLatestProofMeta(task);
                  const isDone = task.status === 'Completed';
                  return (
                    <tr key={task._id} className="hover:bg-slate-50 transition-colors align-top">
                      <td className="py-3.5 px-2 text-center font-bold text-slate-600 border-r border-slate-200 tabular-nums">
                        {idx + 1}
                      </td>

                      {/* Task Title, Desc, Full Team Name, Priority & Pts */}
                      <td className="py-3 px-3.5 border-r border-slate-200">
                        <div className="text-[13px] font-extrabold text-slate-900 leading-snug">
                          {task.title}
                        </div>
                        {task.description && (
                          <div className="text-xs text-slate-700 mt-0.5 line-clamp-2 leading-relaxed">
                            {task.description}
                          </div>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-bold text-slate-900">
                            {task.assignedTo?.name || task.department || 'Unassigned'}
                          </span>
                          <span className={`px-2 py-0.5 rounded border font-bold ${
                            task.priority === 'Urgent'
                              ? 'bg-rose-50 text-rose-800 border-rose-300'
                              : task.priority === 'High'
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}>
                            {task.priority}
                          </span>
                          <span className="font-bold text-slate-700 tabular-nums">{task.points} pts</span>
                        </div>
                      </td>

                      {/* Clear Instant Status */}
                      <td className="py-3 px-2.5 text-center border-r border-slate-200">
                        <span className={`inline-block w-full py-1 px-2 rounded text-[11px] font-bold uppercase ${getStatusSolidBadge(task.status)}`}>
                          {task.status === 'Pending Review' ? 'Needs Review' : task.status}
                        </span>
                        <div className="mt-1.5">
                          <select
                            value={task.status}
                            onChange={(e) => requestStatusChange(task, e.target.value, 'status')}
                            className="w-full text-[11px] font-semibold py-1 px-1.5 rounded border border-slate-300 bg-white text-slate-800 cursor-pointer focus:outline-none focus:border-slate-700"
                          >
                            <option value="In Progress">In Progress</option>
                            <option value="Pending Review">Needs Review</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </div>
                      </td>

                      {/* Due Date */}
                      <td className="py-3 px-3 border-r border-slate-200 whitespace-nowrap">
                        <div className={`text-xs font-extrabold tabular-nums ${overdue ? 'text-rose-700' : 'text-slate-900'}`}>
                          {new Date(task.dueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                        {overdue ? (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-300 text-rose-700 text-[10px] font-bold uppercase">
                            Overdue
                          </span>
                        ) : isDone ? (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-bold uppercase">
                            Done
                          </span>
                        ) : (
                          <span className="inline-block mt-1 text-[10px] font-semibold text-slate-600">Pending</span>
                        )}
                      </td>

                      {/* MAIN ADMIN ONLY AUDIT COLUMN */}
                      {isMainAdmin && (
                        <td className="py-3 px-3.5 border-r border-slate-200 space-y-1.5 text-[11px]">
                          <div>
                            <span className="font-bold text-slate-600 uppercase text-[10px]">Assigned By: </span>
                            <span className="font-bold text-slate-900">{task.assignedByName || 'Admin'}</span>
                            {task.createdAt && (
                              <div className="text-[10px] text-slate-600 tabular-nums">
                                {formatAssignedDateTime(task.createdAt)}
                              </div>
                            )}
                          </div>
                          <div className="pt-1 border-t border-slate-200">
                            <span className="font-bold text-slate-600 uppercase text-[10px]">Proof By: </span>
                            {proofMeta ? (
                              <>
                                <span className="font-bold text-emerald-800">
                                  {proofMeta.uploadedByName || 'Uploaded'}
                                </span>
                                {proofMeta.uploadedAt && (
                                  <div className="text-[10px] text-slate-600 tabular-nums">
                                    {formatAssignedDateTime(proofMeta.uploadedAt)}
                                  </div>
                                )}
                              </>
                            ) : (
                              <span className="font-semibold text-rose-700">No proof uploaded</span>
                            )}
                          </div>
                          {isDone && (
                            <div className="pt-1 border-t border-slate-200 text-emerald-800 font-bold">
                              Approved{task.approvedByName ? `: ${task.approvedByName}` : ''}
                              {task.completedAt && (
                                <div className="text-[10px] font-semibold text-emerald-700 tabular-nums">
                                  {formatAssignedDateTime(task.completedAt)}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      )}

                      {/* Files & Proof Buttons */}
                      <td className="py-3 px-3 border-r border-slate-200">
                        <div className="flex flex-col gap-1.5">
                          {task.referenceDocs?.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDocIdx(0);
                                setDocRemark('');
                                setViewTaskDocs({ ...task, _viewerMode: 'reference', _viewerDocs: task.referenceDocs });
                              }}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-[11px] font-bold cursor-pointer"
                            >
                              <Paperclip className="w-3 h-3" /> Ref ({task.referenceDocs.length})
                            </button>
                          )}
                          {task.attachments?.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDocIdx(0);
                                setDocRemark(task.attachments[0]?.remark || '');
                                setViewTaskDocs({ ...task, _viewerMode: 'proof', _viewerDocs: task.attachments });
                              }}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded border border-emerald-400 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Proof ({task.attachments.length})
                            </button>
                          )}
                          {!isDone && (
                            <button
                              type="button"
                              onClick={() => {
                                setUploadPreviews([]);
                                setUploadModalTask(task);
                              }}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-900 text-[11px] font-bold cursor-pointer"
                            >
                              <UploadCloud className="w-3 h-3" /> Add Proof
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-2.5 text-center">
                        <div className="flex flex-col gap-1.5">
                          {task.status === 'Pending Review' && (
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() => requestStatusChange(task, 'Completed', 'approve')}
                                disabled={updatingTaskId === task._id}
                                className="py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => requestStatusChange(task, 'In Progress', 'revise')}
                                disabled={updatingTaskId === task._id}
                                className="py-1.5 rounded border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold cursor-pointer"
                              >
                                Revise
                              </button>
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              onClick={() => openEditModal(task)}
                              className="py-1.5 px-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                              title="Edit Task"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                            <button
                              onClick={() => setDeleteTaskObj(task)}
                              className="py-1.5 px-2 rounded border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                              title="Delete Task"
                            >
                              <Trash2 className="w-3 h-3" /> Del
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (() => {
        const renderCard = (task) => {
          const overdue = isOverdue(task);
          const dueLabel = task.dueDate
            ? new Date(task.dueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
            : '—';
          const priorityDotClass =
            task.priority === 'Urgent'
              ? 'bg-red-600'
              : task.priority === 'High'
              ? 'bg-amber-500'
              : 'bg-slate-400';

          const priorityTextClass =
            task.priority === 'Urgent'
              ? 'text-red-700 font-semibold'
              : task.priority === 'High'
              ? 'text-amber-700 font-semibold'
              : 'text-slate-600 font-medium';

          const statusText =
            task.status === 'Pending Review' ? 'Needs Review' : task.status;

          return (
            <div
              key={task._id}
              className="group bg-white rounded-xl border border-slate-200 shadow-[0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-[0_6px_18px_rgba(15,23,42,0.08)] hover:border-slate-300 transition-all flex flex-col h-full relative"
            >
              {/* Card Body */}
              <div className="p-5 flex flex-col flex-1">
                {/* Top Meta & Actions */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs min-w-0">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${priorityDotClass}`} />
                      <span className={priorityTextClass}>{task.priority}</span>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="font-semibold text-slate-700 tabular-nums">{task.points} pts</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEditModal(task)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition cursor-pointer"
                      title="Edit Task"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTaskObj(task)}
                      className="p-1.5 text-slate-500 hover:text-red-700 bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-lg transition cursor-pointer"
                      title="Delete Task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Title & Description */}
                <div className="mt-3 flex-1">
                  <h3
                    className="font-bold text-[15px] text-slate-900 leading-snug line-clamp-2"
                    title={task.title}
                  >
                    {task.title}
                  </h3>
                  {task.description && (
                    <p className="text-[13px] text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                      {task.description}
                    </p>
                  )}
                </div>

                {/* Assignee & Due Date Row */}
                <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                      {(task.assignedTo?.name || task.department || 'U').charAt(0).toUpperCase()}
                    </div>
                    <span className="font-semibold text-slate-700 truncate">
                      {task.assignedTo?.name || task.department || 'Unassigned'}
                    </span>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 shrink-0 font-semibold tabular-nums ${overdue ? 'text-red-700' : 'text-slate-600'}`}>
                    <Calendar className={`w-3.5 h-3.5 ${overdue ? 'text-red-600' : 'text-slate-400'}`} />
                    <span>{overdue ? `Overdue · ${dueLabel}` : `Due ${dueLabel}`}</span>
                  </div>
                </div>

                {/* Main Admin Audit Box on Card View */}
                {isMainAdmin && (() => {
                  const proofMeta = getLatestProofMeta(task);
                  return (
                    <div className="mt-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] space-y-1">
                      <div className="text-slate-900">
                        <span className="font-bold">Assigned By:</span> {task.assignedByName || 'Admin'}
                        {task.createdAt ? ` · ${formatAssignedDateTime(task.createdAt)}` : ''}
                      </div>
                      <div className="text-slate-900">
                        <span className="font-bold">Proof By:</span>{' '}
                        {proofMeta ? (
                          <span className="font-semibold text-emerald-800">
                            {proofMeta.uploadedByName || 'Uploaded'} ({proofMeta.count})
                            {proofMeta.uploadedAt ? ` · ${formatAssignedDateTime(proofMeta.uploadedAt)}` : ''}
                          </span>
                        ) : (
                          <span className="font-semibold text-rose-700">No proof uploaded</span>
                        )}
                      </div>
                      {task.status === 'Completed' && (
                        <div className="text-emerald-800 font-bold">
                          Completed{task.approvedByName ? ` by ${task.approvedByName}` : ''}
                          {task.completedAt ? ` · ${formatAssignedDateTime(task.completedAt)}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Tactile Clickable File Buttons */}
                {(task.referenceDocs?.length > 0 || task.attachments?.length > 0 || task.status !== 'Completed') && (
                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    {task.referenceDocs?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocIdx(0);
                          setDocRemark('');
                          setViewTaskDocs({ ...task, _viewerMode: 'reference', _viewerDocs: task.referenceDocs });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-300 text-slate-800 text-xs font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition cursor-pointer"
                        title="View reference documents"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                        <span>View Ref</span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {task.referenceDocs.length}
                        </span>
                      </button>
                    )}
                    {task.attachments?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocIdx(0);
                          setDocRemark(task.attachments[0]?.remark || '');
                          setViewTaskDocs({ ...task, _viewerMode: 'proof', _viewerDocs: task.attachments });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 active:scale-[0.98] border border-slate-300 hover:border-emerald-400 text-slate-900 text-xs font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition cursor-pointer"
                        title="View uploaded proof documents"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>View Proof</span>
                        <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          {task.attachments.length}
                        </span>
                      </button>
                    )}
                    {task.status !== 'Completed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setUploadPreviews([]);
                          setUploadModalTask(task);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-[0.98] border border-slate-300 text-slate-800 text-xs font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition cursor-pointer"
                        title="Upload proof files"
                      >
                        <UploadCloud className="w-3.5 h-3.5 text-slate-600" />
                        <span>Add Proof</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Balanced Tactile Action Footer */}
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 rounded-b-xl">
                {task.status === 'Pending Review' ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => requestStatusChange(task, 'In Progress', 'revise')}
                      disabled={updatingTaskId === task._id}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-800 bg-white border border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.07)] hover:bg-amber-50 hover:border-amber-400 hover:text-amber-900 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
                    >
                      <Ban className="w-3.5 h-3.5 text-amber-600" />
                      <span>Revise</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => requestStatusChange(task, 'Completed', 'approve')}
                      disabled={updatingTaskId === task._id}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 border border-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.22)] hover:bg-emerald-700 hover:border-emerald-700 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{updatingTaskId === task._id ? 'Saving...' : 'Approve'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setActiveDropdownTaskId(activeDropdownTaskId === task._id ? null : task._id)}
                      disabled={updatingTaskId === task._id}
                      className="w-full inline-flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:border-slate-500 rounded-lg py-2 px-3 shadow-2xs transition cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${getStatusDotColor(task.status)}`} />
                        <span>{updatingTaskId === task._id ? 'Saving...' : statusText}</span>
                      </span>
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    </button>

                    {activeDropdownTaskId === task._id && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setActiveDropdownTaskId(null)}
                        />
                        <div className="absolute left-0 right-0 bottom-full mb-1.5 z-40 bg-white border border-slate-300 rounded-xl shadow-xl p-1.5 space-y-0.5">
                          <div className="px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100 mb-1">
                            Update Task Status
                          </div>
                          {[
                            { value: 'In Progress', label: 'In Progress', desc: 'Team is working' },
                            { value: 'Pending Review', label: 'Needs Review', desc: 'Ready for check' },
                            { value: 'Completed', label: 'Completed', desc: 'Approved & points added' },
                            { value: 'Cancelled', label: 'Cancelled', desc: 'Stopped / archived' }
                          ].map((opt) => {
                            const isCurrent = task.status === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setActiveDropdownTaskId(null);
                                  if (!isCurrent) requestStatusChange(task, opt.value, 'status');
                                }}
                                className={`w-full text-left px-2.5 py-2 rounded-lg transition flex items-center justify-between gap-2 ${
                                  isCurrent ? 'bg-slate-900 text-white' : 'hover:bg-slate-100 text-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotColor(opt.value)}`} />
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold leading-tight">{opt.label}</div>
                                    <div className={`text-[10px] leading-tight mt-0.5 ${isCurrent ? 'text-slate-300' : 'text-slate-500'}`}>
                                      {opt.desc}
                                    </div>
                                  </div>
                                </div>
                                {isCurrent && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        };

        // When viewing 'All', group cleanly by status so large task lists never feel messy
        if (statusFilter === 'All') {
          const groups = [
            { key: 'Pending Review', label: 'Needs Review', dot: 'bg-purple-500', desc: 'Waiting for your approval' },
            { key: 'In Progress', label: 'In Progress', dot: 'bg-sky-500', desc: 'Currently active' },
            { key: 'Pending', label: 'Pending', dot: 'bg-amber-500', desc: 'Not started yet' },
            { key: 'Completed', label: 'Completed', dot: 'bg-emerald-500', desc: 'Approved & delivered' },
            { key: 'Cancelled', label: 'Cancelled', dot: 'bg-slate-400', desc: 'Stopped / archived' }
          ]
            .map((g) => ({ ...g, items: filteredTasks.filter((t) => t.status === g.key) }))
            .filter((g) => g.items.length > 0);

          return (
            <div className="space-y-6">
              {groups.map((g) => {
                const isCollapsed = Boolean(collapsedSections[g.key]);
                return (
                  <section key={g.key} className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setCollapsedSections((prev) => ({ ...prev, [g.key]: !prev[g.key] }))}
                      className="w-full flex items-center justify-between gap-3 px-4 py-2.5 bg-white border border-slate-300 hover:border-slate-500 rounded-xl shadow-2xs transition text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${g.dot}`} />
                        <h2 className="text-sm font-bold text-slate-900">{g.label}</h2>
                        <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-800 text-[11px] font-bold">
                          {g.items.length}
                        </span>
                        <span className="text-xs text-slate-500 hidden sm:inline">— {g.desc}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 shrink-0">
                        {isCollapsed ? 'Show' : 'Hide'}
                        <ChevronDown className={`w-4 h-4 transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                        {g.items.map(renderCard)}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
            {filteredTasks.map(renderCard)}
          </div>
        );
      })()}

      {/* Delete Confirmation Modal */}
      {deleteTaskObj && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl my-auto">
            <div className="flex items-center gap-2 text-rose-600">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-bold text-slate-900">Delete Task</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-normal">
              Are you sure you want to delete task <strong className="text-slate-900">"{deleteTaskObj.title}"</strong>?
            </p>
            {deleteTaskObj.status === 'Completed' && (
              <p className="text-xs text-amber-800 bg-amber-50 p-3 rounded-xl border border-amber-200/60 font-medium">
                Note: Deleting a completed task will deduct {deleteTaskObj.points} points awarded to the employee.
              </p>
            )}
            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                onClick={() => setDeleteTaskObj(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteTask}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-xs transition-colors"
              >
                Delete Task
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Add / Edit Task Modal */}
      {(showAddModal || editTask) && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-xl w-full max-h-[90vh] flex flex-col relative shadow-xl my-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0 mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <CheckSquare className="w-5 h-5 text-slate-700" />
                  {editTask ? `Edit Task: ${editTask.title}` : 'Create & Assign Task'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Assign tasks and track performance points</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditTask(null);
                }}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Content */}
            <div className="overflow-y-auto pr-1 space-y-4 flex-1">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold">
                  {formError}
                </div>
              )}

            <form onSubmit={editTask ? handleEditTask : handleCreateTask} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Task Title</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="input-saas w-full text-sm"
                  placeholder="e.g. Develop Login API"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows="3"
                  required
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="input-saas w-full text-sm resize-none"
                  placeholder="Task guidelines and deliverables..."
                ></textarea>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Team / Department</label>
                  <select
                    value={formData.department || ''}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value, assignedTo: '' })}
                    className="input-saas text-sm w-full truncate font-medium"
                    required
                  >
                    <option value="">Select Team / Department</option>
                    {Array.from(new Set(employees.map((e) => e.department).filter(Boolean))).map((deptName) => (
                      <option key={deptName} value={deptName}>
                        {deptName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Points</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={formData.points}
                    onChange={(e) => setFormData({ ...formData, points: parseInt(e.target.value) || 0 })}
                    className="input-saas text-sm w-full font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    className="input-saas text-sm w-full font-medium"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    min={!editTask ? getMinTaskDueDate() : undefined}
                    value={formData.dueDate}
                    onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                    className="input-saas text-sm w-full font-medium"
                  />
                  {!editTask && isAfter7PM() && (
                    <p className="text-[11px] font-semibold text-amber-700 mt-1">
                      After 7:00 PM, due date must be tomorrow or later.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Attach Reference Document (Image, PDF, Excel, Word — Optional)
                </label>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer?.files?.length) {
                      setTaskFiles((prev) => [...prev, ...Array.from(e.dataTransfer.files)].slice(0, 10));
                    }
                  }}
                  className="border-2 border-dashed border-slate-200 hover:border-red-400 rounded-xl p-4 text-center bg-slate-50 transition"
                >
                  <p className="text-xs font-semibold text-slate-600">
                    Drag & drop files here, or{' '}
                    <label className="text-red-600 hover:underline cursor-pointer">
                      browse
                      <input
                        type="file"
                        multiple
                        accept="image/*,.pdf,.xls,.xlsx,.csv,.doc,.docx,.txt"
                        onChange={(e) => setTaskFiles(Array.from(e.target.files || []))}
                        className="hidden"
                      />
                    </label>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Images, PDF, Excel, Word up to 20 MB</p>
                </div>
                {taskFiles.length > 0 && (
                  <p className="text-[11px] text-emerald-700 font-semibold mt-1.5">
                    {taskFiles.length} file(s) selected: {taskFiles.map((f) => f.name).join(', ')}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setShowAddModal(false);
                    setEditTask(null);
                  }}
                  className="btn-secondary text-xs rounded-xl"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="btn-primary text-xs rounded-xl flex items-center gap-2 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Task...</span>
                    </>
                  ) : (
                    <span>{editTask ? 'Save Changes' : 'Create Task'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>,
      document.body
    )}

    {viewTaskDocs && createPortal(
      <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-6xl w-full p-6 space-y-4 shadow-2xl border-2 border-slate-200 max-h-[92vh] flex flex-col">
          <div className="flex items-center justify-between border-b pb-3 shrink-0">
            <div>
              <h3 className="text-lg font-bold text-slate-900">{viewTaskDocs.title}</h3>
              <p className="text-xs text-slate-500">
                {viewTaskDocs._viewerMode === 'reference'
                  ? `Reference Documents (${(viewTaskDocs._viewerDocs || []).length})`
                  : `Uploaded Proof Documents (${(viewTaskDocs._viewerDocs || viewTaskDocs.attachments || []).length})`}
                {' • Click any document to preview or download'}
              </p>
            </div>
            <button onClick={() => setViewTaskDocs(null)} className="text-slate-400 hover:text-slate-700">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 flex-1 min-h-0 overflow-hidden">
            <div className="space-y-2 overflow-y-auto pr-1 max-h-[68vh]">
              {(viewTaskDocs._viewerDocs || viewTaskDocs.attachments || []).map((att, i) => {
                const backendOrigin = (API.defaults.baseURL || '').replace(/\/api\/?$/, '');
                const fileUrl = att.url?.startsWith('http') ? att.url : `${backendOrigin}${att.url}`;
                const isImg = att.mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(att.originalName || '');
                const active = i === selectedDocIdx;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setSelectedDocIdx(i);
                      setDocRemark(att.remark || '');
                    }}
                    className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border transition ${
                      active ? 'bg-red-50 border-red-400' : att.remarked ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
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
                      <p className="text-[10px] text-slate-400">{att.size ? `${(att.size / 1024).toFixed(1)} KB` : 'Document'}</p>
                      {att.remarked && (
                        <p className="text-[10px] font-bold text-amber-700 truncate">⚠ {att.remark}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="md:col-span-3 bg-slate-100 rounded-xl border border-slate-200 flex flex-col p-3 min-h-[420px] max-h-[68vh]">
              {(() => {
                const att = (viewTaskDocs._viewerDocs || viewTaskDocs.attachments || [])[selectedDocIdx];
                if (!att) return <p className="text-xs text-slate-400 m-auto">Select a document to preview</p>;
                const backendOrigin = (API.defaults.baseURL || '').replace(/\/api\/?$/, '');
                const fileUrl = att.url?.startsWith('http') ? att.url : `${backendOrigin}${att.url}`;
                const isImg = att.mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(att.originalName || '');
                const isPdf = att.mimeType === 'application/pdf' || /\.pdf$/i.test(att.originalName || '');
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200 shrink-0">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 truncate block">{att.originalName}</span>
                        {isMainAdmin && (att.uploadedByName || att.uploadedAt) && (
                          <span className="text-[11px] font-semibold text-emerald-800 block mt-0.5">
                            Uploaded by: {att.uploadedByName || 'Unknown'}
                            {att.uploadedAt ? ` · ${formatAssignedDateTime(att.uploadedAt)}` : ''}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => downloadFile(fileUrl, att.originalName)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Download
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTaskDoc(viewTaskDocs._id, selectedDocIdx, viewTaskDocs._viewerMode)}
                          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto bg-white rounded-lg border border-slate-200 p-2">
                      {isImg ? (
                        <img src={fileUrl} alt={att.originalName} className="max-h-[48vh] max-w-full object-contain rounded" />
                      ) : isPdf ? (
                        <iframe src={`${fileUrl}#navpanes=0&view=FitH`} title={att.originalName} className="w-full h-[48vh] rounded bg-white" />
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
                    {viewTaskDocs._viewerMode !== 'reference' && (
                      <div className="pt-2.5 mt-2 border-t border-slate-200 flex items-center gap-2 shrink-0">
                        <input
                          type="text"
                          placeholder="Add remark for this document (sends back to team for re-upload)..."
                          value={docRemark}
                          onChange={(e) => setDocRemark(e.target.value)}
                          className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                        />
                        <button
                          type="button"
                          disabled={savingRemark || !docRemark.trim()}
                          onClick={() => handleSaveDocRemark(viewTaskDocs._id, selectedDocIdx)}
                          className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                        >
                          {savingRemark ? 'Saving...' : 'Remark & Request Re-upload'}
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      </div>,
      document.body
    )}

    {/* Clean Upload Proof Modal with Pre-upload Image Thumbnails */}
    {uploadModalTask && createPortal(
      <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={closeUploadModal}>
        <div className="bg-white rounded-2xl w-full max-w-2xl p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">Upload Proof Documents</h3>
              <p className="text-xs text-slate-500 truncate mt-0.5">{uploadModalTask.title}</p>
            </div>
            <button type="button" onClick={closeUploadModal} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setUploadDragActive(true);
            }}
            onDragLeave={() => setUploadDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setUploadDragActive(false);
              if (e.dataTransfer?.files?.length) addUploadFiles(e.dataTransfer.files);
            }}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition ${
              uploadDragActive ? 'border-[#DC2C2B] bg-red-50' : 'border-slate-300 bg-slate-50 hover:border-slate-400'
            }`}
          >
            <UploadCloud className="w-8 h-8 mx-auto text-[#DC2C2B] mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              Drag &amp; drop proof files here, or{' '}
              <label className="text-[#DC2C2B] hover:underline cursor-pointer">
                browse
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf,.xls,.xlsx,.csv,.doc,.docx,.txt"
                  onChange={(e) => {
                    addUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </p>
            <p className="text-xs text-slate-400 mt-1">Up to 10 files (Images, PDF, Excel, Word)</p>
          </div>

          {uploadPreviews.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto">
              {uploadPreviews.map(({ file, previewUrl }, idx) => {
                const isImage = file.type?.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name || '');
                return (
                  <div key={`${file.name}-${idx}`} className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    {isImage ? (
                      <img src={previewUrl} alt={file.name} className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 truncate" title={file.name}>{file.name}</p>
                      <p className="text-[10px] text-slate-400">{(file.size / 1024).toFixed(0)} KB</p>
                    </div>
                    <button type="button" onClick={() => removeUploadFile(idx)} className="p-1 text-slate-400 hover:text-rose-600 rounded-lg shrink-0">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {cardUploadProgress[uploadModalTask._id] > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-2.5">
              <div className="flex justify-between text-xs font-bold text-blue-800 mb-1">
                <span>{cardUploadProgress[uploadModalTask._id] < 100 ? 'Uploading...' : 'Uploaded!'}</span>
                <span>{cardUploadProgress[uploadModalTask._id]}%</span>
              </div>
              <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${cardUploadProgress[uploadModalTask._id]}%` }} />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={closeUploadModal} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">
              Cancel
            </button>
            <button
              type="button"
              disabled={uploadPreviews.length === 0 || cardUploadProgress[uploadModalTask._id] > 0}
              onClick={() => handleUploadCardProof(uploadModalTask, uploadPreviews)}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold disabled:opacity-50"
            >
              Upload Proof ({uploadPreviews.length})
            </button>
          </div>
        </div>
      </div>,
      document.body
    )}

    {/* Confirmation Modal for Status / Approve / Revise Actions */}
    {confirmStatusAction && createPortal(
      <div
        className="fixed inset-0 z-[80] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={() => setConfirmStatusAction(null)}
      >
        <div
          className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {confirmStatusAction.mode === 'approve'
                  ? 'Confirm Task Approval'
                  : confirmStatusAction.mode === 'revise'
                  ? 'Send Task for Revision?'
                  : 'Confirm Status Change'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                {confirmStatusAction.task.title}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmStatusAction(null)}
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
            <div>
              <strong>Status Change:</strong>{' '}
              <span className="font-semibold text-slate-900">
                {confirmStatusAction.task.status === 'Pending Review' ? 'Needs Review' : confirmStatusAction.task.status}
              </span>
              {' → '}
              <span className="font-bold text-slate-900">
                {confirmStatusAction.newStatus === 'Pending Review' ? 'Needs Review' : confirmStatusAction.newStatus}
              </span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              {confirmStatusAction.mode === 'approve'
                ? `This marks the task Completed and awards +${confirmStatusAction.task.points || 0} performance points.`
                : confirmStatusAction.mode === 'revise'
                ? 'This sends the task back to In Progress so the team can make corrections and re-upload proof.'
                : 'Are you sure you want to update this task status?'}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setConfirmStatusAction(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                const { task, newStatus } = confirmStatusAction;
                setConfirmStatusAction(null);
                await handleStatusChange(task._id, newStatus);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold text-white transition ${
                confirmStatusAction.mode === 'approve'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : confirmStatusAction.mode === 'revise'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-slate-900 hover:bg-black'
              }`}
            >
              {confirmStatusAction.mode === 'approve'
                ? 'Yes, Approve'
                : confirmStatusAction.mode === 'revise'
                ? 'Yes, Send for Revision'
                : 'Yes, Update Status'}
            </button>
          </div>
        </div>
      </div>,
      document.body
    )}
    </div>
  );
};

export default TaskManagement;
