import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import API, { clearApiCache } from '../services/api';
import {
  CalendarDays,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  AlertCircle,
  Sparkles,
  Calendar as CalendarIcon,
  Palmtree,
  PartyPopper,
  ShieldCheck,
  Search,
  Tag,
  Clock,
  ArrowRight
} from 'lucide-react';

const POPULAR_SUGGESTIONS = [
  { name: "New Year's Day", type: 'Public Holiday', monthDay: '01-01' },
  { name: 'Pongal / Makar Sankranti', type: 'Festival', monthDay: '01-14' },
  { name: 'Republic Day', type: 'Public Holiday', monthDay: '01-26' },
  { name: 'Tamil New Year', type: 'Festival', monthDay: '04-14' },
  { name: 'May Day / Labour Day', type: 'Public Holiday', monthDay: '05-01' },
  { name: 'Independence Day', type: 'Public Holiday', monthDay: '08-15' },
  { name: 'Vinayakar Chaturthi', type: 'Festival', monthDay: '09-15' },
  { name: 'Gandhi Jayanti', type: 'Public Holiday', monthDay: '10-02' },
  { name: 'Ayudha Pooja / Vijaya Dashami', type: 'Festival', monthDay: '10-20' },
  { name: 'Diwali (Deepavali)', type: 'Festival', monthDay: '11-01' },
  { name: 'Christmas Day', type: 'Festival', monthDay: '12-25' }
];

const HOLIDAY_TYPES = [
  'Company Holiday',
  'Public Holiday',
  'Festival',
  'Optional Holiday'
];

