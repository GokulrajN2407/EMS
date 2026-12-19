import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import API from '../services/api';
import {
  Building2,
  Plus,
  Edit3,
  Trash2,
  Users,
  Check,
  X,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  Info,
  Layers,
  ArrowRight
} from 'lucide-react';

const COLOR_PRESETS = [
  { label: 'Red (SM Brand)', value: '#DC2C2B' },
  { label: 'Blue (Corporate)', value: '#2563EB' },
  { label: 'Green (Tech)', value: '#10B981' },
  { label: 'Indigo (Operations)', value: '#6366F1' },
  { label: 'Amber (Sales)', value: '#F59E0B' },
  { label: 'Purple (Creative)', value: '#8B5CF6' },
  { label: 'Teal (Support)', value: '#0D9488' },
  { label: 'Dark Slate', value: '#334155' }
];

const DepartmentManagementModal = ({ isOpen, onClose, onDepartmentChanged, currentDepartments = [] }) => {
  const [departments, setDepartments] = useState(currentDepartments);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Tab: 'list' | 'add' | 'edit' | 'delete'
  const [activeTab, setActiveTab] = useState('list');

  // New Department Form State
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState('#DC2C2B');
  const [newHead, setNewHead] = useState('');

  // Editing Department State
  const [editingDept, setEditingDept] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editColor, setEditColor] = useState('#DC2C2B');
  const [editHead, setEditHead] = useState('');

  // Deleting Department State
  const [deletingDept, setDeletingDept] = useState(null);
  const [reassignTarget, setReassignTarget] = useState('');

  // Search filter inside modal
  const [searchFilter, setSearchFilter] = useState('');

  const fetchLatestDepartments = async () => {
    try {
      setLoading(true);
      const { data } = await API.get('/departments');
      setDepartments(data);
      if (onDepartmentChanged) onDepartmentChanged();
    } catch (err) {
      console.error('Fetch departments error:', err);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    if (isOpen) {
      fetchLatestDepartments();
      setError(null);
      setSuccess(null);
      setActiveTab('list');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const showNotification = (msg, isErr = false) => {
    if (isErr) {
      setError(msg);
      setSuccess(null);
    } else {
      setSuccess(msg);
      setError(null);
    }
    setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 4000);
  };

  // Handle Add New Department
  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    if (!newName.trim()) {
      showNotification('Department name is required', true);
      return;
    }

    try {
      setLoading(true);
      const { data } = await API.post('/departments', {
        name: newName.trim(),
        description: newDesc.trim(),
        color: newColor,
        head: newHead.trim()
      });

      showNotification(`Department "${newName.trim()}" created successfully!`);
      setNewName('');
      setNewDesc('');
      setNewHead('');
      setNewColor('#DC2C2B');
      setActiveTab('list');
      await fetchLatestDepartments();
    } catch (err) {
      console.error('Create error:', err);
      showNotification(err.response?.data?.message || 'Failed to create department', true);
    } finally {
      setLoading(false);
    }
  };

  // Start Edit Mode
  const startEdit = (dept) => {
    setEditingDept(dept);
    setEditName(dept.name || '');
    setEditDesc(dept.description || '');
    setEditColor(dept.color || '#DC2C2B');
    setEditHead(dept.head || '');
    setActiveTab('edit');
    setError(null);
    setSuccess(null);
  };

  // Handle Save Edit
  const handleUpdateDepartment = async (e) => {
    e.preventDefault();
    if (!editName.trim()) {
      showNotification('Department name cannot be empty', true);
      return;
    }

    try {
      setLoading(true);
      const { data } = await API.put(`/departments/${editingDept._id}`, {
        name: editName.trim(),
        description: editDesc.trim(),
        color: editColor,
        head: editHead.trim()
      });

      showNotification(`Department "${editName.trim()}" updated successfully!`);
      setEditingDept(null);
      setActiveTab('list');
      await fetchLatestDepartments();
    } catch (err) {
      console.error('Update error:', err);
      showNotification(err.response?.data?.message || 'Failed to update department', true);
    } finally {
      setLoading(false);
    }
  };

  // Start Delete Confirmation
  const startDelete = (dept) => {
    setDeletingDept(dept);
    // choose default reassignment target (first department that is not this one)
    const other = departments.find(d => d._id !== dept._id);
    setReassignTarget(other ? other.name : '');
    setActiveTab('delete');
    setError(null);
    setSuccess(null);
  };

  // Handle Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deletingDept) return;

    try {
      setLoading(true);
      const url = deletingDept.employeeCount > 0 && reassignTarget
        ? `/departments/${deletingDept._id}?reassignTo=${encodeURIComponent(reassignTarget)}`
        : `/departments/${deletingDept._id}`;

      await API.delete(url);

      showNotification(`Department "${deletingDept.name}" removed successfully.`);
      setDeletingDept(null);
      setActiveTab('list');
      await fetchLatestDepartments();
    } catch (err) {
      console.error('Delete error:', err);
      showNotification(err.response?.data?.message || 'Failed to delete department', true);
    } finally {
      setLoading(false);
    }
  };

  const filteredDepartments = departments.filter(d => 
    (d.name && d.name.toLowerCase().includes(searchFilter.toLowerCase())) ||
    (d.description && d.description.toLowerCase().includes(searchFilter.toLowerCase())) ||
    (d.head && d.head.toLowerCase().includes(searchFilter.toLowerCase()))
  );

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] flex flex-col relative shadow-xl my-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 shrink-0 mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-slate-700" />
              Department Management
              <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                {departments.length}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Add new departments, rename existing ones, and manage organizational structures.
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Global Notifications */}
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center justify-between animate-fade-in">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-400 hover:text-rose-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {success && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-bold flex items-center justify-between animate-fade-in">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{success}</span>
            </div>
            <button onClick={() => setSuccess(null)} className="text-emerald-400 hover:text-emerald-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Action Navigation Tabs */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex gap-2">
            <button
              onClick={() => { setActiveTab('list'); setEditingDept(null); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'list'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              All Departments ({departments.length})
            </button>

            <button
              onClick={() => { setActiveTab('add'); setEditingDept(null); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'add'
                  ? 'bg-[#DC2C2B] text-white shadow-xs'
                  : 'bg-red-50 text-[#DC2C2B] hover:bg-red-100 border border-red-200/60'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Department
            </button>
          </div>

          <button
            onClick={fetchLatestDepartments}
            disabled={loading}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#DC2C2B]' : ''}`} />
          </button>
        </div>

        {/* Tab 1: Department List View */}
        {activeTab === 'list' && (
          <div className="space-y-3">
            <div className="relative">
              <input
                type="text"
                placeholder="Search departments by name or head..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="input-saas w-full text-xs py-2 px-3 pl-8"
              />
              <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>

            <div className="max-h-[360px] overflow-y-auto space-y-2.5 pr-1 divide-y divide-slate-100">
              {filteredDepartments.length === 0 ? (
                <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-600">No departments match your search</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Click "Add Department" above to create one.</p>
                </div>
              ) : (
                filteredDepartments.map((dept) => (
                  <div
                    key={dept._id || dept.name}
                    className="pt-2.5 first:pt-0 flex items-center justify-between gap-3 p-3 bg-slate-50/70 hover:bg-slate-50 border border-slate-200/80 rounded-2xl transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs border border-white"
                        style={{ backgroundColor: dept.color || '#DC2C2B' }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-extrabold text-slate-900 text-sm truncate">{dept.name}</h4>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-white px-2 py-0.5 rounded-lg border border-slate-200 shadow-2xs">
                            <Users className="w-3 h-3 text-slate-400" />
                            {dept.employeeCount || 0} Staff
                          </span>
                        </div>
                        {dept.description && (
                          <p className="text-xs text-slate-500 font-medium truncate mt-0.5">{dept.description}</p>
                        )}
                        {dept.head && (
                          <p className="text-[10px] font-semibold text-slate-400 mt-0.5">Head: <strong className="text-slate-700">{dept.head}</strong></p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => startEdit(dept)}
                        className="p-2 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-slate-300 rounded-xl transition-all shadow-xs"
                        title="Edit Department"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => startDelete(dept)}
                        className="p-2 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-xl transition-all shadow-xs"
                        title="Delete Department"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Add Department Form */}
        {activeTab === 'add' && (
          <form onSubmit={handleCreateDepartment} className="space-y-4 animate-fade-in">
            <div className="p-3 bg-red-50/60 border border-red-100 rounded-2xl flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#DC2C2B] shrink-0 mt-0.5" />
              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                Create a new company department. It will immediately appear across Employee Management, Attendance logs, ID Cards, and Task Management.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Department Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Accounts & Finance, Human Resources, Operations"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="input-saas w-full text-xs font-bold py-2.5"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Description / Purpose
              </label>
              <input
                type="text"
                placeholder="Brief summary of department responsibilities"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="input-saas w-full text-xs py-2.5"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                  Department Head / Lead (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. John Doe (Manager)"
                  value={newHead}
                  onChange={(e) => setNewHead(e.target.value)}
                  className="input-saas w-full text-xs py-2.5"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                  Theme Badge Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    className="w-10 h-9 p-0.5 rounded-lg border border-slate-300 cursor-pointer bg-white"
                  />
                  <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                    {COLOR_PRESETS.slice(0, 5).map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setNewColor(preset.value)}
                        className="w-5 h-5 rounded-full border border-white shadow-xs transition-transform hover:scale-125"
                        style={{ backgroundColor: preset.value }}
                        title={preset.label}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className="btn-secondary text-xs px-4 py-2.5"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={loading || !newName.trim()}
                className="btn-primary text-xs px-5 py-2.5 flex items-center gap-1.5 shadow-md shadow-[#DC2C2B]/20"
              >
                {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Create Department</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 3: Edit Department Form */}
        {activeTab === 'edit' && editingDept && (
          <form onSubmit={handleUpdateDepartment} className="space-y-4 animate-fade-in">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 font-medium leading-relaxed">
                <strong>Automatic Cascade:</strong> If you rename <strong>"{editingDept.name}"</strong>, all {editingDept.employeeCount || 0} employee records, attendance history, and tasks assigned to this department will be automatically synchronized with the new name!
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Department Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="input-saas w-full text-xs font-bold py-2.5"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Description / Purpose
              </label>
              <input
                type="text"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="input-saas w-full text-xs py-2.5"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                  Department Head / Lead
                </label>
                <input
                  type="text"
                  value={editHead}
                  onChange={(e) => setEditHead(e.target.value)}
                  className="input-saas w-full text-xs py-2.5"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                  Theme Badge Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                    className="w-10 h-9 p-0.5 rounded-lg border border-slate-300 cursor-pointer bg-white"
                  />
                  <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                    {COLOR_PRESETS.slice(0, 5).map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setEditColor(preset.value)}
                        className="w-5 h-5 rounded-full border border-white shadow-xs transition-transform hover:scale-125"
                        style={{ backgroundColor: preset.value }}
                        title={preset.label}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => { setActiveTab('list'); setEditingDept(null); }}
                className="btn-secondary text-xs px-4 py-2.5"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={loading || !editName.trim()}
                className="btn-primary text-xs px-5 py-2.5 flex items-center gap-1.5 shadow-md shadow-[#DC2C2B]/20"
              >
                {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save Changes & Cascade</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 4: Delete Department Confirmation */}
        {activeTab === 'delete' && deletingDept && (
          <div className="space-y-4 animate-fade-in">
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-rose-700 font-extrabold text-sm">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <span>Delete Department: "{deletingDept.name}"?</span>
              </div>
              <p className="text-xs text-slate-700 font-medium">
                Are you sure you want to remove this department from the system?
              </p>
            </div>

            {deletingDept.employeeCount > 0 ? (
              <div className="space-y-2 p-3 bg-amber-50/70 border border-amber-200 rounded-2xl">
                <p className="text-xs text-amber-900 font-bold">
                  ⚠️ This department currently has <strong>{deletingDept.employeeCount} active staff member(s)</strong>.
                </p>
                <p className="text-xs text-slate-600">
                  Select a department to reassign these employees to before deleting:
                </p>
                <select
                  value={reassignTarget}
                  onChange={(e) => setReassignTarget(e.target.value)}
                  className="input-saas w-full text-xs font-bold py-2 bg-white"
                >
                  {departments
                    .filter(d => d._id !== deletingDept._id)
                    .map(d => (
                      <option key={d._id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">
                No active staff are assigned to this department. It is safe to delete.
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => { setActiveTab('list'); setDeletingDept(null); }}
                className="btn-secondary text-xs px-4 py-2.5"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={loading || (deletingDept.employeeCount > 0 && !reassignTarget)}
                className="btn-danger text-xs px-5 py-2.5 flex items-center gap-1.5 shadow-md shadow-rose-600/20"
              >
                {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Confirm & Delete</span>
              </button>
            </div>
          </div>
        )}

      </div>
    </div>,
    document.body
  );
};

export default DepartmentManagementModal;
