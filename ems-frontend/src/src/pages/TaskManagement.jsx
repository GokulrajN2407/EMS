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
  FileText,
  Tag
} from 'lucide-react';

const TaskManagement = () => {
  const { user } = useAuth();
  const isMainAdmin = user?.role === 'admin';
  const isDeepakUser =
    !isMainAdmin &&
    (String(user?.employeeId || user?.staffId || '').trim().toUpperCase() === 'TSMG018' ||
      String(user?.name || '').toLowerCase().includes('deepak'));

  const COI_SUB_BRANCHES = [
    'COI - Training & Implementation',
    'COI - Placement, Internship & Hackathon'
  ];

  const actorEmpId = String(user?.employeeId || user?.staffId || '').trim().toUpperCase();
  const actorNameLower = String(user?.name || '').trim().toLowerCase();
  const coiBranchLeader = !isMainAdmin
    ? actorEmpId === 'TSMG016' || actorNameLower.includes('srimathi')
      ? {
          branchName: 'COI - Training & Implementation',
          shortName: 'Training & Implementation',
          memberEmpIds: ['TSMG032'],
          memberNameKeywords: ['chandru']
        }
      : actorEmpId === 'TSMG031' || actorNameLower.includes('gayathri')
      ? {
          branchName: 'COI - Placement, Internship & Hackathon',
          shortName: 'Placement, Internship & Hackathon',
          memberEmpIds: ['TSMG033'],
          memberNameKeywords: ['baalasuriya', 'baalasuriyaa', 'baalsuriya', 'baalsuriyaa', 'balasuriya']
        }
      : null
    : null;

  const isAllowedCoiMember = (emp) => {
    if (!coiBranchLeader || !emp) return false;
    const eid = String(emp.employeeId || '').trim().toUpperCase();
    const nm = String(emp.name || '').trim().toLowerCase();
    return (
      coiBranchLeader.memberEmpIds.includes(eid) ||
      coiBranchLeader.memberNameKeywords.some((kw) => nm.includes(kw))
    );
  };
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [labelFilter, setLabelFilter] = useState('All');
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  const [showLabelModal, setShowLabelModal] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('#2563eb');
  const [savingLabel, setSavingLabel] = useState(false);

  const LABEL_COLORS = [
    { name: 'Blue', hex: '#2563eb' },
    { name: 'Red', hex: '#dc2626' },
    { name: 'Green', hex: '#16a34a' },
    { name: 'Amber', hex: '#d97706' },
    { name: 'Purple', hex: '#7c3aed' },
    { name: 'Slate', hex: '#475569' }
  ];
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'
  const [uploadModalTask, setUploadModalTask] = useState(null);
  const [uploadPreviews, setUploadPreviews] = useState([]); // [{ file, previewUrl }]
  const [uploadDragActive, setUploadDragActive] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState({});
  const [confirmStatusAction, setConfirmStatusAction] = useState(null); // { task, newStatus, mode }
  const { departmentNames: dynamicDeptNames } = useDepartments();
  const departments = dynamicDeptNames.length > 0 ? dynamicDeptNames : ['COI (Center Of Information)', 'Sales And Marketing', 'Software Development'];

  const filterDepartments = React.useMemo(() => {
    const result = [];
    let insertedCoi = false;
    for (const d of departments) {
      result.push(d);
      if (!insertedCoi && String(d).toLowerCase().includes('coi')) {
        COI_SUB_BRANCHES.forEach((b) => {
          if (!result.includes(b) && !departments.includes(b)) result.push(b);
        });
        insertedCoi = true;
      }
    }
    if (!insertedCoi) {
      COI_SUB_BRANCHES.forEach((b) => {
        if (!result.includes(b)) result.push(b);
      });
    }
    return result;
  }, [departments]);

  const assignableDepartments = React.useMemo(() => {
    const base = Array.from(new Set(employees.map((e) => e.department).filter(Boolean)));
    const result = [];
    let insertedCoi = false;
    for (const deptName of base) {
      result.push(deptName);
      if (!insertedCoi && String(deptName).toLowerCase().includes('coi')) {
        COI_SUB_BRANCHES.forEach((b) => {
          if (!result.includes(b) && !base.includes(b)) result.push(b);
        });
        insertedCoi = true;
      }
    }
    if (!insertedCoi) {
      COI_SUB_BRANCHES.forEach((b) => {
        if (!result.includes(b)) result.push(b);
      });
    }
    return result.filter((deptName) => {
      if (!isDeepakUser) return true;
      const d = deptName.toLowerCase();
      return d.includes('marketing') || d.includes('inventory');
    });
  }, [employees, isDeepakUser]);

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
        API.get(isMainAdmin ? '/employees' : '/employees/all')
      ]);
      setTasks(tasksRes.data);
      const activeEmps = empRes.data.filter(e => e.status === 'Active');
      setEmployees(activeEmps);
      if (coiBranchLeader) {
        const myMember = activeEmps.find((e) => {
          const eid = String(e.employeeId || '').trim().toUpperCase();
          const nm = String(e.name || '').trim().toLowerCase();
          return (
            coiBranchLeader.memberEmpIds.includes(eid) ||
            coiBranchLeader.memberNameKeywords.some((kw) => nm.includes(kw))
          );
        });
        setFormData((prev) => ({
          ...prev,
          department: coiBranchLeader.branchName,
          assignedTo: myMember?._id || prev.assignedTo || ''
        }));
      } else if (activeEmps.length > 0 && !formData.assignedTo) {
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
    const defaultMember = coiBranchLeader ? employees.find(isAllowedCoiMember) : employees[0];
    setFormData({
      title: '',
      description: '',
      department: coiBranchLeader ? coiBranchLeader.branchName : '',
      assignedTo: defaultMember?._id || '',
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
      department: task.department || task.assignedTo?.department || '',
      assignedTo: task.assignedTo?._id || task.assignedTo || '',
      points: task.points,
      priority: task.priority,
      dueDate: task.dueDate ? task.dueDate.split('T')[0] : '',
    });
  };

  // Collect all unique labels with task counts
  const availableLabels = React.useMemo(() => {
    const map = new Map();
    tasks.forEach((t) => {
      (Array.isArray(t.labels) ? t.labels : []).forEach((lbl) => {
        const name = String(lbl?.name || '').trim();
        if (!name) return;
        const key = name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name, color: lbl.color || '#2563eb', count: 0 });
        }
        map.get(key).count += 1;
      });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [tasks]);

  const toggleSelectTask = (taskId) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const applyLabelToTasks = async (taskIds, action, labelObj) => {
    const ids = (Array.isArray(taskIds) ? taskIds : [taskIds]).filter(Boolean);
    const name = String(labelObj?.name || '').trim();
    if (!ids.length || !name) return;
    try {
      setSavingLabel(true);
      const res = await API.patch('/tasks/bulk-labels', {
        taskIds: ids,
        action,
        label: { name, color: labelObj?.color || '#2563eb' }
      });
      clearApiCache();
      if (Array.isArray(res.data?.tasks)) {
        const updatedMap = new Map(res.data.tasks.map((t) => [t._id, t]));
        setTasks((prev) => prev.map((t) => updatedMap.get(t._id) || t));
      }
      if (action === 'add') {
        setSuccessBanner(`Label "${name}" added to ${ids.length} task${ids.length > 1 ? 's' : ''}.`);
        setShowLabelModal(false);
        setNewLabelName('');
        setSelectedTaskIds([]);
      } else {
        setSuccessBanner(`Removed label "${name}".`);
        if (labelFilter !== 'All' && labelFilter.toLowerCase() === name.toLowerCase()) {
          const stillHas = tasks.some(
            (t) => !ids.includes(t._id) && (t.labels || []).some((l) => String(l.name || '').toLowerCase() === name.toLowerCase())
          );
          if (!stillHas) setLabelFilter('All');
        }
      }
    } catch (err) {
      console.error('Failed to update labels', err);
    } finally {
      setSavingLabel(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      (t.title || '').toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      (t.department || '').toLowerCase().includes(q) ||
      (t.assignedTo?.name && t.assignedTo.name.toLowerCase().includes(q)) ||
      (Array.isArray(t.labels) && t.labels.some((l) => String(l?.name || '').toLowerCase().includes(q)));

    const matchesStatus = statusFilter === 'All' || t.status === statusFilter;
    const matchesPriority = priorityFilter === 'All' || t.priority === priorityFilter;
    const taskDept = t.assignedTo?.department || t.department || '';
    const matchesDept =
      deptFilter === 'All' ||
      taskDept === deptFilter ||
      (t.department || '') === deptFilter;
    const matchesLabel =
      labelFilter === 'All' ||
      (Array.isArray(t.labels) && t.labels.some((l) => String(l?.name || '').toLowerCase() === labelFilter.toLowerCase()));

    return matchesSearch && matchesStatus && matchesPriority && matchesDept && matchesLabel;
  });

  const totalTasks = tasks.length;
  const reviewTasks = tasks.filter(t => t.status === 'Pending Review').length;
  const pendingTasks = tasks.filter(t => t.status === 'Pending').length;
  const inProgressTasks = tasks.filter(t => t.status === 'In Progress').length;
  const completedTasks = tasks.filter(t => t.status === 'Completed').length;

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
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FEF2F2] text-[#DC2C2B] border border-[#FECACA] uppercase tracking-wider inline-flex items-center gap-1.5 shadow-2xs">
              <CheckSquare className="w-3 h-3 text-[#DC2C2B]" /> Deliverables & Tasks
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Task Management</h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium">Assign objectives, set performance points, and track delivery progress.</p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="btn-primary text-xs bg-slate-900 hover:bg-black text-white font-extrabold py-2.5 px-4 rounded-xl shadow-sm hover:shadow-md transition-all flex items-center gap-2"
        >
          <Plus className="w-4 h-4 text-[#DC2C2B]" />
          <span>Create Task</span>
        </button>
      </div>

      {successBanner && (
        <div className="badge-success p-4 rounded-2xl text-xs flex items-center justify-between shadow-2xs font-semibold animate-fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="text-emerald-950 font-bold">{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="text-emerald-500 hover:text-emerald-800 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stats Summary Bar — Clickable Filter Cards (Clean Subtle Color Hierarchy) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('All')}
          className={`text-left bg-white rounded-2xl p-3.5 sm:p-4 border transition-all shadow-xs hover:shadow-sm flex flex-col justify-between min-w-0 cursor-pointer ${
            statusFilter === 'All'
              ? 'border-slate-400 ring-2 ring-slate-200 shadow-sm'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide truncate">Total Tasks</span>
            <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
          </div>
          <div className="mt-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">{totalTasks}</span>
            <p className="text-[11px] font-medium text-slate-500 mt-1 truncate">Show all tasks</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('Pending Review')}
          className={`text-left bg-purple-50/40 rounded-2xl p-3.5 sm:p-4 border transition-all shadow-xs hover:shadow-sm flex flex-col justify-between min-w-0 cursor-pointer ${
            statusFilter === 'Pending Review'
              ? 'border-purple-400 ring-2 ring-purple-100 shadow-sm'
              : 'border-purple-200 hover:border-purple-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-purple-800 uppercase tracking-wide truncate">Needs Review</span>
            <span className={`w-2 h-2 rounded-full bg-purple-500 shrink-0 ${reviewTasks > 0 ? 'animate-pulse' : ''}`} />
          </div>
          <div className="mt-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-purple-700 tabular-nums leading-none">{reviewTasks}</span>
            <p className="text-[11px] font-medium text-purple-700/80 mt-1 truncate">Waiting for approval</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('In Progress')}
          className={`text-left bg-sky-50/40 rounded-2xl p-3.5 sm:p-4 border transition-all shadow-xs hover:shadow-sm flex flex-col justify-between min-w-0 cursor-pointer ${
            statusFilter === 'In Progress'
              ? 'border-sky-400 ring-2 ring-sky-100 shadow-sm'
              : 'border-sky-200 hover:border-sky-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-sky-800 uppercase tracking-wide truncate">In Progress</span>
            <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
          </div>
          <div className="mt-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-sky-700 tabular-nums leading-none">{inProgressTasks}</span>
            <p className="text-[11px] font-medium text-sky-700/80 mt-1 truncate">Team working on it</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('Completed')}
          className={`text-left bg-emerald-50/40 rounded-2xl p-3.5 sm:p-4 border transition-all shadow-xs hover:shadow-sm flex flex-col justify-between min-w-0 cursor-pointer ${
            statusFilter === 'Completed'
              ? 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm'
              : 'border-emerald-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide truncate">Completed</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          </div>
          <div className="mt-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums leading-none">{completedTasks}</span>
            <p className="text-[11px] font-medium text-emerald-700/80 mt-1 truncate">Approved &amp; delivered</p>
          </div>
        </button>
      </div>

      {/* Status Tabs + Filter Bar + Table/Cards Toggle */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'All', label: 'All', count: totalTasks },
              { id: 'Pending Review', label: 'Needs Review', count: reviewTasks, highlight: true },
              { id: 'In Progress', label: 'In Progress', count: inProgressTasks },
              ...(pendingTasks > 0 ? [{ id: 'Pending', label: 'Pending', count: pendingTasks }] : []),
              { id: 'Completed', label: 'Completed', count: completedTasks }
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : tab.highlight && tab.count > 0
                      ? 'bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search task title, department, or employee..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-saas w-full pl-9 text-sm py-2"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="input-saas w-full text-sm py-2 font-medium"
          >
            <option value="All">All Departments</option>
            {filterDepartments.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="input-saas w-full text-sm py-2 font-medium"
          >
            <option value="All">All Priorities</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Urgent">Urgent</option>
          </select>
        </div>

        {/* Custom Labels Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 uppercase tracking-wide mr-1">
            <Tag className="w-3.5 h-3.5" /> Labels:
          </span>
          <button
            type="button"
            onClick={() => setLabelFilter('All')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
              labelFilter === 'All'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Labels
          </button>
          {availableLabels.map((lbl) => {
            const active = labelFilter.toLowerCase() === lbl.name.toLowerCase();
            return (
              <button
                key={lbl.name}
                type="button"
                onClick={() => setLabelFilter(active ? 'All' : lbl.name)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                  active ? 'ring-2 ring-slate-300 shadow-xs' : 'hover:opacity-90'
                }`}
                style={{
                  backgroundColor: active ? lbl.color : `${lbl.color}15`,
                  borderColor: `${lbl.color}55`,
                  color: active ? '#ffffff' : lbl.color
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: active ? '#ffffff' : lbl.color }}
                />
                <span>{lbl.name}</span>
                <span className="text-[10px] opacity-80 tabular-nums">{lbl.count}</span>
              </button>
            );
          })}
          {availableLabels.length === 0 && (
            <span className="text-[11px] text-slate-400">
              Select tasks below to create &amp; group with a custom label.
            </span>
          )}
        </div>
      </div>

      {/* Bulk Label Action Bar (appears when 1+ tasks are selected) */}
      {selectedTaskIds.length > 0 && (
        <div className="sticky top-2 z-20 bg-slate-900 text-white rounded-2xl px-4 py-3 shadow-lg flex flex-wrap items-center justify-between gap-2.5 animate-fade-in">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-extrabold tabular-nums">
              {selectedTaskIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedTaskIds([])}
              className="text-xs text-slate-300 hover:text-white underline cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {availableLabels.map((lbl) => (
              <button
                key={lbl.name}
                type="button"
                disabled={savingLabel}
                onClick={() => applyLabelToTasks(selectedTaskIds, 'add', lbl)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/10 hover:bg-white/20 border border-white/20 cursor-pointer disabled:opacity-50"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: lbl.color }} />
                + {lbl.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setNewLabelName('');
                setNewLabelColor('#2563eb');
                setShowLabelModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5" /> New Label
            </button>
          </div>
        </div>
      )}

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
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[920px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={filteredTasks.length > 0 && filteredTasks.every((t) => selectedTaskIds.includes(t._id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedTaskIds(filteredTasks.map((t) => t._id));
                      } else {
                        setSelectedTaskIds([]);
                      }
                    }}
                    className="w-4 h-4 rounded accent-slate-900 cursor-pointer"
                    title="Select all visible tasks"
                  />
                </th>
                <th className="px-4 py-3 font-bold">Task</th>
                <th className="px-3 py-3 font-bold">Team / Assignee</th>
                <th className="px-3 py-3 font-bold">Due Date</th>
                <th className="px-3 py-3 font-bold">Priority &amp; Pts</th>
                <th className="px-3 py-3 font-bold">Documents</th>
                <th className="px-3 py-3 font-bold">Status</th>
                <th className="px-4 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTasks.map((task) => {
                const overdue = isOverdue(task);
                return (
                  <tr key={task._id} className={`hover:bg-slate-50/80 transition align-middle ${selectedTaskIds.includes(task._id) ? 'bg-blue-50/40' : ''}`}>
                    <td className="px-3 py-3.5">
                      <input
                        type="checkbox"
                        checked={selectedTaskIds.includes(task._id)}
                        onChange={() => toggleSelectTask(task._id)}
                        className="w-4 h-4 rounded accent-slate-900 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3.5 max-w-[270px]">
                      <div className="font-bold text-slate-900 leading-snug line-clamp-1" title={task.title}>
                        {task.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 line-clamp-1" title={task.description}>
                        {task.description}
                      </div>
                      {Array.isArray(task.labels) && task.labels.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          {task.labels.map((lbl) => (
                            <span
                              key={lbl.name}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border"
                              style={{
                                backgroundColor: `${lbl.color || '#2563eb'}14`,
                                borderColor: `${lbl.color || '#2563eb'}55`,
                                color: lbl.color || '#2563eb'
                              }}
                            >
                              {lbl.name}
                              <button
                                type="button"
                                onClick={() => applyLabelToTasks(task._id, 'remove', lbl)}
                                className="hover:opacity-70 cursor-pointer"
                                title="Remove label"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-extrabold text-slate-700 shrink-0">
                          {(task.assignedTo?.name || task.department || 'U').charAt(0).toUpperCase()}
                        </div>
                        <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                          {task.assignedTo?.name || task.department || 'Unassigned'}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <div className={`text-xs font-semibold ${overdue ? 'text-rose-600' : 'text-slate-700'}`}>
                        {new Date(task.dueDate).toLocaleDateString('en-GB')}
                      </div>
                      {task.createdAt && (
                        <div className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                          Assigned: {formatAssignedDateTime(task.createdAt)}
                        </div>
                      )}
                      {isMainAdmin && (
                        <div className="text-[10px] text-slate-700 mt-0.5 space-y-0.5">
                          <div>
                            <span className="font-bold">By:</span> {task.assignedByName || 'Admin'}
                          </div>
                          {(() => {
                            const pm = getLatestProofMeta(task);
                            return pm ? (
                              <div className="text-emerald-700 font-semibold">
                                Proof: {pm.uploadedByName || 'Uploaded'} ({pm.count})
                              </div>
                            ) : (
                              <div className="text-rose-600 font-semibold">No proof</div>
                            );
                          })()}
                          {task.status === 'Completed' && (
                            <div className="text-emerald-700 font-bold">
                              Done{task.approvedByName ? ` · ${task.approvedByName}` : ''}
                            </div>
                          )}
                        </div>
                      )}
                      {overdue && (
                        <span className="text-[10px] font-bold text-rose-600 uppercase">Overdue</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] border ${getPriorityBadgeStyle(task.priority)}`}>
                          {task.priority}
                        </span>
                        <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                          +{task.points}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {task.referenceDocs?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDocIdx(0);
                              setDocRemark('');
                              setViewTaskDocs({ ...task, _viewerMode: 'reference', _viewerDocs: task.referenceDocs });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold"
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
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Proof ({task.attachments.length})
                          </button>
                        )}
                        {task.status !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setUploadPreviews([]);
                              setUploadModalTask(task);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] font-semibold"
                            title="Upload proof files"
                          >
                            <UploadCloud className="w-3 h-3" /> Add
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <select
                        value={task.status}
                        onChange={(e) => requestStatusChange(task, e.target.value, 'status')}
                        className={`text-xs font-bold py-1 px-2.5 rounded-full border cursor-pointer focus:outline-none ${getStatusBadgeStyle(task.status)}`}
                      >
                        <option value="In Progress">In Progress</option>
                        <option value="Pending Review">Pending Review</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {task.status === 'Pending Review' && (
                          <>
                            <button
                              type="button"
                              onClick={() => requestStatusChange(task, 'Completed', 'approve')}
                              disabled={updatingTaskId === task._id}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => requestStatusChange(task, 'In Progress', 'revise')}
                              disabled={updatingTaskId === task._id}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold"
                            >
                              Revise
                            </button>
                          </>
                        )}
                        {isMainAdmin && (
                          <>
                            <button
                              onClick={() => openEditModal(task)}
                              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                              title="Edit Task"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDeleteTaskObj(task)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                              title="Delete Task"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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

          const headerTintClass =
            task.status === 'Pending Review'
              ? 'bg-purple-50/45 border-purple-200/80'
              : task.status === 'In Progress'
              ? 'bg-sky-50/40 border-sky-200/80'
              : task.status === 'Completed'
              ? 'bg-emerald-50/45 border-emerald-200/80'
              : task.status === 'Pending'
              ? 'bg-amber-50/45 border-amber-200/80'
              : 'bg-slate-50 border-slate-200';

          const priorityPillClass =
            task.priority === 'Urgent'
              ? 'bg-rose-50 text-rose-700 border-rose-200 font-bold'
              : task.priority === 'High'
              ? 'bg-amber-50 text-amber-800 border-amber-200 font-bold'
              : task.priority === 'Medium'
              ? 'bg-white text-slate-700 border-slate-200 font-semibold'
              : 'bg-slate-100 text-slate-600 border-slate-200 font-medium';

          const statusText =
            task.status === 'Pending Review' ? 'Needs Review' : task.status;

          return (
            <div
              key={task._id}
              className={`group bg-white rounded-2xl border shadow-xs hover:shadow-md transition-all flex flex-col h-full relative overflow-hidden ${
                selectedTaskIds.includes(task._id)
                  ? 'border-blue-500 ring-2 ring-blue-100'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              {/* Top Meta Strip & Actions */}
              <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${headerTintClass}`}>
                <div className="flex items-center gap-1.5 text-[11px] min-w-0">
                  <input
                    type="checkbox"
                    checked={selectedTaskIds.includes(task._id)}
                    onChange={() => toggleSelectTask(task._id)}
                    className="w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0 mr-0.5"
                    title="Select task to add label"
                  />
                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border ${priorityPillClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${priorityDotClass}`} />
                    <span>{task.priority}</span>
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50/80 text-amber-800 border border-amber-200 font-bold tabular-nums">
                    +{task.points} pts
                  </span>
                </div>

                {isMainAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEditModal(task)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 bg-white/90 hover:bg-white border border-slate-200 rounded-lg transition cursor-pointer"
                      title="Edit Task"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTaskObj(task)}
                      className="p-1.5 text-slate-500 hover:text-rose-700 bg-white/90 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg transition cursor-pointer"
                      title="Delete Task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Card Body */}
              <div className="p-4 flex flex-col flex-1">
                {/* Title & Description */}
                <div className="flex-1">
                  <h3
                    className="font-bold text-[15px] text-slate-900 leading-snug line-clamp-2"
                    title={task.title}
                  >
                    {task.title}
                  </h3>
                  {task.description && (
                    <p className="text-[13px] text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                      {task.description}
                    </p>
                  )}
                  {Array.isArray(task.labels) && task.labels.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 mt-2">
                      {task.labels.map((lbl) => (
                        <span
                          key={lbl.name}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border"
                          style={{
                            backgroundColor: `${lbl.color || '#2563eb'}14`,
                            borderColor: `${lbl.color || '#2563eb'}55`,
                            color: lbl.color || '#2563eb'
                          }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: lbl.color || '#2563eb' }} />
                          <span>{lbl.name}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              applyLabelToTasks(task._id, 'remove', lbl);
                            }}
                            className="hover:opacity-70 cursor-pointer"
                            title="Remove label"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Assignee & Due Date Row */}
                <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                      {(task.assignedTo?.name || task.department || 'U').charAt(0).toUpperCase()}
                    </div>
                    <span className="font-semibold text-slate-800 truncate" title={task.assignedTo?.name || task.department || 'Unassigned'}>
                      {task.assignedTo?.name || task.department || 'Unassigned'}
                    </span>
                  </div>

                  <div className={`inline-flex items-center gap-1 shrink-0 text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full border ${
                    overdue
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}>
                    <Calendar className={`w-3 h-3 ${overdue ? 'text-rose-600' : 'text-slate-400'}`} />
                    <span>{overdue ? `Overdue · ${dueLabel}` : `Due ${dueLabel}`}</span>
                  </div>
                </div>

                {task.createdAt && (
                  <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>Assigned: {formatAssignedDateTime(task.createdAt)}</span>
                  </div>
                )}

                {isMainAdmin && (() => {
                  const pm = getLatestProofMeta(task);
                  return (
                    <div className="mt-3 px-3 py-2 rounded-xl bg-slate-50/90 border border-slate-200/80 text-[11px] space-y-1 text-slate-700">
                      <div className="truncate" title={task.assignedByName || 'Admin'}>
                        <span className="font-semibold text-slate-900">Assigned by:</span>{' '}
                        {task.assignedByName || 'Admin'}
                      </div>
                      <div className="truncate">
                        <span className="font-semibold text-slate-900">Proof by:</span>{' '}
                        {pm ? (
                          <span className="font-semibold text-emerald-700">
                            {pm.uploadedByName || 'Uploaded'} ({pm.count})
                            {pm.uploadedAt ? ` · ${formatAssignedDateTime(pm.uploadedAt)}` : ''}
                          </span>
                        ) : (
                          <span className="font-semibold text-rose-600">Not uploaded yet</span>
                        )}
                      </div>
                      {task.status === 'Completed' && (
                        <div className="font-semibold text-emerald-700 truncate">
                          Completed{task.approvedByName ? ` · Approved by ${task.approvedByName}` : ''}
                          {task.completedAt ? ` (${formatAssignedDateTime(task.completedAt)})` : ''}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Single-Row Compact File Buttons */}
                {(task.referenceDocs?.length > 0 || task.attachments?.length > 0 || task.status !== 'Completed') && (
                  <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                    {task.referenceDocs?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocIdx(0);
                          setDocRemark('');
                          setViewTaskDocs({ ...task, _viewerMode: 'reference', _viewerDocs: task.referenceDocs });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 text-slate-800 text-[11px] font-semibold whitespace-nowrap transition cursor-pointer"
                        title="View reference documents"
                      >
                        <Paperclip className="w-3 h-3 text-slate-500 shrink-0" />
                        <span>Ref</span>
                        <span className="px-1.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50/70 hover:bg-emerald-50 active:scale-[0.98] border border-emerald-200 text-emerald-900 text-[11px] font-semibold whitespace-nowrap transition cursor-pointer"
                        title="View uploaded proof documents"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>Proof</span>
                        <span className="px-1.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-[0.98] border border-slate-200 text-slate-800 text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ml-auto"
                        title="Upload proof files"
                      >
                        <UploadCloud className="w-3 h-3 text-slate-600 shrink-0" />
                        <span>Add Proof</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Balanced Tactile Action Footer */}
              <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-200/80">
                {task.status === 'Pending Review' ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => requestStatusChange(task, 'In Progress', 'revise')}
                      disabled={updatingTaskId === task._id}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-amber-900 bg-amber-50/80 border border-amber-200 hover:bg-amber-100 hover:border-amber-300 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
                    >
                      <Ban className="w-3.5 h-3.5 text-amber-600" />
                      <span>Revise</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => requestStatusChange(task, 'Completed', 'approve')}
                      disabled={updatingTaskId === task._id}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 border border-emerald-600 hover:bg-emerald-700 hover:border-emerald-700 shadow-xs active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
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
            { key: 'Pending Review', label: 'Needs Review', dot: 'bg-purple-500', barCls: 'bg-purple-50/45 border-purple-200 hover:border-purple-300', badgeCls: 'bg-purple-100 text-purple-800', desc: 'Waiting for your approval' },
            { key: 'In Progress', label: 'In Progress', dot: 'bg-sky-500', barCls: 'bg-sky-50/40 border-sky-200 hover:border-sky-300', badgeCls: 'bg-sky-100 text-sky-800', desc: 'Currently active' },
            { key: 'Pending', label: 'Pending', dot: 'bg-amber-500', barCls: 'bg-amber-50/45 border-amber-200 hover:border-amber-300', badgeCls: 'bg-amber-100 text-amber-800', desc: 'Not started yet' },
            { key: 'Completed', label: 'Completed', dot: 'bg-emerald-500', barCls: 'bg-emerald-50/45 border-emerald-200 hover:border-emerald-300', badgeCls: 'bg-emerald-100 text-emerald-800', desc: 'Approved & delivered' },
            { key: 'Cancelled', label: 'Cancelled', dot: 'bg-slate-400', barCls: 'bg-slate-50 border-slate-200 hover:border-slate-300', badgeCls: 'bg-slate-200 text-slate-700', desc: 'Stopped / archived' }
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
                      className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 border rounded-2xl shadow-xs transition text-left cursor-pointer ${g.barCls}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${g.dot}`} />
                        <h2 className="text-sm font-bold text-slate-900">{g.label}</h2>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${g.badgeCls}`}>
                          {g.items.length}
                        </span>
                        <span className="text-xs text-slate-600 hidden sm:inline">— {g.desc}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 border border-slate-200 text-[11px] font-semibold text-slate-700 shrink-0">
                        {isCollapsed ? 'Show' : 'Hide'}
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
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
                {coiBranchLeader ? (
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assign To Team Member ({coiBranchLeader.shortName})
                    </label>
                    <select
                      value={formData.assignedTo || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          department: coiBranchLeader.branchName,
                          assignedTo: e.target.value
                        })
                      }
                      className="input-saas text-sm w-full truncate font-medium"
                      required
                    >
                      <option value="">Select Team Member</option>
                      {employees.filter(isAllowedCoiMember).map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.name} {emp.employeeId ? `(${emp.employeeId})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Team / Department</label>
                    <select
                      value={formData.department || ''}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value, assignedTo: '' })}
                      className="input-saas text-sm w-full truncate font-medium"
                      required
                    >
                      <option value="">Select Team / Department</option>
                      {assignableDepartments.map((deptName) => (
                        <option key={deptName} value={deptName}>
                          {deptName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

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
                          <span className="text-[11px] font-semibold text-emerald-700 block mt-0.5">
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

    {/* Create & Apply Custom Label Modal */}
    {showLabelModal && createPortal(
      <div
        className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
        onClick={() => setShowLabelModal(false)}
      >
        <div
          className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Tag className="w-4 h-4 text-blue-600" /> Create &amp; Apply Label
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Group <strong>{selectedTaskIds.length}</strong> selected task{selectedTaskIds.length > 1 ? 's' : ''} under one label.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLabelModal(false)}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Label Name</label>
            <input
              type="text"
              autoFocus
              value={newLabelName}
              onChange={(e) => setNewLabelName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newLabelName.trim()) {
                  e.preventDefault();
                  applyLabelToTasks(selectedTaskIds, 'add', { name: newLabelName, color: newLabelColor });
                }
              }}
              placeholder="e.g. Stove Orders, Urgent Client, This Week"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">Label Color</label>
            <div className="flex flex-wrap items-center gap-2">
              {LABEL_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setNewLabelColor(c.hex)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                    newLabelColor === c.hex ? 'ring-2 ring-slate-300 shadow-xs' : ''
                  }`}
                  style={{
                    backgroundColor: newLabelColor === c.hex ? c.hex : `${c.hex}14`,
                    borderColor: `${c.hex}66`,
                    color: newLabelColor === c.hex ? '#ffffff' : c.hex
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: newLabelColor === c.hex ? '#ffffff' : c.hex }}
                  />
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {newLabelName.trim() && (
            <div className="pt-1 flex items-center gap-2 text-xs text-slate-500">
              <span>Preview:</span>
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border"
                style={{
                  backgroundColor: `${newLabelColor}15`,
                  borderColor: `${newLabelColor}55`,
                  color: newLabelColor
                }}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: newLabelColor }} />
                {newLabelName.trim()}
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowLabelModal(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingLabel || !newLabelName.trim()}
              onClick={() => applyLabelToTasks(selectedTaskIds, 'add', { name: newLabelName, color: newLabelColor })}
              className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {savingLabel ? 'Applying...' : 'Apply Label'}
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