const HolidayManagementModal = ({
  isOpen,
  onClose,
  onHolidayChanged,
  initialDate = null
}) => {
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [activeTab, setActiveTab] = useState('list'); // 'list' | 'add' | 'edit'

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState(new Date().getFullYear().toString());

  // Form state
  const [formName, setFormName] = useState('');
  const [formDate, setFormDate] = useState(initialDate || '');
  const [formType, setFormType] = useState('Company Holiday');
  const [formDescription, setFormDescription] = useState('');
  const [editingId, setEditingId] = useState(null);

  // Deleting state
  const [deletingId, setDeletingId] = useState(null);

  // Fetch holidays from API
  const fetchHolidays = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await API.get('/holidays', {
        headers: { 'x-skip-cache': 'true' }
      });
      if (Array.isArray(data)) {
        setHolidays(data);
      }
    } catch (err) {
      console.error('Failed to fetch holidays:', err);
      setError(err.response?.data?.message || 'Failed to load holidays');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchHolidays();
      setError(null);
      setSuccess(null);
      if (initialDate) {
        setFormDate(initialDate);
        setActiveTab('add');
      } else {
        setActiveTab('list');
      }
    }
  }, [isOpen, initialDate]);

  // Reset form
  const resetForm = () => {
    setFormName('');
    setFormDate(initialDate || '');
    setFormType('Company Holiday');
    setFormDescription('');
    setEditingId(null);
    setError(null);
  };

  // Switch to add mode
  const handleOpenAdd = () => {
    resetForm();
    setActiveTab('add');
  };

  // Switch to edit mode
  const handleOpenEdit = (h) => {
    setEditingId(h._id);
    setFormName(h.name);
    setFormDate(h.date);
    setFormType(h.type || 'Company Holiday');
    setFormDescription(h.description || '');
    setError(null);
    setActiveTab('edit');
  };

  // Quick suggestion select
  const handleApplySuggestion = (sug) => {
    const curYear = formDate ? formDate.split('-')[0] : new Date().getFullYear();
    setFormName(sug.name);
    setFormType(sug.type);
    setFormDate(`${curYear}-${sug.monthDay}`);
  };

  // Handle Submit Form
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formName.trim()) {
      setError('Please provide a holiday name.');
      return;
    }
    if (!formDate || !/^\d{4}-\d{2}-\d{2}$/.test(formDate)) {
      setError('Please specify a valid date (YYYY-MM-DD).');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      if (editingId) {
        // Update
        await API.put(`/holidays/${editingId}`, {
          name: formName.trim(),
          date: formDate.trim(),
          type: formType,
          description: formDescription.trim()
        });
        setSuccess(`Holiday "${formName}" updated successfully!`);
      } else {
        // Create
        await API.post('/holidays', {
          name: formName.trim(),
          date: formDate.trim(),
          type: formType,
          description: formDescription.trim()
        });
        setSuccess(`Holiday "${formName}" added on ${formDate}! Staff are excused from absence.`);
      }

      clearApiCache('/holidays');
      clearApiCache('/attendance');
      await fetchHolidays();
      if (onHolidayChanged) onHolidayChanged();

      setTimeout(() => {
        setSuccess(null);
        resetForm();
        setActiveTab('list');
      }, 1200);
    } catch (err) {
      console.error('Save holiday error:', err);
      setError(err.response?.data?.message || 'Failed to save holiday.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Delete
  const handleDelete = async (id, name, date) => {
    try {
      setDeletingId(id);
      setError(null);
      await API.delete(`/holidays/${id}`);
      clearApiCache('/holidays');
      clearApiCache('/attendance');
      await fetchHolidays();
      if (onHolidayChanged) onHolidayChanged();
      setSuccess(`Holiday "${name}" removed.`);
      setTimeout(() => setSuccess(null), 2000);
    } catch (err) {
      console.error('Delete holiday error:', err);
      setError(err.response?.data?.message || 'Failed to delete holiday.');
    } finally {
      setDeletingId(null);
    }
  };

  // Available Years
  const availableYears = useMemo(() => {
    const years = new Set([new Date().getFullYear().toString()]);
    holidays.forEach(h => {
      if (h.date) years.add(h.date.split('-')[0]);
    });
    return Array.from(years).sort().reverse();
  }, [holidays]);

  // Filtered Holidays
  const filteredHolidays = useMemo(() => {
    return holidays.filter(h => {
      if (yearFilter !== 'All' && !h.date.startsWith(yearFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = (h.name || '').toLowerCase().includes(q);
        const matchesType = (h.type || '').toLowerCase().includes(q);
        const matchesDesc = (h.description || '').toLowerCase().includes(q);
        const matchesDate = (h.date || '').includes(q);
        return matchesName || matchesType || matchesDesc || matchesDate;
      }
      return true;
    });
  }, [holidays, yearFilter, searchQuery]);

  const formatDateDisplay = (dateStr) => {
    if (!dateStr) return '';
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      return dateObj.toLocaleDateString('en-US', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch (e) {
      return dateStr;
    }
  };

  const isPast = (dateStr) => {
    const today = new Date().toISOString().split('T')[0];
    return dateStr < today;
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#DC2C2B] flex items-center justify-center text-white shadow-md shadow-[#DC2C2B]/30 shrink-0">
              <Palmtree className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">Holiday Management</h2>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Attendance Protected
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Official holidays exempt employees from being marked absent
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2.5 text-rose-800 text-xs font-semibold animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-800">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {success && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-emerald-800 text-xs font-semibold animate-in fade-in">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="flex-1">{success}</span>
          </div>
        )}

        {/* Tab Selector & Actions */}
        <div className="px-5 sm:px-6 pt-4 pb-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            <button
              onClick={() => { setActiveTab('list'); resetForm(); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 text-[#DC2C2B]" />
              <span>Holidays List ({filteredHolidays.length})</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'add'
                  ? 'bg-white text-[#DC2C2B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="w-3.5 h-3.5 text-[#DC2C2B]" />
              <span>Add Holiday</span>
            </button>

            {activeTab === 'edit' && (
              <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-indigo-600 shadow-xs flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editing Holiday</span>
              </span>
            )}
          </div>

          {activeTab === 'list' && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {/* Year Dropdown */}
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#DC2C2B] shadow-2xs"
              >
                <option value="All">All Years</option>
                {availableYears.map(yr => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>

              {/* Search */}
              <div className="relative flex-1 sm:w-48">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search holiday..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs font-semibold pl-8 pr-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#DC2C2B] shadow-2xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* TAB 1: LIST VIEW */}
          {activeTab === 'list' && (
            <div className="space-y-4">
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400">
                  <div className="w-8 h-8 border-3 border-[#DC2C2B] border-t-transparent rounded-full animate-spin mb-3"></div>
                  <p className="text-xs font-bold">Loading scheduled holidays...</p>
                </div>
              ) : filteredHolidays.length === 0 ? (
                <div className="text-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <CalendarDays className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-black text-slate-800">No Holidays Scheduled</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                    {searchQuery
                      ? 'No holidays match your search query.'
                      : 'Add official company holidays so days are not recorded as unexcused absences in employee attendance.'}
                  </p>
                  <button
                    onClick={handleOpenAdd}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#DC2C2B] hover:bg-[#b82221] text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Holiday</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredHolidays.map((h) => {
                    const past = isPast(h.date);
                    return (
                      <div
                        key={h._id}
                        className={`rounded-2xl border p-3.5 transition-all flex flex-col justify-between group ${
                          past
                            ? 'bg-slate-50/60 border-slate-200 text-slate-600'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
                        }`}
                      >
                        <div>
                          {/* Top row: Date & Type */}
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-900 font-mono">
                              <CalendarIcon className="w-3.5 h-3.5 text-[#DC2C2B]" />
                              {h.date}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              h.type === 'Festival'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : h.type === 'Public Holiday'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}>
                              {h.type || 'Company Holiday'}
                            </span>
                          </div>

                          {/* Holiday Name */}
                          <h4 className="text-sm font-black text-slate-950 leading-tight flex items-center gap-1.5">
                            <span>{h.name}</span>
                          </h4>

                          <p className="text-[11px] font-medium text-slate-500 mt-1">
                            {formatDateDisplay(h.date)}
                          </p>

                          {h.description && (
                            <p className="text-[11px] text-slate-600 mt-1.5 italic bg-slate-50 p-2 rounded-lg border border-slate-100">
                              "{h.description}"
                            </p>
                          )}
                        </div>

                        {/* Card Footer: Status & Actions */}
                        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                          <span className={`text-[10px] font-bold ${
                            past ? 'text-slate-400' : 'text-emerald-600 flex items-center gap-1'
                          }`}>
                            {past ? (
                              'Concluded'
                            ) : (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Excuses Absence</span>
                              </>
                            )}
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleOpenEdit(h)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                              title="Edit Holiday"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(h._id, h.name, h.date)}
                              disabled={deletingId === h._id}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Delete Holiday"
                            >
                              {deletingId === h._id ? (
                                <div className="w-3.5 h-3.5 border-2 border-rose-600 border-t-transparent rounded-full animate-spin"></div>
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2 & 3: ADD / EDIT FORM */}
          {(activeTab === 'add' || activeTab === 'edit') && (
            <form onSubmit={handleSubmit} className="space-y-4 max-w-xl mx-auto">
              {/* Popular Quick Suggestions (Only in Add mode) */}
              {activeTab === 'add' && (
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black uppercase text-slate-600 flex items-center gap-1.5">
                      <PartyPopper className="w-3.5 h-3.5 text-[#DC2C2B]" />
                      <span>Quick Select Common Holidays</span>
                    </span>
                    <span className="text-[10px] font-medium text-slate-400">Click to autofill</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_SUGGESTIONS.map((sug) => (
                      <button
                        key={sug.name}
                        type="button"
                        onClick={() => handleApplySuggestion(sug)}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 hover:border-slate-300 shadow-2xs transition-colors text-left"
                      >
                        {sug.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Holiday Name */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Holiday Name *</span>
                  <span className="text-[10px] font-normal text-slate-400">e.g. Diwali, Republic Day, Company Anniversary</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter holiday title..."
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] text-slate-900 text-xs font-bold px-3.5 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2C2B]/20 shadow-xs transition-colors"
                />
              </div>

              {/* Date & Type Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Date */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <CalendarIcon className="w-3.5 h-3.5 text-[#DC2C2B]" />
                    <span>Holiday Date (YYYY-MM-DD) *</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] text-slate-900 text-xs font-bold px-3.5 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2C2B]/20 shadow-xs transition-colors"
                  />
                  {formDate && (
                    <p className="text-[10px] font-medium text-slate-500">
                      {formatDateDisplay(formDate)}
                    </p>
                  )}
                </div>

                {/* Type */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#DC2C2B]" />
                    <span>Holiday Category</span>
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                    className="w-full bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] text-slate-900 text-xs font-bold px-3.5 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2C2B]/20 shadow-xs transition-colors"
                  >
                    {HOLIDAY_TYPES.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">
                  <span>Description / Note (Optional)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional notice to employees (e.g. Office closed in celebration)..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] text-slate-900 text-xs font-medium px-3.5 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2C2B]/20 shadow-xs transition-colors resize-none"
                />
              </div>

              {/* Protection Explainer Callout */}
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-start gap-2.5 text-emerald-950">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  <span className="font-bold">Zero-Absent Guarantee: </span>
                  Employees are not required to check in on this day. The attendance dashboard and split calendars will show this day as an official holiday instead of marking employees as Absent.
                </div>
              </div>

              {/* Submit Buttons (Sticky to ensure always visible) */}
              <div className="sticky bottom-0 bg-white/95 backdrop-blur-md pt-3 pb-1 border-t border-slate-100 flex items-center justify-end gap-2 mt-2 z-10">
                <button
                  type="button"
                  onClick={() => { setActiveTab('list'); resetForm(); }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#DC2C2B] hover:bg-[#b82221] text-white text-xs font-bold shadow-md shadow-[#DC2C2B]/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer active:scale-95"
                >
                  {submitting ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>{editingId ? 'Update Holiday' : 'Save Holiday'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 font-medium">
          <div className="flex items-center gap-1.5">
            <Palmtree className="w-3.5 h-3.5 text-slate-400" />
            <span>Scheduled holidays apply organization-wide across all departments</span>
          </div>
          <button
            onClick={onClose}
            className="text-xs font-bold text-slate-700 hover:text-slate-950 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default HolidayManagementModal;
