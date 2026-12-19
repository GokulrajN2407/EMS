import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import API, { clearApiCache } from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import useDepartments from '../hooks/useDepartments';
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
  Layers
} from 'lucide-react';

const TaskManagement = () => {
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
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

  const handleUploadCardProof = async (task) => {
    const files = cardProofFiles[task._id] || [];
    if (files.length === 0) return;
    try {
      const fd = new FormData();
      fd.append('status', task.status);
      files.forEach((f) => fd.append('attachments', f));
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
      setCardUploadProgress((prev) => ({ ...prev, [task._id]: 100 }));
      setTimeout(() => setCardUploadProgress((prev) => ({ ...prev, [task._id]: 0 })), 1200);
      setCardProofFiles((prev) => ({ ...prev, [task._id]: [] }));
      if (res?.data?._id) {
        setTasks((prev) => prev.map((t) => (t._id === task._id ? res.data : t)));
      }
      setSuccessBanner(`Uploaded ${files.length} proof document(s) for "${task.title}"`);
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

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      assignedTo: employees[0]?._id || '',
      points: 20,
      priority: 'Medium',
      dueDate: '',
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

  const filteredTasks = tasks.filter((t) => {
    const matchesSearch =
      t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.assignedTo?.name && t.assignedTo.name.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'All' || t.status === statusFilter;
    const matchesPriority = priorityFilter === 'All' || t.priority === priorityFilter;
    const matchesDept = deptFilter === 'All' || (t.assignedTo?.department ? t.assignedTo.department === deptFilter : false);

    return matchesSearch && matchesStatus && matchesPriority && matchesDept;
  });

  const totalTasks = tasks.length;
  const pendingTasks = tasks.filter(t => t.status === 'Pending Review' || t.status === 'Pending').length;
  const inProgressTasks = tasks.filter(t => t.status === 'In Progress').length;
  const completedTasks = tasks.filter(t => t.status === 'Completed').length;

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

      {/* Stats Summary Bar — Run Beyond Style with Hover Highlight */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Tasks */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 hover:border-indigo-500 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-between cursor-pointer min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider truncate group-hover:text-indigo-600 transition-colors">Total Tasks</span>
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-2xs shrink-0 group-hover:scale-110 transition-transform">
              <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-2.5">
            <span className="text-xl sm:text-3xl font-black text-slate-900 tabular-nums tracking-tight">{totalTasks}</span>
            <p className="text-[10px] sm:text-[11px] font-semibold text-slate-600 mt-0.5 truncate">Total assigned tasks</p>
          </div>
        </div>

        {/* Pending */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 hover:border-amber-500 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-between cursor-pointer min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider truncate group-hover:text-amber-600 transition-colors">Pending</span>
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-2xs shrink-0 group-hover:scale-110 transition-transform">
              <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-2.5">
            <span className="text-xl sm:text-3xl font-black text-slate-900 tabular-nums tracking-tight">{pendingTasks}</span>
            <p className="text-[10px] sm:text-[11px] font-semibold text-slate-600 mt-0.5 truncate">Awaiting action</p>
          </div>
        </div>

        {/* In Progress */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 hover:border-sky-500 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-between cursor-pointer min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider truncate group-hover:text-sky-600 transition-colors">In Progress</span>
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-sky-500 text-white flex items-center justify-center shadow-2xs shrink-0 group-hover:scale-110 transition-transform">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-2.5">
            <span className="text-xl sm:text-3xl font-black text-slate-900 tabular-nums tracking-tight">{inProgressTasks}</span>
            <p className="text-[10px] sm:text-[11px] font-semibold text-slate-600 mt-0.5 truncate">Currently active</p>
          </div>
        </div>

        {/* Completed */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 hover:border-emerald-500 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-between cursor-pointer min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider truncate group-hover:text-emerald-600 transition-colors">Completed</span>
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-2xs shrink-0 group-hover:scale-110 transition-transform">
              <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-2.5">
            <span className="text-xl sm:text-3xl font-black text-slate-900 tabular-nums tracking-tight">{completedTasks}</span>
            <p className="text-[10px] sm:text-[11px] font-semibold text-slate-600 mt-0.5 truncate">Successfully delivered</p>
          </div>
        </div>
      </div>

      {/* Filter Bar with Department Filter */}
      <div className="card-saas grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 border border-slate-200/80">
        <div className="sm:col-span-2 relative">
          <Search className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search tasks by title or assignee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-saas w-full pl-10 text-sm py-2"
          />
        </div>

        <div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="input-saas w-full text-sm py-2 font-medium"
          >
            <option value="All">All Departments</option>
            {departments.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-saas w-full text-sm py-2 font-medium"
          >
            <option value="All">All Statuses</option>
            <option value="In Progress">In Progress</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div>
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
      </div>

      {/* Task Cards Grid */}
      {loading ? (
        <LogoSpinner label="Syncing enterprise tasks..." />
      ) : filteredTasks.length === 0 ? (
        <div className="card-saas text-center py-16 space-y-3 border border-slate-200/80">
          <CheckSquare className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-700">No tasks found</h3>
          <p className="text-xs text-slate-500">Try adjusting your filters or create a new task.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTasks.map((task) => (
            <div 
              key={task._id} 
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group relative"
            >
              <div className="space-y-3">
                {/* Card Top Header: Badges + Edit/Delete Actions */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2.5 py-1 rounded-full text-xs border ${getPriorityBadgeStyle(task.priority)}`}>
                      {task.priority} Priority
                    </span>

                    <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200/70 inline-flex items-center gap-1.5 shadow-2xs">
                      <Award className="w-3.5 h-3.5 text-amber-600" />
                      +{task.points} Pts
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(task)}
                      className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                      title="Edit Task"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => setDeleteTaskObj(task)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      title="Delete Task"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Title & Description */}
                <div>
                  <h3 className="font-bold text-base text-slate-900 group-hover:text-indigo-600 transition-colors leading-snug">
                    {task.title}
                  </h3>
                  <p className="text-xs text-slate-700 mt-1 line-clamp-3 leading-relaxed font-medium">
                    {task.description}
                  </p>
                </div>
              </div>

              {/* Bottom Details Footer */}
              <div className="space-y-3 pt-3 mt-4 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  {/* Assignee Pill */}
                  <div className="flex items-center gap-2 font-semibold text-slate-800 truncate">
                    <div className="w-6.5 h-6.5 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-extrabold text-slate-700 shrink-0">
                      {(task.assignedTo?.name || task.department || 'U').charAt(0).toUpperCase()}
                    </div>
                    <span className="truncate text-xs font-bold">{task.assignedTo?.name || task.department || 'Unassigned'}</span>
                  </div>

                  {/* Due Date */}
                  <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-700 font-semibold shrink-0 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/60">
                    <Calendar className="w-3 h-3 text-slate-500" />
                    <span>{new Date(task.dueDate).toLocaleDateString('en-GB')}</span>
                  </div>
                </div>

                {/* Status & Review Actions */}
                <div className="pt-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Status</span>
                    
                    {/* Status Dropdown Button */}
                    <div className="relative">
                      <button
                        onClick={() => setActiveDropdownTaskId(activeDropdownTaskId === task._id ? null : task._id)}
                        className={`text-xs font-bold py-1 px-3 rounded-full border transition-all flex items-center gap-1.5 shadow-2xs ${getStatusBadgeStyle(task.status)}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${getStatusDotColor(task.status)}`}></span>
                        <span>{task.status}</span>
                        <ChevronDown className="w-3 h-3 text-slate-400 opacity-70 group-hover:opacity-100" />
                      </button>
                      
                      {activeDropdownTaskId === task._id && (
                        <>
                          <div 
                            className="fixed inset-0 z-30" 
                            onClick={() => setActiveDropdownTaskId(null)}
                          />
                          <div className="absolute right-0 bottom-full mb-1 z-40 w-44 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-2xl shadow-2xl p-1.5 space-y-1 animate-fade-in ring-1 ring-slate-900/5">
                            <div className="px-2 py-1 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Change Task Status
                            </div>
                            {['In Progress', 'Pending Review', 'Completed', 'Cancelled'].map((status) => (
                              <button
                                key={status}
                                type="button"
                                onClick={() => {
                                  handleStatusChange(task._id, status);
                                  setActiveDropdownTaskId(null);
                                }}
                                className={`w-full text-left px-2.5 py-2 text-xs font-semibold rounded-xl transition-all flex items-center justify-between ${
                                  task.status === status 
                                    ? 'bg-slate-900 text-white font-bold shadow-2xs' 
                                    : 'hover:bg-slate-100 text-slate-700'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  {getStatusIcon(status)}
                                  <span>{status}</span>
                                </div>
                                {task.status === status && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                                )}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Reference Docs (Admin) & Completion Proof Docs (Team) */}
                  {task.referenceDocs?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDocIdx(0);
                        setDocRemark('');
                        setViewTaskDocs({ ...task, _viewerMode: 'reference', _viewerDocs: task.referenceDocs });
                      }}
                      className="w-full py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold flex items-center justify-between transition"
                    >
                      <span>📎 Reference Docs ({task.referenceDocs.length})</span>
                      <span className="text-blue-700 underline">View</span>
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
                      className="w-full py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-between transition"
                    >
                      <span>✅ Proof Uploaded ({task.attachments.length} Docs)</span>
                      <span className="text-blue-700 underline">View Docs</span>
                    </button>
                  )}

                  {/* Proof Upload Dropzone for Admin / Team Head */}
                  {task.status !== 'Completed' && (
                    <div className="space-y-2 pt-1">
                      <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (e.dataTransfer?.files?.length) {
                            setCardProofFiles((prev) => ({
                              ...prev,
                              [task._id]: [...(prev[task._id] || []), ...Array.from(e.dataTransfer.files)].slice(0, 10)
                            }));
                          }
                        }}
                        className="border-2 border-dashed border-slate-200 hover:border-red-400 rounded-xl p-3 text-center bg-slate-50/70 transition"
                      >
                        <p className="text-[11px] font-semibold text-slate-700">
                          Drag & drop proof files, or{' '}
                          <label className="text-red-600 hover:underline cursor-pointer">
                            browse
                            <input
                              type="file"
                              multiple
                              accept="image/*,.pdf,.xls,.xlsx,.csv,.doc,.docx,.txt"
                              onChange={(e) =>
                                setCardProofFiles((prev) => ({
                                  ...prev,
                                  [task._id]: [...(prev[task._id] || []), ...Array.from(e.target.files || [])].slice(0, 10)
                                }))
                              }
                              className="hidden"
                            />
                          </label>
                        </p>
                        <p className="text-[10px] text-slate-400">Up to 10 files (Images, PDF, Excel, Word)</p>
                      </div>
                      {cardUploadProgress[task._id] > 0 && (
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-2">
                          <div className="flex justify-between text-[10px] font-bold text-blue-800 mb-1">
                            <span>{cardUploadProgress[task._id] < 100 ? 'Uploading...' : 'Uploaded!'}</span>
                            <span>{cardUploadProgress[task._id]}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-blue-100 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600 transition-all" style={{ width: `${cardUploadProgress[task._id]}%` }} />
                          </div>
                        </div>
                      )}
                      {(cardProofFiles[task._id] || []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleUploadCardProof(task)}
                          className="w-full py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl"
                        >
                          Upload Proof ({cardProofFiles[task._id].length})
                        </button>
                      )}
                    </div>
                  )}

                  {/* Dedicated Approval Bar for Pending Review Tasks */}
                  {task.status === 'Pending Review' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        onClick={() => handleStatusChange(task._id, 'Completed')}
                        disabled={updatingTaskId === task._id}
                        className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white py-1.5 px-3 rounded-xl flex items-center justify-center gap-1.5 shadow-2xs font-bold transition-all"
                        title="Approve Task Completion"
                      >
                        {updatingTaskId === task._id ? (
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>{updatingTaskId === task._id ? 'Approving...' : 'Approve'}</span>
                      </button>
                      <button
                        onClick={() => handleStatusChange(task._id, 'In Progress')}
                        disabled={updatingTaskId === task._id}
                        className="text-xs bg-amber-50 hover:bg-amber-200 disabled:bg-slate-100 text-amber-950 hover:text-black border-2 border-amber-300 py-1.5 px-3 rounded-xl flex items-center justify-center gap-1.5 font-extrabold transition-all shadow-2xs active:scale-95"
                        title="Request Changes / Revise"
                      >
                        {updatingTaskId === task._id ? (
                          <div className="w-3.5 h-3.5 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Ban className="w-4 h-4 text-amber-600" />
                        )}
                        <span>{updatingTaskId === task._id ? 'Revising...' : 'Revise'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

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
                    value={formData.dueDate}
                    onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                    className="input-saas text-sm w-full font-medium"
                  />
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
                      <span className="text-xs font-bold text-slate-800 truncate">{att.originalName}</span>
                      <div className="flex items-center gap-2">
                        <a
                          href={fileUrl}
                          download={att.originalName}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white text-xs font-semibold rounded-lg"
                        >
                          Download
                        </a>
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
                          <a href={fileUrl} download={att.originalName} className="inline-block px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg">
                            Download Document
                          </a>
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
    </div>
  );
};

export default TaskManagement;
