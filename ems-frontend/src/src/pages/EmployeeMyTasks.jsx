import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API, { clearApiCache } from '../services/api';
import { downloadFile } from '../utils/downloadFile';
import { 
  CheckSquare, 
  Award, 
  Calendar,
  ChevronDown,
  Clock,
  Sparkles,
  CheckCircle2,
  Ban,
  ClipboardList,
  UploadCloud,
  FileText,
  Eye,
  X,
  Paperclip,
  Plus
} from 'lucide-react';

const EmployeeMyTasks = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canAssignTeamTask =
    user?.role === 'admin' ||
    String(user?.employeeId || user?.staffId || '').trim().toUpperCase() === 'TSMG018' ||
    String(user?.name || '').toLowerCase().includes('deepak');
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [updatingTaskId, setUpdatingTaskId] = useState(null);
  const [successBanner, setSuccessBanner] = useState(null);
  const [viewTaskDocs, setViewTaskDocs] = useState(null);
  const [selectedDocIdx, setSelectedDocIdx] = useState(0);

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'Completed': 
        return 'badge-success';
      case 'Pending Review': 
        return 'badge-purple';
      case 'In Progress': 
        return 'badge-info';
      case 'Cancelled': 
        return 'badge-neutral';
      default: 
        return 'badge-warning';
    }
  };

  const getPriorityBadgeStyle = (priority) => {
    switch (priority) {
      case 'Urgent': return 'bg-rose-50 text-rose-700 border-rose-200/80 font-extrabold';
      case 'High': return 'bg-amber-50 text-amber-800 border-amber-200/80 font-extrabold';
      case 'Medium': return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 font-bold';
      default: return 'bg-slate-100 text-slate-600 border-slate-200/80 font-semibold';
    }
  };

  const fetchMyTasks = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const { data } = await API.get('/tasks/employee');
      setTasks(data);
    } catch (err) {
      console.error('Failed to load employee tasks', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyTasks();
  }, []);

  const [taskFilesMap, setTaskFilesMap] = useState({});
  const [uploadProgressMap, setUploadProgressMap] = useState({});

  const handleStatusChange = async (taskId, newStatus) => {
    setTasks(prev => prev.map(t => t._id === taskId ? { ...t, status: newStatus } : t));
    setSuccessBanner('Completion approval sent to Admin & Team Head successfully!');
    clearApiCache();

    try {
      const files = taskFilesMap[taskId] || [];
      let res;
      if (files.length > 0) {
        const fd = new FormData();
        fd.append('status', newStatus);
        files.forEach((f) => fd.append('attachments', f));
        setUploadProgressMap((prev) => ({ ...prev, [taskId]: 1 }));
        res = await API.patch(`/tasks/${taskId}/status`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (evt) => {
            if (evt.total) {
              const pct = Math.min(99, Math.round((evt.loaded * 100) / evt.total));
              setUploadProgressMap((prev) => ({ ...prev, [taskId]: pct }));
            }
          }
        });
        setUploadProgressMap((prev) => ({ ...prev, [taskId]: 100 }));
        setTimeout(() => setUploadProgressMap((prev) => ({ ...prev, [taskId]: 0 })), 1200);
        setTaskFilesMap((prev) => ({ ...prev, [taskId]: [] }));
      } else {
        res = await API.patch(`/tasks/${taskId}/status`, { status: newStatus });
      }
      if (res?.data?._id) {
        setTasks((prev) => prev.map((t) => (t._id === taskId ? res.data : t)));
      } else {
        await fetchMyTasks(true);
      }
      clearApiCache();
    } catch (err) {
      console.error('Failed to update task status:', err);
      fetchMyTasks(true);
    }
  };

  const filteredTasks = tasks.filter(t => statusFilter === 'All' || t.status === statusFilter);

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">My Assigned Objectives</h1>
          <p className="text-sm text-slate-600 mt-1 font-medium">Track deliverables, submit completed tasks for Admin approval, and earn performance points.</p>
        </div>
        {canAssignTeamTask && (
          <button
            type="button"
            onClick={() => navigate('/employee/assign-tasks?add=true')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#DC2C2B]" />
            <span>Assign Team Task</span>
          </button>
        )}
      </div>

      {successBanner && (
        <div className="bg-emerald-50 border border-emerald-300/80 text-emerald-900 p-4 rounded-2xl text-xs flex items-center justify-between shadow-2xs font-semibold animate-fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-extrabold">{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="text-emerald-500 hover:text-emerald-800 p-1">
            <Ban className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Filter Cards (Clean Subtle Color Hierarchy) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: 'All', label: 'Total Assigned', count: tasks.length, cls: 'bg-white border-slate-200 hover:border-slate-300', activeCls: 'border-slate-400 ring-2 ring-slate-200 shadow-sm', textCls: 'text-slate-600', numCls: 'text-slate-900', dotCls: 'bg-slate-400' },
          { id: 'In Progress', label: 'In Progress', count: tasks.filter((t) => t.status === 'In Progress').length, cls: 'bg-sky-50/40 border-sky-200 hover:border-sky-300', activeCls: 'border-sky-400 ring-2 ring-sky-100 shadow-sm', textCls: 'text-sky-800', numCls: 'text-sky-700', dotCls: 'bg-sky-500' },
          { id: 'Pending Review', label: 'Needs Review', count: tasks.filter((t) => t.status === 'Pending Review').length, cls: 'bg-purple-50/40 border-purple-200 hover:border-purple-300', activeCls: 'border-purple-400 ring-2 ring-purple-100 shadow-sm', textCls: 'text-purple-800', numCls: 'text-purple-700', dotCls: 'bg-purple-500' },
          { id: 'Completed', label: 'Completed', count: tasks.filter((t) => t.status === 'Completed').length, cls: 'bg-emerald-50/40 border-emerald-200 hover:border-emerald-300', activeCls: 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm', textCls: 'text-emerald-800', numCls: 'text-emerald-700', dotCls: 'bg-emerald-500' }
        ].map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setStatusFilter(card.id)}
            className={`text-left rounded-2xl p-3.5 sm:p-4 border transition-all shadow-xs hover:shadow-sm cursor-pointer ${card.cls} ${
              statusFilter === card.id ? card.activeCls : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-bold uppercase tracking-wide truncate ${card.textCls}`}>{card.label}</span>
              <span className={`w-2 h-2 rounded-full shrink-0 ${card.dotCls}`} />
            </div>
            <p className={`text-2xl sm:text-3xl font-extrabold tabular-nums mt-1.5 leading-none ${card.numCls}`}>{card.count}</p>
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Filter Objectives:</span>

        <div className="flex flex-wrap gap-2">
          {['All', 'In Progress', 'Pending Review', 'Completed'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                statusFilter === status
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100/80 hover:bg-slate-200/70 text-slate-700'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Tasks List Grid */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-slate-900 border-t-transparent"></div>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="bg-white rounded-2xl text-center py-16 space-y-3 border border-slate-200/80 shadow-2xs">
          <ClipboardList className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-700">No matching tasks</h3>
          <p className="text-xs text-slate-500 font-medium">No objectives assigned matching this status filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredTasks.map((task) => (
            <div 
              key={task._id} 
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:shadow-lg hover:-translate-y-0.5 hover:border-indigo-500/40 transition-all duration-300 flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] border ${getPriorityBadgeStyle(task.priority)}`}>
                    {task.priority} Priority
                  </span>
                  <span className="text-xs font-black text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/70 inline-flex items-center gap-1.5 shadow-2xs">
                    <Award className="w-3.5 h-3.5 text-amber-600" />
                    +{task.points} Pts
                  </span>
                </div>

                <div>
                  <h3 className="font-extrabold text-base text-slate-900 group-hover:text-indigo-600 transition-colors leading-snug">
                    {task.title}
                  </h3>
                  <p className="text-xs text-slate-800 mt-1 leading-relaxed font-bold">{task.description}</p>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 font-mono text-xs text-slate-800 font-bold shrink-0 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                    <Calendar className="w-3.5 h-3.5 text-slate-600" />
                    <span>Due: {task.dueDate ? new Date(task.dueDate).toLocaleDateString('en-GB') : 'N/A'}</span>
                  </div>
                  {task.createdAt && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Assigned:{' '}
                        {new Date(task.createdAt).toLocaleString('en-IN', {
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

                  {task.department && (
                    <span className="px-2.5 py-1 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-bold">
                      Team: {task.department}
                    </span>
                  )}

                  {task.referenceDocs?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDocIdx(0);
                        setViewTaskDocs({ ...task, _viewerMode: 'reference', _viewerDocs: task.referenceDocs });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-[11px] font-bold transition"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                      <span>Reference Docs ({task.referenceDocs.length})</span>
                      <Eye className="w-3.5 h-3.5 text-blue-600" />
                    </button>
                  )}

                  {task.attachments?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDocIdx(0);
                        setViewTaskDocs({ ...task, _viewerMode: 'proof', _viewerDocs: task.attachments });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold transition"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Proof Uploaded ({task.attachments.length})</span>
                      <Eye className="w-3.5 h-3.5 text-blue-600" />
                    </button>
                  )}

                  {task.status === 'Pending Review' && (
                    <span className="badge-purple">
                      <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse"></span>
                      Approval Pending
                    </span>
                  )}
                  {task.status === 'Completed' && (
                    <span className="badge-success">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Completed (+{task.points} Pts)
                    </span>
                  )}
                </div>

                {(task.status === 'In Progress' || task.status === 'Pending Review') && (
                  <div className="space-y-2.5 w-full">
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (e.dataTransfer?.files?.length) {
                          setTaskFilesMap((prev) => ({
                            ...prev,
                            [task._id]: [...(prev[task._id] || []), ...Array.from(e.dataTransfer.files)].slice(0, 10)
                          }));
                        }
                      }}
                      className="border-2 border-dashed border-slate-200 hover:border-red-400 rounded-2xl p-4 text-center bg-slate-50/70 transition"
                    >
                      <UploadCloud className="w-6 h-6 mx-auto text-red-500 mb-1" />
                      <p className="text-xs font-semibold text-slate-700">
                        Drag & drop files here, or{' '}
                        <label className="text-red-600 hover:underline cursor-pointer">
                          browse
                          <input
                            type="file"
                            multiple
                            accept="image/*,.pdf,.xls,.xlsx,.csv,.doc,.docx,.txt"
                            onChange={(e) =>
                              setTaskFilesMap((prev) => ({
                                ...prev,
                                [task._id]: [...(prev[task._id] || []), ...Array.from(e.target.files || [])].slice(0, 10)
                              }))
                            }
                            className="hidden"
                          />
                        </label>
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Images, PDF, Excel, Word up to 20 MB each</p>
                    </div>

                    {uploadProgressMap[task._id] > 0 && (
                      <div className="bg-blue-50 border border-blue-200 rounded-xl p-2.5 space-y-1">
                        <div className="flex justify-between text-[11px] font-bold text-blue-800">
                          <span>
                            {uploadProgressMap[task._id] < 100
                              ? `⏳ Uploading ${taskFilesMap[task._id]?.length || ''} document(s)...`
                              : '✅ Upload Complete!'}
                          </span>
                          <span>{uploadProgressMap[task._id]}%</span>
                        </div>
                        <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 transition-all duration-200"
                            style={{ width: `${uploadProgressMap[task._id]}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {(taskFilesMap[task._id] || []).length > 0 && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-2">
                          {taskFilesMap[task._id].map((file, idx) => {
                            const isImg = file.type?.startsWith('image/');
                            const isPdf = file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
                            const previewUrl = URL.createObjectURL(file);
                            return (
                              <div
                                key={idx}
                                className="flex items-center gap-2.5 p-2 bg-white border border-slate-200 rounded-xl shadow-2xs"
                              >
                                {isImg ? (
                                  <img src={previewUrl} alt={file.name} className="w-10 h-10 object-cover rounded-lg border shrink-0" />
                                ) : (
                                  <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                                    <FileText className="w-5 h-5" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-bold text-slate-800 truncate">{file.name}</p>
                                  <p className="text-[10px] text-slate-400">{(file.size / 1024).toFixed(1)} KB</p>
                                  {(isImg || isPdf) && (
                                    <button
                                      type="button"
                                      onClick={() => window.open(previewUrl, '_blank')}
                                      className="text-[10px] font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                                    >
                                      <Eye className="w-3 h-3" /> Preview
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setTaskFilesMap((prev) => ({
                                      ...prev,
                                      [task._id]: prev[task._id].filter((_, i) => i !== idx)
                                    }))
                                  }
                                  className="p-1 text-slate-400 hover:text-red-600"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStatusChange(task._id, 'Pending Review')}
                          className="w-full py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Upload & Send Approval ({taskFilesMap[task._id].length})
                        </button>
                      </div>
                    )}

                    {task.status === 'In Progress' && (taskFilesMap[task._id] || []).length === 0 && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(task._id, 'Pending Review')}
                        className="w-full py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Send Approval
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {viewTaskDocs && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setViewTaskDocs(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-6xl w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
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
                      onClick={() => setSelectedDocIdx(i)}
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
                        <button
                          type="button"
                          onClick={() => downloadFile(fileUrl, att.originalName)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Download
                        </button>
                      </div>
                      {att.remarked && (
                        <div className="mb-2 px-3 py-2 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-900 font-semibold shrink-0">
                          ⚠ Admin / Team Head Remark: {att.remark} — Please re-upload a corrected document.
                        </div>
                      )}
                      <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto bg-white rounded-lg border border-slate-200 p-2">
                        {isImg ? (
                          <img src={fileUrl} alt={att.originalName} className="max-h-[52vh] max-w-full object-contain rounded" />
                        ) : isPdf ? (
                          <iframe src={`${fileUrl}#navpanes=0&view=FitH`} title={att.originalName} className="w-full h-[52vh] rounded bg-white" />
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

export default EmployeeMyTasks;

