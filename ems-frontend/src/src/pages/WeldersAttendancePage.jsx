import React, { useState, useEffect, useCallback } from 'react';
import API from '../services/api';
import toast from 'react-hot-toast';
import {
  Wrench,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  IndianRupee,
  KeyRound,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  Wallet,
  X
} from 'lucide-react';

const getBackendBaseUrl = () => {
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5006';
  }
  return import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'https://api.thesmgroups.com';
};

const getTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getSaturdayForDate = (dateStr) => {
  const [y, m, d] = String(dateStr || getTodayStr()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const diff = (6 - dt.getDay() + 7) % 7;
  dt.setDate(dt.getDate() + diff);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const shiftDateStr = (dateStr, deltaDays) => {
  const [y, m, d] = String(dateStr || getTodayStr()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const formatINR = (v) => `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`;

const formatShortDate = (dateStr) => {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const formatPunchTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

const formatDuration = (mins) => {
  const m = Math.max(0, Math.round(Number(mins || 0)));
  if (!m) return '0m';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
};

const getFridayForDate = (dateStr) => {
  const [y, m, d] = String(dateStr || getTodayStr()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const diff = (5 - dt.getDay() + 7) % 7;
  dt.setDate(dt.getDate() + diff);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const getSundayForDate = (dateStr) => {
  const [y, m, d] = String(dateStr || getTodayStr()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const diff = dt.getDay() === 0 ? 0 : 7 - dt.getDay();
  dt.setDate(dt.getDate() + diff);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const getWeekEndForCycle = (dateStr, cycle) =>
  cycle === 'sat-fri'
    ? getFridayForDate(dateStr)
    : cycle === 'mon-sun'
    ? getSundayForDate(dateStr)
    : getSaturdayForDate(dateStr);

const WeldersAttendancePage = () => {
  const backendBase = getBackendBaseUrl();
  const [activeTab, setActiveTab] = useState('daily'); // 'daily' | 'weekly' | 'advances' | 'welders'

  // Week Cycle ('mon-sun' | 'sat-fri' | 'mon-sat' | 'sun-sat')
  const [weekCycle, setWeekCycle] = useState('mon-sun');
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [weekEnd, setWeekEnd] = useState(getSundayForDate(getTodayStr()));

  // Data
  const [dailyRows, setDailyRows] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loadingDaily, setLoadingDaily] = useState(true);
  const [savingId, setSavingId] = useState(null);

  const [weeklyData, setWeeklyData] = useState(null);
  const [loadingWeekly, setLoadingWeekly] = useState(false);

  const [advances, setAdvances] = useState([]);
  const [advancesSummary, setAdvancesSummary] = useState({ count: 0, totalAmount: 0, paidAmount: 0, pendingAmount: 0, byWelder: [] });
  const [loadingAdvances, setLoadingAdvances] = useState(false);
  const [advScope, setAdvScope] = useState('all'); // 'all' | 'month' | 'week' | 'range'
  const [advMonth, setAdvMonth] = useState(getTodayStr().slice(0, 7));
  const [advFrom, setAdvFrom] = useState(shiftDateStr(getTodayStr(), -30));
  const [advTo, setAdvTo] = useState(getTodayStr());
  const [advWelderFilter, setAdvWelderFilter] = useState('');
  const [advStatusFilter, setAdvStatusFilter] = useState('all'); // 'all' | 'pending' | 'paid'
  const [advTypeFilter, setAdvTypeFilter] = useState('all'); // 'all' | 'daily_advance' | 'big_advance'
  const [advSearch, setAdvSearch] = useState('');
  const [editingAdvanceId, setEditingAdvanceId] = useState(null);

  const [weldersList, setWeldersList] = useState([]);
  const [loadingWelders, setLoadingWelders] = useState(false);

  // Modals
  const [welderModal, setWelderModal] = useState(null); // null | { mode: 'add'|'edit', welder? }
  const [welderForm, setWelderForm] = useState({ name: '', phone: '', defaultDailyWage: '', notes: '' });
  const [savingWelder, setSavingWelder] = useState(false);

  const [advanceModal, setAdvanceModal] = useState(false);
  const [advanceForm, setAdvanceForm] = useState({
    welderId: '',
    date: getTodayStr(),
    amount: '',
    paymentMode: 'Cash',
    entryType: 'daily_advance',
    notes: '',
    isDeducted: false
  });
  const [savingAdvance, setSavingAdvance] = useState(false);

  const [payModal, setPayModal] = useState(null); // null | { welderId?, label, amount }
  const [payMode, setPayMode] = useState('Cash');
  const [payProofFile, setPayProofFile] = useState(null);
  const [payRef, setPayRef] = useState('');
  const [markingPaid, setMarkingPaid] = useState(false);

  const [loginModal, setLoginModal] = useState(null); // null | welder
  const [loginForm, setLoginForm] = useState({ phone: '', password: '' });
  const [savingLogin, setSavingLogin] = useState(false);

  const [reportModal, setReportModal] = useState(false);
  const [reportMonth, setReportMonth] = useState(getTodayStr().slice(0, 7));
  const [reportFrom, setReportFrom] = useState(getTodayStr());
  const [reportTo, setReportTo] = useState(getTodayStr());
  const [downloadingPdf, setDownloadingPdf] = useState(''); // '' | 'week' | 'month' | 'range' | 'full'

  const [previewPhoto, setPreviewPhoto] = useState(null); // { url, title }
  const [dailySearch, setDailySearch] = useState('');
  const [dailyFilter, setDailyFilter] = useState('all'); // 'all' | 'saved' | 'pending'
  const [weeklySearch, setWeeklySearch] = useState('');
  const [weeklyFilter, setWeeklyFilter] = useState('all'); // 'all' | 'active' | 'pending' | 'paid'

  const resolvePhotoUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('http') || url.startsWith('blob:')) return url;
    return `${backendBase}${url.startsWith('/') ? url : `/${url}`}`;
  };

  // Fetch Week Settings
  useEffect(() => {
    API.get('/welders/settings')
      .then((res) => {
        const c = res.data?.cycle;
        if (c === 'sat-fri' || c === 'mon-sun' || c === 'sun-sat' || c === 'mon-sat') {
          setWeekCycle(c);
          setWeekEnd(getWeekEndForCycle(getTodayStr(), c));
        }
      })
      .catch(() => {});
  }, []);

  const fetchDaily = useCallback(async (dateToLoad = selectedDate) => {
    try {
      setLoadingDaily(true);
      const res = await API.get('/welders/attendance', { params: { date: dateToLoad } });
      const rows = res.data?.rows || [];
      setDailyRows(rows);
      const nextDrafts = {};
      rows.forEach(({ welder, attendance, dailyPocketAdvance, otherDayAdvance }) => {
        nextDrafts[welder._id] = {
          status: attendance?.status || 'Present',
          dailyAmount:
            attendance?.dailyAmount !== undefined
              ? String(attendance.dailyAmount)
              : String(welder.defaultDailyWage || 0),
          dailyAdvance: dailyPocketAdvance ? String(dailyPocketAdvance) : '',
          otherDayAdvance: Number(otherDayAdvance || 0),
          notes: attendance?.notes || '',
          extraHours: attendance?.extraHours ? String(attendance.extraHours) : '',
          extraAmount: attendance?.extraAmount ? String(attendance.extraAmount) : '',
          extraRemark: attendance?.extraRemark || '',
          checkInAt: attendance?.checkInAt || null,
          checkInPhotoUrl: attendance?.checkInPhotoUrl || '',
          checkInLat: attendance?.checkInLat ?? null,
          checkInLng: attendance?.checkInLng ?? null,
          checkOutAt: attendance?.checkOutAt || null,
          checkOutPhotoUrl: attendance?.checkOutPhotoUrl || '',
          checkOutLat: attendance?.checkOutLat ?? null,
          checkOutLng: attendance?.checkOutLng ?? null,
          workingMinutes: Number(attendance?.workingMinutes || 0),
          source: attendance?.source || 'admin',
          photoUrl: attendance?.photoUrl || '',
          photoFile: null,
          photoPreview: '',
          photoUrl2: attendance?.photoUrl2 || '',
          photoFile2: null,
          photoPreview2: '',
          isSaved: Boolean(attendance)
        };
      });
      setDrafts(nextDrafts);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load daily attendance');
    } finally {
      setLoadingDaily(false);
    }
  }, [selectedDate]);

  const fetchWeekly = useCallback(async (targetWeekEnd = weekEnd, targetCycle = weekCycle) => {
    try {
      setLoadingWeekly(true);
      const res = await API.get('/welders/weekly-summary', {
        params: { weekEnd: targetWeekEnd, cycle: targetCycle }
      });
      setWeeklyData(res.data || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load weekly payout');
    } finally {
      setLoadingWeekly(false);
    }
  }, [weekEnd, weekCycle]);

  const fetchAdvances = useCallback(async () => {
    try {
      setLoadingAdvances(true);
      const params = { scope: advScope, cycle: weekCycle };
      if (advScope === 'week') params.weekEnd = weekEnd;
      if (advScope === 'month') params.month = advMonth;
      if (advScope === 'range') {
        params.from = advFrom;
        params.to = advTo;
      }
      if (advWelderFilter) params.welderId = advWelderFilter;
      if (advStatusFilter !== 'all') params.status = advStatusFilter;
      if (advTypeFilter !== 'all') params.entryType = advTypeFilter;

      const res = await API.get('/welders/advances', { params });
      setAdvances(res.data?.advances || []);
      setAdvancesSummary(
        res.data?.summary || {
          count: 0,
          totalAmount: 0,
          dailyAdvancesTotal: 0,
          bigAdvancesTotal: 0,
          paidAmount: 0,
          pendingAmount: 0,
          byWelder: []
        }
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load advances');
    } finally {
      setLoadingAdvances(false);
    }
  }, [advScope, weekEnd, weekCycle, advMonth, advFrom, advTo, advWelderFilter, advStatusFilter, advTypeFilter]);

  const fetchWelders = useCallback(async () => {
    try {
      setLoadingWelders(true);
      const res = await API.get('/welders', { params: { includeInactive: 'true' } });
      setWeldersList(res.data?.welders || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load welders list');
    } finally {
      setLoadingWelders(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'daily') fetchDaily(selectedDate);
    if (activeTab === 'weekly') fetchWeekly(weekEnd, weekCycle);
    if (activeTab === 'advances') {
      fetchAdvances();
      fetchWelders();
    }
    if (activeTab === 'welders') fetchWelders();
  }, [activeTab, selectedDate, weekEnd, weekCycle, fetchDaily, fetchWeekly, fetchAdvances, fetchWelders]);

  const handleCycleChange = async (nextCycle) => {
    try {
      await API.put('/welders/settings', { cycle: nextCycle });
      setWeekCycle(nextCycle);
      setWeekEnd(getWeekEndForCycle(getTodayStr(), nextCycle));
      const label =
        nextCycle === 'sat-fri'
          ? 'Sat – Fri (Sunday Holiday)'
          : nextCycle === 'mon-sun'
          ? 'Mon – Sun (Excel Cycle)'
          : nextCycle === 'sun-sat'
          ? 'Sun – Sat'
          : 'Mon – Sat';
      toast.success(`Week cycle set to ${label}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save week cycle');
    }
  };

  const updateDraft = (welderId, patch) => {
    setDrafts((prev) => ({
      ...prev,
      [welderId]: { ...(prev[welderId] || {}), ...patch }
    }));
  };

  const handleStatusSelect = (welder, newStatus) => {
    const baseWage = Number(welder.defaultDailyWage || 0);
    let nextAmt = drafts[welder._id]?.dailyAmount ?? String(baseWage);
    if (newStatus === 'Present') nextAmt = String(baseWage);
    else if (newStatus === 'Half Day') nextAmt = String(Math.round(baseWage / 2));
    else if (newStatus === 'Absent') nextAmt = '0';
    updateDraft(welder._id, { status: newStatus, dailyAmount: nextAmt });
  };

  const handlePhotoPick = (welderId, file, slot = 1) => {
    if (!file) return;
    if (slot === 2) {
      const prev = drafts[welderId]?.photoPreview2;
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      updateDraft(welderId, {
        photoFile2: file,
        photoPreview2: URL.createObjectURL(file)
      });
    } else {
      const prev = drafts[welderId]?.photoPreview;
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      updateDraft(welderId, {
        photoFile: file,
        photoPreview: URL.createObjectURL(file)
      });
    }
  };

  const handleSaveAttendance = async (welder) => {
    const d = drafts[welder._id];
    if (!d) return;

    const needsPhoto = d.status === 'Present' || d.status === 'Half Day';
    const hasAnyPhoto = Boolean(
      d.photoFile || d.photoUrl || d.photoFile2 || d.photoUrl2 || d.checkInPhotoUrl || d.checkOutPhotoUrl
    );
    if (needsPhoto && !hasAnyPhoto) {
      toast.error(`At least 1 photo is mandatory to mark ${welder.name} as ${d.status}!`);
      return;
    }

    try {
      setSavingId(welder._id);
      const fd = new FormData();
      fd.append('welderId', welder._id);
      fd.append('date', selectedDate);
      fd.append('status', d.status);
      fd.append('dailyAmount', d.status === 'Absent' ? '0' : String(Number(d.dailyAmount) || 0));
      fd.append('dailyAdvance', String(Math.max(0, Number(d.dailyAdvance) || 0)));
      fd.append('extraHours', String(Math.max(0, Number(d.extraHours) || 0)));
      fd.append('extraAmount', String(Math.max(0, Number(d.extraAmount) || 0)));
      fd.append('extraRemark', d.extraRemark || '');
      fd.append('notes', d.notes || '');
      if (d.photoFile) fd.append('photo', d.photoFile);
      if (d.photoFile2) fd.append('photo2', d.photoFile2);

      const res = await API.post('/welders/attendance', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const saved = res.data?.attendance;
      updateDraft(welder._id, {
        photoUrl: saved?.photoUrl || d.photoUrl,
        photoFile: null,
        photoPreview: '',
        photoUrl2: saved?.photoUrl2 || d.photoUrl2,
        photoFile2: null,
        photoPreview2: '',
        isSaved: true
      });
      toast.success(`${welder.name} attendance saved!`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save attendance');
    } finally {
      setSavingId(null);
    }
  };

  // Add / Edit Welder
  const openAddWelder = () => {
    setWelderForm({ name: '', phone: '', defaultDailyWage: '', notes: '' });
    setWelderModal({ mode: 'add' });
  };

  const openEditWelder = (w) => {
    setWelderForm({
      name: w.name || '',
      phone: w.phone || '',
      defaultDailyWage: String(w.defaultDailyWage ?? ''),
      notes: w.notes || ''
    });
    setWelderModal({ mode: 'edit', welder: w });
  };

  const handleSaveWelder = async (e) => {
    e.preventDefault();
    if (!welderForm.name.trim()) {
      toast.error('Please enter welder name');
      return;
    }
    try {
      setSavingWelder(true);
      if (welderModal?.mode === 'edit' && welderModal.welder?._id) {
        await API.put(`/welders/${welderModal.welder._id}`, {
          ...welderForm,
          defaultDailyWage: Number(welderForm.defaultDailyWage) || 0
        });
        toast.success('Welder updated!');
      } else {
        await API.post('/welders', {
          ...welderForm,
          defaultDailyWage: Number(welderForm.defaultDailyWage) || 0
        });
        toast.success('Welder added!');
      }
      setWelderModal(null);
      fetchWelders();
      fetchDaily(selectedDate);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save welder');
    } finally {
      setSavingWelder(false);
    }
  };

  const handleToggleWelderActive = async (w) => {
    try {
      await API.put(`/welders/${w._id}`, { isActive: !w.isActive });
      toast.success(w.isActive ? `${w.name} deactivated` : `${w.name} activated`);
      fetchWelders();
      fetchDaily(selectedDate);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  // Advance actions
  const openAdvanceModal = (welderId = '') => {
    setEditingAdvanceId(null);
    setAdvanceForm({
      welderId: welderId || dailyRows[0]?.welder?._id || weldersList[0]?._id || '',
      date: selectedDate || getTodayStr(),
      amount: '',
      paymentMode: 'Cash',
      entryType: 'daily_advance',
      notes: '',
      isDeducted: false
    });
    setAdvanceModal(true);
  };

  const openEditAdvanceModal = (adv) => {
    setEditingAdvanceId(adv._id);
    setAdvanceForm({
      welderId: adv.welderId?._id || adv.welderId || '',
      date: adv.date || getTodayStr(),
      amount: String(adv.amount || ''),
      paymentMode: adv.paymentMode || 'Cash',
      entryType: adv.entryType || 'daily_advance',
      notes: adv.notes || '',
      isDeducted: Boolean(adv.isDeducted)
    });
    setAdvanceModal(true);
  };

  const handleSaveAdvance = async (e) => {
    e.preventDefault();
    if (!advanceForm.welderId || !Number(advanceForm.amount) || Number(advanceForm.amount) <= 0) {
      toast.error('Select welder and enter valid advance amount');
      return;
    }
    try {
      setSavingAdvance(true);
      const payload = { ...advanceForm, amount: Number(advanceForm.amount) };
      if (editingAdvanceId) {
        await API.put(`/welders/advances/${editingAdvanceId}`, payload);
        toast.success('Advance updated!');
      } else {
        await API.post('/welders/advances', payload);
        toast.success('Advance recorded!');
      }
      setAdvanceModal(false);
      setEditingAdvanceId(null);
      if (activeTab === 'daily') fetchDaily(selectedDate);
      if (activeTab === 'weekly') fetchWeekly(weekEnd, weekCycle);
      if (activeTab === 'advances') fetchAdvances();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save advance');
    } finally {
      setSavingAdvance(false);
    }
  };

  const handleToggleAdvancePaid = async (adv) => {
    const nextVal = !adv.isDeducted;
    try {
      await API.patch(`/welders/advances/${adv._id}/status`, { isDeducted: nextVal });
      toast.success(nextVal ? 'Marked as Paid!' : 'Marked as Not Paid (Pending).');
      fetchAdvances();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status.');
    }
  };

  const handleDeleteAdvance = async (id) => {
    if (!window.confirm('Delete this advance entry?')) return;
    try {
      await API.delete(`/welders/advances/${id}`);
      toast.success('Advance deleted');
      fetchAdvances();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete advance');
    }
  };

  // Weekly Paid
  const handleConfirmPaid = async () => {
    if (!payModal) return;
    if ((payMode === 'UPI' || payMode === 'Bank') && !payProofFile) {
      toast.error(`Payment proof upload is mandatory for ${payMode} payments!`);
      return;
    }
    try {
      setMarkingPaid(true);
      const fd = new FormData();
      fd.append('weekEnd', weekEnd);
      fd.append('cycle', weekCycle);
      if (payModal.welderId) fd.append('welderId', payModal.welderId);
      fd.append('paymentMode', payMode);
      if (payRef.trim()) fd.append('paymentRef', payRef.trim());
      if (payProofFile) fd.append('proof', payProofFile);

      await API.post('/welders/weekly-summary/mark-paid', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast.success('Weekly payout marked as Paid!');
      setPayModal(null);
      setPayProofFile(null);
      setPayRef('');
      fetchWeekly(weekEnd, weekCycle);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark paid');
    } finally {
      setMarkingPaid(false);
    }
  };

  // Welder Login Credentials (Phone + Password)
  const openLoginModal = (w) => {
    setLoginModal(w);
    setLoginForm({ phone: w.loginId || w.phone || '', password: '' });
  };

  const handleSaveLogin = async (e) => {
    e.preventDefault();
    if (!loginModal) return;
    if (!loginForm.phone.trim()) {
      toast.error('Phone number is required as Login ID');
      return;
    }
    if (!loginModal.hasPassword && loginForm.password.trim().length < 4) {
      toast.error('Password must be at least 4 characters');
      return;
    }
    if (loginForm.password.trim() && loginForm.password.trim().length < 4) {
      toast.error('Password must be at least 4 characters');
      return;
    }
    try {
      setSavingLogin(true);
      await API.patch(`/welders/${loginModal._id}/login`, {
        phone: loginForm.phone.trim(),
        password: loginForm.password.trim()
      });
      toast.success(`Login saved for ${loginModal.name}`);
      setLoginModal(null);
      fetchWelders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save login');
    } finally {
      setSavingLogin(false);
    }
  };

  const openReportModal = () => {
    setReportMonth((weeklyData?.weekEnd || getTodayStr()).slice(0, 7));
    setReportFrom(weeklyData?.weekStart || shiftDateStr(getTodayStr(), -6));
    setReportTo(weeklyData?.weekEnd || getTodayStr());
    setReportModal(true);
  };

  const handleDownloadPdf = async (mode) => {
    try {
      setDownloadingPdf(mode);
      const params = { mode };
      if (mode === 'week') {
        params.weekEnd = weekEnd;
        params.cycle = weekCycle;
      } else if (mode === 'month') {
        if (!reportMonth) {
          toast.error('Please select a month');
          setDownloadingPdf('');
          return;
        }
        params.month = reportMonth;
      } else if (mode === 'range') {
        if (!reportFrom || !reportTo) {
          toast.error('Please select both From Date and To Date');
          setDownloadingPdf('');
          return;
        }
        params.from = reportFrom;
        params.to = reportTo;
      }

      const res = await API.get('/welders/report/pdf', {
        params,
        responseType: 'blob'
      });

      const contentDisp = res.headers?.['content-disposition'] || '';
      const match = contentDisp.match(/filename="?([^"]+)"?/i);
      const filename = match
        ? match[1]
        : mode === 'full'
        ? `Welders Full Report.pdf`
        : mode === 'month'
        ? `Welders Payout ${reportMonth}.pdf`
        : mode === 'range'
        ? `Welders Payout ${reportFrom} to ${reportTo}.pdf`
        : `Welders Payout ${weeklyData?.weekStart || weekEnd} to ${weeklyData?.weekEnd || weekEnd}.pdf`;

      const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      toast.success(`Downloaded ${filename}`);
      setReportModal(false);
    } catch (err) {
      toast.error('Failed to download PDF report');
    } finally {
      setDownloadingPdf('');
    }
  };

  const allWeldersForDropdown = dailyRows.length > 0
    ? dailyRows.map((r) => r.welder)
    : weldersList.filter((w) => w.isActive);

  return (
    <div className="p-3 sm:p-5 lg:p-6 max-w-7xl mx-auto space-y-4">
      {/* Unified EMS Page Header & Underline Tabs */}
      <div className="bg-white border border-slate-300 rounded-lg overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#DC2C2B] text-white flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight truncate">
                Welders Attendance &amp; Payroll
              </h1>
              <p className="text-xs font-medium text-slate-600 mt-0.5 truncate">
                Daily wages, advances, weekly settlement &amp; reports
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
            <button
              onClick={() => openAdvanceModal('')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              <Wallet className="w-4 h-4 text-amber-700" /> Add Advance
            </button>
            <button
              onClick={openAddWelder}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Welder
            </button>
          </div>
        </div>

        {/* Clean Underline Tab Bar (Mobile Scroll-Safe) */}
        <div className="border-t border-slate-200 bg-slate-50 px-2 sm:px-4 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {[
              { id: 'daily', label: 'Daily Attendance', icon: Camera },
              { id: 'weekly', label: 'Weekly Payout', icon: IndianRupee },
              { id: 'advances', label: 'Advances Log', icon: Wallet },
              { id: 'welders', label: 'Welders List', icon: Users }
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-3 text-xs sm:text-sm whitespace-nowrap border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#DC2C2B] text-[#DC2C2B] font-extrabold bg-white'
                      : 'border-transparent text-slate-700 font-semibold hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: DAILY ATTENDANCE */}
      {activeTab === 'daily' && (
        <div className="space-y-4">
          {(() => {
            const total = dailyRows.length;
            let presentCount = 0;
            let halfCount = 0;
            let absentCount = 0;
            let savedCount = 0;
            let totalWages = 0;
            let totalOt = 0;
            let totalDayAdv = 0;

            dailyRows.forEach(({ welder, dayAdvance }) => {
              const dr = drafts[welder._id];
              const st = dr?.status || 'Present';
              if (st === 'Present') presentCount += 1;
              else if (st === 'Half Day') halfCount += 1;
              else if (st === 'Absent') absentCount += 1;
              if (dr?.isSaved) savedCount += 1;
              if (st !== 'Absent') totalWages += Number(dr?.dailyAmount ?? welder.defaultDailyWage ?? 0) || 0;
              totalOt += Number(dr?.extraAmount || 0) || 0;
              totalDayAdv += (Number(dr?.dailyAdvance || 0) || 0) + (Number(dr?.otherDayAdvance ?? dayAdvance ?? 0) || 0);
            });

            const pendingCount = total - savedCount;
            const filteredRows = dailyRows.filter(({ welder }) => {
              const dr = drafts[welder._id];
              const isSaved = Boolean(dr?.isSaved);
              if (dailyFilter === 'saved' && !isSaved) return false;
              if (dailyFilter === 'pending' && isSaved) return false;
              const q = dailySearch.trim().toLowerCase();
              if (!q) return true;
              return (
                String(welder.name || '').toLowerCase().includes(q) ||
                String(welder.phone || '').toLowerCase().includes(q)
              );
            });

            return (
              <>
                {/* Top KPI Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 bg-white border border-slate-300 rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-200 shadow-xs">
                  <div className="px-3.5 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Welders</p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">{total}</p>
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Present</p>
                    <p className="text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5">{presentCount}</p>
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Half Day</p>
                    <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">{halfCount}</p>
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Absent</p>
                    <p className="text-xl font-extrabold text-rose-700 tabular-nums mt-0.5">{absentCount}</p>
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Wage + OT</p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                      {formatINR(totalWages + totalOt)}
                    </p>
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Daily Adv Given</p>
                    <p className="text-xl font-extrabold text-amber-800 tabular-nums mt-0.5">
                      {formatINR(totalDayAdv)}
                    </p>
                  </div>
                  <div className="px-3.5 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Saved</p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                      {savedCount}<span className="text-sm font-semibold text-slate-500"> / {total}</span>
                    </p>
                  </div>
                </div>

                {/* Control Toolbar */}
                <div className="bg-white border border-slate-300 rounded-xl px-4 py-3 shadow-xs flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
                  {/* Date Navigation */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
                      <button
                        type="button"
                        onClick={() => setSelectedDate(shiftDateStr(selectedDate, -1))}
                        className="p-2 hover:bg-slate-100 text-slate-700 border-r border-slate-300 cursor-pointer"
                        title="Previous Day"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <div className="flex items-center gap-1.5 px-2.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                        <input
                          type="date"
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                          className="py-1.5 text-sm font-bold text-slate-900 focus:outline-none bg-transparent"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedDate(shiftDateStr(selectedDate, 1))}
                        className="p-2 hover:bg-slate-100 text-slate-700 border-l border-slate-300 cursor-pointer"
                        title="Next Day"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                    {selectedDate !== getTodayStr() && (
                      <button
                        type="button"
                        onClick={() => setSelectedDate(getTodayStr())}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Today
                      </button>
                    )}
                    <span className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-lg">
                      Photo mandatory for Present / Half Day
                    </span>
                    {totalDayAdv > 0 && (
                      <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg tabular-nums">
                        Today Advances: {formatINR(totalDayAdv)}
                      </span>
                    )}
                  </div>

                  {/* Search & Filter */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={dailySearch}
                        onChange={(e) => setDailySearch(e.target.value)}
                        placeholder="Search welder or phone..."
                        className="pl-8 pr-3 py-1.5 w-48 sm:w-56 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-600"
                      />
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden divide-x divide-slate-300 text-xs font-bold">
                      {[
                        { id: 'all', label: `All (${total})` },
                        { id: 'pending', label: `Pending (${pendingCount})` },
                        { id: 'saved', label: `Saved (${savedCount})` }
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setDailyFilter(f.id)}
                          className={`px-3 py-1.5 transition cursor-pointer ${
                            dailyFilter === f.id
                              ? 'bg-slate-900 text-white'
                              : 'bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Data View */}
                {loadingDaily ? (
                  <div className="bg-white rounded-xl border border-slate-300 p-12 flex items-center justify-center gap-2 text-slate-800 font-semibold">
                    <Loader2 className="w-5 h-5 animate-spin" /> Loading daily attendance...
                  </div>
                ) : dailyRows.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-300 p-10 text-center space-y-3">
                    <p className="text-slate-800 font-semibold">No welders added yet.</p>
                    <button
                      onClick={openAddWelder}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#DC2C2B] text-white text-sm font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Add First Welder
                    </button>
                  </div>
                ) : filteredRows.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-300 p-10 text-center text-sm font-semibold text-slate-700">
                    No welders match your current search/filter.
                  </div>
                ) : (
                  <>
                    {/* DESKTOP ENTERPRISE REGISTER TABLE */}
                    <div className="hidden lg:block bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider">
                              <th className="py-3 px-3 text-center w-10 border-r border-slate-700">#</th>
                              <th className="py-3 px-3.5 min-w-[205px] border-r border-slate-700">Welder &amp; Punch Info</th>
                              <th className="py-3 px-2.5 text-center w-[150px] border-r border-slate-700">Status</th>
                              <th className="py-3 px-2.5 w-[105px] border-r border-slate-700">Wage Earned (₹)</th>
                              <th className="py-3 px-2.5 w-[112px] border-r border-slate-700">Daily Adv (₹)</th>
                              <th className="py-3 px-2.5 min-w-[215px] border-r border-slate-700">Overtime (Admin Entry)</th>
                              <th className="py-3 px-2.5 min-w-[125px] border-r border-slate-700">General Note</th>
                              <th className="py-3 px-2.5 w-[155px] border-r border-slate-700">Proof Photos</th>
                              <th className="py-3 px-3 text-center w-[125px]">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-xs">
                            {filteredRows.map(({ welder, dayAdvance }, idx) => {
                              const d = drafts[welder._id] || {
                                status: 'Present',
                                dailyAmount: String(welder.defaultDailyWage || 0),
                                notes: '',
                                photoUrl: ''
                              };
                              const previewSrc = d.photoPreview || resolvePhotoUrl(d.photoUrl);
                              const previewSrc2 = d.photoPreview2 || resolvePhotoUrl(d.photoUrl2);
                              const hasAnyPhoto = Boolean(
                                previewSrc || previewSrc2 || d.checkInPhotoUrl || d.checkOutPhotoUrl
                              );
                              const missingPhoto = (d.status === 'Present' || d.status === 'Half Day') && !hasAnyPhoto;
                              const initials = String(welder.name || 'W')
                                .trim()
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((s) => s[0]?.toUpperCase() || '')
                                .join('');

                              return (
                                <tr
                                  key={welder._id}
                                  className={`align-middle transition-colors ${
                                    d.isSaved ? 'bg-white hover:bg-slate-50' : 'bg-white hover:bg-slate-50'
                                  }`}
                                >
                                  <td className="py-3 px-2 text-center font-bold text-slate-600 border-r border-slate-200 tabular-nums">
                                    {idx + 1}
                                  </td>

                                  {/* Welder & Self Check-in/out Info */}
                                  <td className="py-3 px-3.5 border-r border-slate-200">
                                    <div className="flex items-start gap-2.5">
                                      <div className="w-8 h-8 rounded-md bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                        {initials}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="text-[13px] font-bold text-slate-900 leading-tight">
                                            {welder.name}
                                          </span>
                                          {dayAdvance > 0 && (
                                            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded tabular-nums">
                                              Adv {formatINR(dayAdvance)}
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[11px] font-medium text-slate-700 tabular-nums mt-0.5">
                                          Base: {formatINR(welder.defaultDailyWage)}
                                          {welder.phone ? ` · ${welder.phone}` : ''}
                                        </p>
                                        {(d.checkInAt || d.checkOutAt) && (
                                          <div className="mt-1.5 pt-1.5 border-t border-slate-200 space-y-1">
                                            <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold text-slate-900">
                                              <Clock className="w-3 h-3 text-slate-700 shrink-0" />
                                              <span>
                                                {formatPunchTime(d.checkInAt)} → {formatPunchTime(d.checkOutAt)}
                                              </span>
                                              {d.workingMinutes > 0 && (
                                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 text-[10px] font-bold">
                                                  {formatDuration(d.workingMinutes)}
                                                </span>
                                              )}
                                            </div>
                                            <div className="flex items-center gap-2.5 flex-wrap text-[10px] font-bold">
                                              {d.checkInLat && d.checkInLng && (
                                                <a
                                                  href={`https://maps.google.com/?q=${d.checkInLat},${d.checkInLng}`}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                                                >
                                                  <MapPin className="w-2.5 h-2.5" /> In Map
                                                </a>
                                              )}
                                              {d.checkOutLat && d.checkOutLng && (
                                                <a
                                                  href={`https://maps.google.com/?q=${d.checkOutLat},${d.checkOutLng}`}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                                                >
                                                  <MapPin className="w-2.5 h-2.5" /> Out Map
                                                </a>
                                              )}
                                              {d.checkInPhotoUrl && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setPreviewPhoto({
                                                      url: resolvePhotoUrl(d.checkInPhotoUrl),
                                                      title: `${welder.name} — Check-In Photo`
                                                    })
                                                  }
                                                  className="text-slate-800 underline cursor-pointer"
                                                >
                                                  In Photo
                                                </button>
                                              )}
                                              {d.checkOutPhotoUrl && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setPreviewPhoto({
                                                      url: resolvePhotoUrl(d.checkOutPhotoUrl),
                                                      title: `${welder.name} — Check-Out Photo`
                                                    })
                                                  }
                                                  className="text-slate-800 underline cursor-pointer"
                                                >
                                                  Out Photo
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </td>

                                  {/* Segmented Status */}
                                  <td className="py-3 px-2.5 border-r border-slate-200">
                                    <div className="grid grid-cols-3 rounded-md border border-slate-300 overflow-hidden divide-x divide-slate-300">
                                      {[
                                        { value: 'Present', short: 'P', cls: 'bg-emerald-600 text-white' },
                                        { value: 'Half Day', short: 'Half', cls: 'bg-amber-500 text-white' },
                                        { value: 'Absent', short: 'Abs', cls: 'bg-rose-600 text-white' }
                                      ].map((st) => {
                                        const active = d.status === st.value;
                                        return (
                                          <button
                                            key={st.value}
                                            type="button"
                                            title={st.value}
                                            onClick={() => handleStatusSelect(welder, st.value)}
                                            className={`py-1.5 text-[11px] font-bold transition cursor-pointer ${
                                              active ? st.cls : 'bg-white text-slate-800 hover:bg-slate-100'
                                            }`}
                                          >
                                            {st.short}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </td>

                                  {/* Daily Wage Earned */}
                                  <td className="py-3 px-2.5 border-r border-slate-200">
                                    <input
                                      type="number"
                                      min="0"
                                      disabled={d.status === 'Absent'}
                                      value={d.status === 'Absent' ? '0' : d.dailyAmount}
                                      onChange={(e) => updateDraft(welder._id, { dailyAmount: e.target.value })}
                                      title="Full day salary earned (NOT advance)"
                                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:border-slate-700 disabled:bg-slate-100 disabled:text-slate-500"
                                    />
                                    <div className="text-[10px] font-semibold text-slate-600 mt-0.5 tabular-nums">
                                      Rate: {formatINR(welder.defaultDailyWage)}
                                    </div>
                                  </td>

                                  {/* Daily Advance Given Today (e.g. ₹200 pocket cash) */}
                                  <td className="py-3 px-2.5 border-r border-slate-200">
                                    <input
                                      type="number"
                                      min="0"
                                      value={d.dailyAdvance ?? ''}
                                      placeholder="0"
                                      onChange={(e) => updateDraft(welder._id, { dailyAdvance: e.target.value })}
                                      title="Cash/advance given today (deducted from weekend salary)"
                                      className="w-full px-2.5 py-1.5 rounded-md border border-amber-300 bg-amber-50/40 text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-600"
                                    />
                                    {(() => {
                                      const earned =
                                        (d.status === 'Absent' ? 0 : Number(d.dailyAmount || 0)) +
                                        (Number(d.extraAmount || 0) || 0);
                                      const advGiven =
                                        (Number(d.dailyAdvance || 0) || 0) +
                                        (Number(d.otherDayAdvance || 0) || 0);
                                      const net = earned - advGiven;
                                      return (
                                        <div className="text-[10px] font-bold mt-0.5 tabular-nums leading-tight">
                                          {d.otherDayAdvance > 0 && (
                                            <div className="text-amber-800">+Extra {formatINR(d.otherDayAdvance)}</div>
                                          )}
                                          <div className={net >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                                            {net >= 0 ? `Bal +${formatINR(net)}` : `→Adv ${formatINR(Math.abs(net))}`}
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </td>

                                  {/* Overtime (Admin Entry) */}
                                  <td className="py-3 px-2.5 border-r border-slate-200">
                                    <div className="grid grid-cols-12 gap-1.5">
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.5"
                                        value={d.extraHours ?? ''}
                                        placeholder="Hrs"
                                        title="Overtime Hours"
                                        onChange={(e) => updateDraft(welder._id, { extraHours: e.target.value })}
                                        className="col-span-3 px-2 py-1.5 rounded-md border border-slate-300 text-xs font-semibold text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-slate-700"
                                      />
                                      <input
                                        type="number"
                                        min="0"
                                        value={d.extraAmount ?? ''}
                                        placeholder="₹ OT"
                                        title="Overtime Amount (₹)"
                                        onChange={(e) => updateDraft(welder._id, { extraAmount: e.target.value })}
                                        className="col-span-4 px-2 py-1.5 rounded-md border border-slate-300 text-xs font-semibold text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-slate-700"
                                      />
                                      <input
                                        type="text"
                                        value={d.extraRemark ?? ''}
                                        placeholder="Remark"
                                        title="Overtime Remark"
                                        onChange={(e) => updateDraft(welder._id, { extraRemark: e.target.value })}
                                        className="col-span-5 px-2 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-700"
                                      />
                                    </div>
                                  </td>

                                  {/* General Note */}
                                  <td className="py-3 px-2.5 border-r border-slate-200">
                                    <input
                                      type="text"
                                      value={d.notes}
                                      placeholder="Optional note..."
                                      onChange={(e) => updateDraft(welder._id, { notes: e.target.value })}
                                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-700"
                                    />
                                  </td>

                                  {/* Proof Photos (Compact P1 & P2) */}
                                  <td className="py-3 px-2.5 border-r border-slate-200">
                                    <div className="flex items-center gap-1.5">
                                      {/* Photo 1 */}
                                      <div
                                        className={`flex items-center gap-1 p-1 rounded-md border ${
                                          missingPhoto ? 'border-rose-500 bg-rose-50' : 'border-slate-300 bg-slate-50'
                                        }`}
                                      >
                                        {previewSrc ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPreviewPhoto({
                                                url: previewSrc,
                                                title: `${welder.name} — ${selectedDate} (Photo 1)`
                                              })
                                            }
                                            className="w-7 h-7 rounded overflow-hidden border border-slate-300 shrink-0 cursor-pointer"
                                            title="View Photo 1"
                                          >
                                            <img src={previewSrc} alt="P1" className="w-full h-full object-cover" />
                                          </button>
                                        ) : null}
                                        <label
                                          className={`cursor-pointer px-1.5 py-1 rounded text-[10px] font-bold inline-flex items-center gap-1 ${
                                            missingPhoto
                                              ? 'text-rose-700 hover:bg-rose-100'
                                              : 'text-slate-800 hover:bg-slate-200'
                                          }`}
                                          title="Upload Photo 1"
                                        >
                                          <Camera className="w-3 h-3" />
                                          <span>{previewSrc ? 'Edit' : missingPhoto ? 'P1*' : 'P1'}</span>
                                          <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => handlePhotoPick(welder._id, e.target.files?.[0], 1)}
                                          />
                                        </label>
                                      </div>

                                      {/* Photo 2 */}
                                      <div className="flex items-center gap-1 p-1 rounded-md border border-slate-300 bg-slate-50">
                                        {previewSrc2 ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPreviewPhoto({
                                                url: previewSrc2,
                                                title: `${welder.name} — ${selectedDate} (Photo 2)`
                                              })
                                            }
                                            className="w-7 h-7 rounded overflow-hidden border border-slate-300 shrink-0 cursor-pointer"
                                            title="View Photo 2"
                                          >
                                            <img src={previewSrc2} alt="P2" className="w-full h-full object-cover" />
                                          </button>
                                        ) : null}
                                        <label
                                          className="cursor-pointer px-1.5 py-1 rounded text-[10px] font-bold text-slate-800 hover:bg-slate-200 inline-flex items-center gap-1"
                                          title="Upload Photo 2 (Optional)"
                                        >
                                          <Camera className="w-3 h-3" />
                                          <span>{previewSrc2 ? 'Edit' : 'P2'}</span>
                                          <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => handlePhotoPick(welder._id, e.target.files?.[0], 2)}
                                          />
                                        </label>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Action Column */}
                                  <td className="py-3 px-2.5 text-center">
                                    <div className="flex flex-col gap-1.5">
                                      <button
                                        onClick={() => handleSaveAttendance(welder)}
                                        disabled={savingId === welder._id}
                                        className={`w-full py-1.5 px-2.5 rounded-md text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 ${
                                          d.isSaved
                                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                                        }`}
                                      >
                                        {savingId === welder._id ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : d.isSaved ? (
                                          <CheckCircle2 className="w-3 h-3" />
                                        ) : null}
                                        {d.isSaved ? 'Saved' : 'Save'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openAdvanceModal(welder._id)}
                                        className="w-full py-1 px-2 rounded-md border border-slate-300 bg-white hover:bg-amber-50 hover:border-amber-400 text-[10px] font-bold text-slate-800 transition cursor-pointer"
                                      >
                                        + Advance
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* MOBILE / TABLET COMPACT LIST */}
                    <div className="lg:hidden space-y-3">
                      {filteredRows.map(({ welder, dayAdvance }) => {
                        const d = drafts[welder._id] || {
                          status: 'Present',
                          dailyAmount: String(welder.defaultDailyWage || 0),
                          notes: '',
                          photoUrl: ''
                        };
                        const previewSrc = d.photoPreview || resolvePhotoUrl(d.photoUrl);
                        const previewSrc2 = d.photoPreview2 || resolvePhotoUrl(d.photoUrl2);
                        const hasAnyPhoto = Boolean(
                          previewSrc || previewSrc2 || d.checkInPhotoUrl || d.checkOutPhotoUrl
                        );
                        const missingPhoto = (d.status === 'Present' || d.status === 'Half Day') && !hasAnyPhoto;

                        return (
                          <div key={welder._id} className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
                            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="text-sm font-bold text-slate-900 truncate">{welder.name}</h3>
                                  {d.isSaved ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-300 px-1.5 py-0.5 rounded">
                                      <CheckCircle2 className="w-3 h-3" /> Saved
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold text-slate-700 bg-white border border-slate-300 px-1.5 py-0.5 rounded">
                                      Pending
                                    </span>
                                  )}
                                  {dayAdvance > 0 && (
                                    <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded tabular-nums">
                                      Adv: {formatINR(dayAdvance)}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] font-medium text-slate-700 tabular-nums mt-0.5">
                                  Wage: {formatINR(welder.defaultDailyWage)}{welder.phone ? ` · ${welder.phone}` : ''}
                                </p>
                              </div>
                              <button
                                onClick={() => openAdvanceModal(welder._id)}
                                className="text-[11px] font-bold px-2.5 py-1.5 rounded-md bg-white hover:bg-amber-50 text-slate-800 border border-slate-300 shrink-0 cursor-pointer"
                              >
                                + Advance
                              </button>
                            </div>

                            <div className="p-3 space-y-2.5">
                              <div className="grid grid-cols-3 rounded-md border border-slate-300 overflow-hidden divide-x divide-slate-300">
                                {['Present', 'Half Day', 'Absent'].map((st) => {
                                  const active = d.status === st;
                                  const activeCls =
                                    st === 'Present'
                                      ? 'bg-emerald-600 text-white'
                                      : st === 'Half Day'
                                      ? 'bg-amber-500 text-white'
                                      : 'bg-rose-600 text-white';
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => handleStatusSelect(welder, st)}
                                      className={`py-2 text-xs font-bold cursor-pointer ${
                                        active ? activeCls : 'bg-white text-slate-800'
                                      }`}
                                    >
                                      {st}
                                    </button>
                                  );
                                })}
                              </div>

                              {(d.checkInAt || d.checkOutAt) && (
                                <div className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                                    <Clock className="w-3 h-3" />
                                    {formatPunchTime(d.checkInAt)} → {formatPunchTime(d.checkOutAt)}
                                    {d.workingMinutes > 0 && ` (${formatDuration(d.workingMinutes)})`}
                                  </span>
                                  <div className="flex items-center gap-2.5 font-bold">
                                    {d.checkInLat && d.checkInLng && (
                                      <a href={`https://maps.google.com/?q=${d.checkInLat},${d.checkInLng}`} target="_blank" rel="noreferrer" className="text-blue-700 underline">
                                        In Map
                                      </a>
                                    )}
                                    {d.checkInPhotoUrl && (
                                      <button type="button" onClick={() => setPreviewPhoto({ url: resolvePhotoUrl(d.checkInPhotoUrl), title: `${welder.name} — Check-In Photo` })} className="text-slate-800 underline">
                                        In Photo
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Wage Earned (₹)</label>
                                  <input
                                    type="number"
                                    min="0"
                                    disabled={d.status === 'Absent'}
                                    value={d.status === 'Absent' ? '0' : d.dailyAmount}
                                    onChange={(e) => updateDraft(welder._id, { dailyAmount: e.target.value })}
                                    className="w-full px-2 py-1.5 rounded-md border border-slate-300 text-xs font-bold text-slate-900 tabular-nums disabled:bg-slate-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-amber-800 uppercase mb-1">Daily Adv (₹)</label>
                                  <input
                                    type="number"
                                    min="0"
                                    value={d.dailyAdvance ?? ''}
                                    placeholder="0"
                                    onChange={(e) => updateDraft(welder._id, { dailyAdvance: e.target.value })}
                                    className="w-full px-2 py-1.5 rounded-md border border-amber-300 bg-amber-50/40 text-xs font-bold text-slate-900 tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Note</label>
                                  <input
                                    type="text"
                                    value={d.notes}
                                    placeholder="Optional..."
                                    onChange={(e) => updateDraft(welder._id, { notes: e.target.value })}
                                    className="w-full px-2 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-900"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-12 gap-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.5"
                                  value={d.extraHours ?? ''}
                                  placeholder="OT Hrs"
                                  onChange={(e) => updateDraft(welder._id, { extraHours: e.target.value })}
                                  className="col-span-3 px-2 py-1.5 rounded-md border border-slate-300 text-xs font-semibold tabular-nums"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  value={d.extraAmount ?? ''}
                                  placeholder="₹ OT Amt"
                                  onChange={(e) => updateDraft(welder._id, { extraAmount: e.target.value })}
                                  className="col-span-4 px-2 py-1.5 rounded-md border border-slate-300 text-xs font-semibold tabular-nums"
                                />
                                <input
                                  type="text"
                                  value={d.extraRemark ?? ''}
                                  placeholder="OT remark"
                                  onChange={(e) => updateDraft(welder._id, { extraRemark: e.target.value })}
                                  className="col-span-5 px-2 py-1.5 rounded-md border border-slate-300 text-xs"
                                />
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div className={`flex items-center justify-between gap-2 p-2 rounded-md border ${missingPhoto ? 'border-rose-500 bg-rose-50' : 'border-slate-300 bg-slate-50'}`}>
                                  <div className="flex items-center gap-2 min-w-0">
                                    {previewSrc ? (
                                      <button type="button" onClick={() => setPreviewPhoto({ url: previewSrc, title: `${welder.name} — Photo 1` })} className="w-8 h-8 rounded overflow-hidden border border-slate-300 shrink-0">
                                        <img src={previewSrc} alt="P1" className="w-full h-full object-cover" />
                                      </button>
                                    ) : (
                                      <Camera className="w-4 h-4 text-slate-600 shrink-0" />
                                    )}
                                    <span className={`text-[11px] font-bold ${missingPhoto ? 'text-rose-700' : 'text-slate-800'}`}>
                                      {previewSrc ? 'Photo 1' : missingPhoto ? 'Photo 1 *' : 'Photo 1'}
                                    </span>
                                  </div>
                                  <label className="cursor-pointer px-2 py-1 rounded bg-white border border-slate-300 text-[11px] font-bold text-slate-900">
                                    {previewSrc ? 'Edit' : 'Upload'}
                                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoPick(welder._id, e.target.files?.[0], 1)} />
                                  </label>
                                </div>

                                <div className="flex items-center justify-between gap-2 p-2 rounded-md border border-slate-300 bg-slate-50">
                                  <div className="flex items-center gap-2 min-w-0">
                                    {previewSrc2 ? (
                                      <button type="button" onClick={() => setPreviewPhoto({ url: previewSrc2, title: `${welder.name} — Photo 2` })} className="w-8 h-8 rounded overflow-hidden border border-slate-300 shrink-0">
                                        <img src={previewSrc2} alt="P2" className="w-full h-full object-cover" />
                                      </button>
                                    ) : (
                                      <Camera className="w-4 h-4 text-slate-600 shrink-0" />
                                    )}
                                    <span className="text-[11px] font-bold text-slate-800">Photo 2</span>
                                  </div>
                                  <label className="cursor-pointer px-2 py-1 rounded bg-white border border-slate-300 text-[11px] font-bold text-slate-900">
                                    {previewSrc2 ? 'Edit' : 'Upload'}
                                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoPick(welder._id, e.target.files?.[0], 2)} />
                                  </label>
                                </div>
                              </div>

                              <button
                                onClick={() => handleSaveAttendance(welder)}
                                disabled={savingId === welder._id}
                                className={`w-full py-2 rounded-md text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer ${
                                  d.isSaved ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-slate-900 hover:bg-slate-800'
                                }`}
                              >
                                {savingId === welder._id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                {d.isSaved ? 'Update Attendance' : 'Save Attendance'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* TAB 2: SATURDAY WEEKLY PAYOUT */}
      {activeTab === 'weekly' && (
        <div className="space-y-4">
          {(() => {
            const allSummary = weeklyData?.summary || [];
            const activeCount = allSummary.filter((s) => s.hasActivity).length;
            const pendingCount = allSummary.filter((s) => s.hasActivity && !s.isPaid).length;
            const paidCount = allSummary.filter((s) => s.hasActivity && s.isPaid).length;
            const carryTotal = allSummary.reduce((sum, s) => sum + Number(s.carryForward || 0), 0);

            const filteredSummary = allSummary.filter((item) => {
              if (weeklyFilter === 'active' && !item.hasActivity) return false;
              if (weeklyFilter === 'pending' && !(item.hasActivity && !item.isPaid)) return false;
              if (weeklyFilter === 'paid' && !(item.hasActivity && item.isPaid)) return false;
              const q = weeklySearch.trim().toLowerCase();
              if (!q) return true;
              return (
                String(item.welder?.name || '').toLowerCase().includes(q) ||
                String(item.welder?.phone || '').toLowerCase().includes(q)
              );
            });

            return (
              <>
                {/* Sharp Single Bordered KPI Summary Strip */}
                {weeklyData?.totals && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-white border border-slate-300 rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-200 shadow-xs">
                    <div className="px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Welders</p>
                      <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {weeklyData.totals.activeWelders}
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Days Worked</p>
                      <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {weeklyData.totals.totalDaysWorked}
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Gross Earned</p>
                      <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {formatINR(weeklyData.totals.grossEarned)}
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Total Advances</p>
                      <p className="text-xl font-extrabold text-amber-800 tabular-nums mt-0.5">
                        {formatINR(weeklyData.totals.totalAdvances)}
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Net Payable</p>
                      <p className="text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
                        {formatINR(weeklyData.totals.netPayable)}
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Extra Adv (Carry)</p>
                      <p className="text-xl font-extrabold text-rose-700 tabular-nums mt-0.5">
                        {formatINR(carryTotal)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Control Toolbar */}
                <div className="bg-white border border-slate-300 rounded-xl px-4 py-3 shadow-xs space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    {/* Week Stepper */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
                        <button
                          onClick={() => setWeekEnd(shiftDateStr(weekEnd, -7))}
                          className="p-2 hover:bg-slate-100 text-slate-700 border-r border-slate-300 cursor-pointer"
                          title="Previous Week"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <div className="px-3.5 py-1.5 text-sm font-bold text-slate-900 tabular-nums">
                          {weeklyData
                            ? `${formatShortDate(weeklyData.weekStart)} – ${formatShortDate(weeklyData.weekEnd)}`
                            : `Ending ${weekEnd}`}
                          <span className="ml-1.5 text-xs font-semibold text-slate-600">
                            ({weekCycle === 'sat-fri' ? 'Sat–Fri' : weekCycle === 'mon-sun' ? 'Mon–Sun' : weekCycle === 'sun-sat' ? 'Sun–Sat' : 'Mon–Sat'})
                          </span>
                        </div>
                        <button
                          onClick={() => setWeekEnd(shiftDateStr(weekEnd, 7))}
                          className="p-2 hover:bg-slate-100 text-slate-700 border-l border-slate-300 cursor-pointer"
                          title="Next Week"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Cycle Switcher + Report PDF + Mark All Paid */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden divide-x divide-slate-300 text-xs font-bold">
                        <button
                          onClick={() => handleCycleChange('mon-sun')}
                          className={`px-3 py-1.5 cursor-pointer ${weekCycle === 'mon-sun' ? 'bg-slate-900 text-white' : 'bg-white text-slate-800 hover:bg-slate-100'}`}
                        >
                          Mon–Sun
                        </button>
                        <button
                          onClick={() => handleCycleChange('sat-fri')}
                          className={`px-3 py-1.5 cursor-pointer ${weekCycle === 'sat-fri' ? 'bg-slate-900 text-white' : 'bg-white text-slate-800 hover:bg-slate-100'}`}
                        >
                          Sat–Fri
                        </button>
                        <button
                          onClick={() => handleCycleChange('mon-sat')}
                          className={`px-3 py-1.5 cursor-pointer ${weekCycle === 'mon-sat' ? 'bg-slate-900 text-white' : 'bg-white text-slate-800 hover:bg-slate-100'}`}
                        >
                          Mon–Sat
                        </button>
                        <button
                          onClick={() => handleCycleChange('sun-sat')}
                          className={`px-3 py-1.5 cursor-pointer ${weekCycle === 'sun-sat' ? 'bg-slate-900 text-white' : 'bg-white text-slate-800 hover:bg-slate-100'}`}
                        >
                          Sun–Sat
                        </button>
                      </div>
                      <button
                        onClick={openReportModal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-900 bg-white hover:bg-slate-900 hover:text-white text-xs font-bold text-slate-900 transition cursor-pointer"
                        title="Download Week / Month / Range / Full PDF Report"
                      >
                        <Download className="w-3.5 h-3.5" /> Report PDF
                      </button>
                      {weeklyData?.totals?.netPayable > 0 && (
                        <button
                          onClick={() => setPayModal({ label: 'All Welders', amount: weeklyData.totals.netPayable })}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mark All Paid
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Search & Filter Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={weeklySearch}
                        onChange={(e) => setWeeklySearch(e.target.value)}
                        placeholder="Search welder or phone..."
                        className="pl-8 pr-3 py-1.5 w-52 sm:w-64 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-600"
                      />
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden divide-x divide-slate-300 text-xs font-bold">
                      {[
                        { id: 'all', label: `All (${allSummary.length})` },
                        { id: 'active', label: `Active (${activeCount})` },
                        { id: 'pending', label: `Pending (${pendingCount})` },
                        { id: 'paid', label: `Paid (${paidCount})` }
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setWeeklyFilter(f.id)}
                          className={`px-3 py-1.5 transition cursor-pointer ${
                            weeklyFilter === f.id
                              ? 'bg-slate-900 text-white'
                              : 'bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Enterprise Payout Register Table */}
                <div className="bg-white border border-slate-300 rounded-lg overflow-hidden">
                  {loadingWeekly ? (
                    <div className="p-12 flex items-center justify-center gap-2 text-slate-800 font-semibold">
                      <Loader2 className="w-5 h-5 animate-spin" /> Calculating weekly payout...
                    </div>
                  ) : !weeklyData?.summary?.length ? (
                    <div className="p-10 text-center text-sm font-semibold text-slate-700">
                      No welder activity found for this week.
                    </div>
                  ) : filteredSummary.length === 0 ? (
                    <div className="p-10 text-center text-sm font-semibold text-slate-700">
                      No welders match your current search/filter.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Weekly Payout Cards */}
                      <div className="md:hidden divide-y divide-slate-200">
                        {filteredSummary.map((item) => (
                          <div key={item.welder._id} className="p-3.5 space-y-2.5 bg-white">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-slate-900 truncate">{item.welder.name}</div>
                                <div className="text-[11px] font-semibold text-slate-700 tabular-nums mt-0.5">
                                  P:{item.presentCount} · H:{item.halfDayCount} · A:{item.absentCount}
                                </div>
                                {item.bigAdvanceBalance > 0 && (
                                  <div className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-300 text-[10px] font-bold text-rose-800 tabular-nums">
                                    Big Adv Bal: {formatINR(item.bigAdvanceBalance)}
                                  </div>
                                )}
                              </div>
                              {!item.hasActivity ? (
                                <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-600">
                                  No Entries
                                </span>
                              ) : item.isPaid ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px] font-bold shrink-0">
                                  <CheckCircle2 className="w-3 h-3" /> Paid
                                </span>
                              ) : (
                                <button
                                  onClick={() => {
                                    setPayMode('Cash');
                                    setPayProofFile(null);
                                    setPayRef('');
                                    setPayModal({ welderId: item.welder._id, label: item.welder.name, amount: item.netPayable });
                                  }}
                                  className="px-3 py-1 rounded bg-slate-900 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                                >
                                  Mark Paid
                                </button>
                              )}
                            </div>

                            {/* Day pills row */}
                            <div className="grid grid-cols-7 gap-1">
                              {item.days.map((d) => (
                                <div
                                  key={d.date}
                                  className={`py-1 px-0.5 rounded border text-center ${
                                    d.status === 'Present'
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                      : d.status === 'Half Day'
                                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                                      : d.status === 'Absent'
                                      ? 'border-rose-300 bg-rose-50 text-rose-900'
                                      : 'border-slate-200 bg-slate-50 text-slate-500'
                                  }`}
                                >
                                  <div className="text-[9px] font-bold uppercase">{d.label.slice(0, 2)}</div>
                                  <div className="text-[10px] font-extrabold">
                                    {d.status === 'Present' ? 'P' : d.status === 'Half Day' ? 'H' : d.status === 'Absent' ? 'A' : d.isHoliday ? '—' : '·'}
                                  </div>
                                  {d.dayAdvance > 0 && (
                                    <div className="text-[8px] font-bold text-amber-800 leading-none">₹{d.dayAdvance}</div>
                                  )}
                                </div>
                              ))}
                            </div>

                            {/* Amounts strip */}
                            <div className="grid grid-cols-3 border border-slate-200 rounded-md divide-x divide-slate-200 bg-slate-50 text-center">
                              <div className="py-1.5 px-1">
                                <div className="text-[9px] font-bold text-slate-600 uppercase">Earned</div>
                                <div className="text-xs font-extrabold text-slate-900 tabular-nums">{formatINR(item.grossEarned)}</div>
                              </div>
                              <div className="py-1.5 px-1">
                                <div className="text-[9px] font-bold text-amber-800 uppercase">Advance</div>
                                <div className="text-xs font-extrabold text-amber-800 tabular-nums">{formatINR(item.totalAdvances)}</div>
                              </div>
                              <div className="py-1.5 px-1">
                                <div className="text-[9px] font-bold text-slate-600 uppercase">
                                  {item.carryForward > 0 ? '→ Advance' : 'Payable'}
                                </div>
                                <div className={`text-xs font-extrabold tabular-nums ${item.carryForward > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                                  {item.carryForward > 0 ? formatINR(item.carryForward) : formatINR(item.netPayable)}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse min-w-[920px]">
                        <thead>
                          <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider">
                            <th className="py-3 px-2.5 text-center w-10 border-r border-slate-700">#</th>
                            <th className="py-3 px-3.5 min-w-[165px] border-r border-slate-700">Welder</th>
                            {weeklyData.days.map((d) => (
                              <th
                                key={d.date}
                                className={`py-2.5 px-2 text-center border-r border-slate-700 ${
                                  d.isHoliday ? 'bg-slate-800 text-amber-300' : ''
                                }`}
                              >
                                <div>{d.label}</div>
                                <div className="text-[10px] font-semibold text-slate-300 mt-0.5">
                                  {d.isHoliday ? 'Holiday' : formatShortDate(d.date)}
                                </div>
                              </th>
                            ))}
                            <th className="py-3 px-3 text-right border-r border-slate-700">Earned</th>
                            <th className="py-3 px-3 text-right border-r border-slate-700">Advance</th>
                            <th className="py-3 px-3 text-right border-r border-slate-700">Net Payable</th>
                            <th className="py-3 px-3.5 text-center w-[135px]">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredSummary.map((item, idx) => (
                            <tr key={item.welder._id} className="hover:bg-slate-50 transition-colors">
                              <td className="py-3 px-2 text-center font-bold text-slate-600 border-r border-slate-200 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-3 px-3.5 border-r border-slate-200">
                                <div className="text-[13px] font-bold text-slate-900">{item.welder.name}</div>
                                <div className="text-[11px] font-semibold text-slate-700 tabular-nums mt-0.5">
                                  P:{item.presentCount} · H:{item.halfDayCount} · A:{item.absentCount}
                                </div>
                                {item.bigAdvanceBalance > 0 && (
                                  <div className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-300 text-[10px] font-bold text-rose-800 tabular-nums">
                                    Big Adv Bal: {formatINR(item.bigAdvanceBalance)}
                                  </div>
                                )}
                              </td>
                              {item.days.map((d) => (
                                <td
                                  key={d.date}
                                  className={`py-2.5 px-2 text-center border-r border-slate-200 ${
                                    d.isHoliday ? 'bg-slate-50' : ''
                                  }`}
                                >
                                  {d.status ? (
                                    <div className="inline-flex flex-col items-center gap-0.5">
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                          d.status === 'Present'
                                            ? 'bg-emerald-600 text-white'
                                            : d.status === 'Half Day'
                                            ? 'bg-amber-500 text-white'
                                            : 'bg-rose-600 text-white'
                                        }`}
                                      >
                                        {d.status === 'Present' ? 'P' : d.status === 'Half Day' ? 'H' : 'A'}
                                      </span>
                                      <span className="text-[11px] font-bold text-slate-900 tabular-nums">₹{d.amount}</span>
                                      {d.dayAdvance > 0 && (
                                        <span className="text-[9px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-1 tabular-nums">
                                          Adv ₹{d.dayAdvance}
                                        </span>
                                      )}
                                      {(d.extraHours > 0 || d.extraAmount > 0) && (
                                        <span
                                          title={d.extraRemark || 'Overtime'}
                                          className="text-[9px] font-bold text-slate-900 bg-slate-100 border border-slate-300 rounded px-1"
                                        >
                                          +OT {d.extraHours > 0 ? `${d.extraHours}h` : ''}{d.extraAmount > 0 ? ` ₹${d.extraAmount}` : ''}
                                        </span>
                                      )}
                                      {d.workingMinutes > 0 && (
                                        <span className="text-[9px] font-semibold text-slate-600 tabular-nums">
                                          {formatDuration(d.workingMinutes)}
                                        </span>
                                      )}
                                      {(d.photoUrl || d.photoUrl2) && (
                                        <div className="flex items-center gap-1.5 mt-0.5">
                                          {d.photoUrl && (
                                            <button
                                              onClick={() => setPreviewPhoto({ url: resolvePhotoUrl(d.photoUrl), title: `${item.welder.name} — ${d.date} (Photo 1)` })}
                                              className="text-[10px] font-bold text-blue-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                            >
                                              <Eye className="w-2.5 h-2.5" /> P1
                                            </button>
                                          )}
                                          {d.photoUrl2 && (
                                            <button
                                              onClick={() => setPreviewPhoto({ url: resolvePhotoUrl(d.photoUrl2), title: `${item.welder.name} — ${d.date} (Photo 2)` })}
                                              className="text-[10px] font-bold text-blue-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                            >
                                              <Eye className="w-2.5 h-2.5" /> P2
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  ) : d.isHoliday ? (
                                    <div className="inline-flex flex-col items-center gap-0.5">
                                      <span className="text-[10px] font-bold text-slate-600 uppercase">Off</span>
                                      {d.dayAdvance > 0 && (
                                        <span className="text-[9px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-1 tabular-nums">
                                          Adv ₹{d.dayAdvance}
                                        </span>
                                      )}
                                    </div>
                                  ) : d.dayAdvance > 0 ? (
                                    <span className="text-[9px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-1 tabular-nums">
                                      Adv ₹{d.dayAdvance}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 font-semibold">—</span>
                                  )}
                                </td>
                              ))}
                              <td className="py-3 px-3 text-right font-bold text-slate-900 border-r border-slate-200 tabular-nums">
                                {formatINR(item.grossEarned)}
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-amber-800 border-r border-slate-200 tabular-nums">
                                {formatINR(item.totalAdvances)}
                              </td>
                              <td className="py-3 px-3 text-right border-r border-slate-200 tabular-nums">
                                <div className="font-extrabold text-emerald-700">{formatINR(item.netPayable)}</div>
                                {item.carryForward > 0 && (
                                  <div className="text-[10px] font-bold text-rose-700 mt-0.5">
                                    Extra Adv: {formatINR(item.carryForward)}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-center">
                                {!item.hasActivity ? (
                                  <span className="inline-block px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                                    No Entries
                                  </span>
                                ) : item.isPaid ? (
                                  <div className="inline-flex flex-col items-center gap-1">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold">
                                      <CheckCircle2 className="w-3 h-3" /> Paid{item.paymentMode ? ` · ${item.paymentMode}` : ''}
                                    </span>
                                    {item.paymentProofUrl && (
                                      <button
                                        onClick={() => {
                                          const url = resolvePhotoUrl(item.paymentProofUrl);
                                          if (url.toLowerCase().endsWith('.pdf')) {
                                            window.open(url, '_blank', 'noopener,noreferrer');
                                          } else {
                                            setPreviewPhoto({
                                              url,
                                              title: `${item.welder.name} — Payment Proof${item.paymentRef ? ` (${item.paymentRef})` : ''}`
                                            });
                                          }
                                        }}
                                        className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                                      >
                                        <Eye className="w-3 h-3" /> View Proof
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => {
                                      setPayMode('Cash');
                                      setPayProofFile(null);
                                      setPayRef('');
                                      setPayModal({
                                        welderId: item.welder._id,
                                        label: item.welder.name,
                                        amount: item.netPayable
                                      });
                                    }}
                                    className="px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Mark Paid
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-100 border-t-2 border-slate-400 font-extrabold text-slate-900">
                            <td colSpan={2} className="py-3 px-3.5 text-right uppercase text-[11px] tracking-wider border-r border-slate-300">
                              Total ({filteredSummary.length} Welders)
                            </td>
                            <td colSpan={weeklyData.days.length} className="py-3 px-3 text-center text-[11px] font-bold text-slate-700 border-r border-slate-300">
                              Days Worked: {filteredSummary.reduce((s, r) => s + Number(r.presentCount || 0) + Number(r.halfDayCount || 0) * 0.5, 0)}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums border-r border-slate-300">
                              {formatINR(filteredSummary.reduce((s, r) => s + Number(r.grossEarned || 0), 0))}
                            </td>
                            <td className="py-3 px-3 text-right text-amber-800 tabular-nums border-r border-slate-300">
                              {formatINR(filteredSummary.reduce((s, r) => s + Number(r.totalAdvances || 0), 0))}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums border-r border-slate-300">
                              <div className="text-emerald-700">
                                {formatINR(filteredSummary.reduce((s, r) => s + Number(r.netPayable || 0), 0))}
                              </div>
                              {filteredSummary.reduce((s, r) => s + Number(r.carryForward || 0), 0) > 0 && (
                                <div className="text-[10px] font-bold text-rose-700">
                                  Extra Adv: {formatINR(filteredSummary.reduce((s, r) => s + Number(r.carryForward || 0), 0))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center text-[11px] font-bold text-slate-700">
                              {paidCount}/{activeCount} Paid
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                    </>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* TAB 3: ADVANCES LOG (FULL ACCESS & TOTALS) */}
      {activeTab === 'advances' && (
        <div className="space-y-4">
          {(() => {
            const q = advSearch.trim().toLowerCase();
            const filteredAdvances = q
              ? advances.filter((a) =>
                  String(a.welderId?.name || '').toLowerCase().includes(q) ||
                  String(a.notes || '').toLowerCase().includes(q) ||
                  String(a.paymentMode || '').toLowerCase().includes(q) ||
                  String(a.date || '').includes(q)
                )
              : advances;

            const shownTotal = filteredAdvances.reduce((s, a) => s + Number(a.amount || 0), 0);
            const shownDaily = filteredAdvances.reduce(
              (s, a) => s + (a.entryType === 'big_advance' || a.entryType === 'opening_balance' ? 0 : Number(a.amount || 0)),
              0
            );
            const shownBig = shownTotal - shownDaily;
            const shownPending = filteredAdvances.reduce((s, a) => s + (a.isDeducted ? 0 : Number(a.amount || 0)), 0);

            return (
              <>
                {/* Sharp Single Bordered KPI Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-300 rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-200 shadow-xs">
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Total Entries</p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">{filteredAdvances.length}</p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Daily / Weekly Advances</p>
                    <p className="text-xl font-extrabold text-amber-800 tabular-nums mt-0.5">{formatINR(shownDaily)}</p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">Big Advance Ledger</p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">{formatINR(shownBig)}</p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Pending / Outstanding</p>
                    <p className="text-xl font-extrabold text-rose-700 tabular-nums mt-0.5">{formatINR(shownPending)}</p>
                  </div>
                </div>

                {/* Full Filter & Scope Toolbar */}
                <div className="bg-white border border-slate-300 rounded-xl px-4 py-3 shadow-xs space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    {/* View Scope Tabs */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden divide-x divide-slate-300 text-xs font-bold">
                        {[
                          { id: 'all', label: 'All Time' },
                          { id: 'month', label: 'Month' },
                          { id: 'week', label: 'Week' },
                          { id: 'range', label: 'Date Range' }
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setAdvScope(s.id)}
                            className={`px-3 py-1.5 cursor-pointer transition ${
                              advScope === s.id
                                ? 'bg-slate-900 text-white'
                                : 'bg-white text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>

                      {advScope === 'month' && (
                        <input
                          type="month"
                          value={advMonth}
                          onChange={(e) => setAdvMonth(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900"
                        />
                      )}

                      {advScope === 'week' && (
                        <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setWeekEnd(shiftDateStr(weekEnd, -7))}
                            className="p-1.5 hover:bg-slate-100 border-r border-slate-300 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <span className="px-2.5 text-xs font-bold text-slate-900 tabular-nums">
                            Ending {weekEnd}
                          </span>
                          <button
                            type="button"
                            onClick={() => setWeekEnd(shiftDateStr(weekEnd, 7))}
                            className="p-1.5 hover:bg-slate-100 border-l border-slate-300 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      {advScope === 'range' && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <input
                            type="date"
                            value={advFrom}
                            onChange={(e) => setAdvFrom(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-900"
                          />
                          <span className="font-bold text-slate-600">to</span>
                          <input
                            type="date"
                            value={advTo}
                            onChange={(e) => setAdvTo(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-900"
                          />
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={openReportModal}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-900 bg-white hover:bg-slate-900 hover:text-white text-xs font-bold text-slate-900 transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Report PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => openAdvanceModal(advWelderFilter || '')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-4 h-4" /> Record Advance
                      </button>
                    </div>
                  </div>

                  {/* Welder + Status + Search Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={advWelderFilter}
                        onChange={(e) => setAdvWelderFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-700"
                      >
                        <option value="">All Welders</option>
                        {weldersList.map((w) => (
                          <option key={w._id} value={w._id}>
                            {w.name}
                          </option>
                        ))}
                      </select>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={advSearch}
                          onChange={(e) => setAdvSearch(e.target.value)}
                          placeholder="Search notes, welder, date..."
                          className="pl-8 pr-3 py-1.5 w-52 sm:w-64 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-700"
                        />
                      </div>

                      {(advWelderFilter || advSearch || advStatusFilter !== 'all' || advTypeFilter !== 'all' || advScope !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdvWelderFilter('');
                            setAdvSearch('');
                            setAdvStatusFilter('all');
                            setAdvTypeFilter('all');
                            setAdvScope('all');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden divide-x divide-slate-300 text-xs font-bold">
                        {[
                          { id: 'all', label: 'All Types' },
                          { id: 'daily_advance', label: 'Daily / Weekly' },
                          { id: 'big_advance', label: 'Big Adv' }
                        ].map((tp) => (
                          <button
                            key={tp.id}
                            type="button"
                            onClick={() => setAdvTypeFilter(tp.id)}
                            className={`px-2.5 py-1.5 cursor-pointer transition ${
                              advTypeFilter === tp.id
                                ? 'bg-slate-900 text-white'
                                : 'bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {tp.label}
                          </button>
                        ))}
                      </div>

                      <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden divide-x divide-slate-300 text-xs font-bold">
                        {[
                          { id: 'all', label: 'All' },
                          { id: 'pending', label: 'Pending' },
                          { id: 'paid', label: 'Paid' }
                        ].map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setAdvStatusFilter(st.id)}
                            className={`px-3 py-1.5 cursor-pointer transition ${
                              advStatusFilter === st.id
                                ? 'bg-slate-900 text-white'
                                : 'bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Welder-Wise Total Advance Summary (Click any welder to filter!) */}
                {advancesSummary.byWelder?.length > 0 && !advWelderFilter && (
                  <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
                    <div className="px-4 py-2 bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider flex items-center justify-between">
                      <span>Welder-Wise Total Advances (Click a welder to view their full history)</span>
                      <span className="tabular-nums">{advancesSummary.byWelder.length} Welders</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 divide-x divide-y divide-slate-200">
                      {advancesSummary.byWelder.map((bw) => (
                        <button
                          key={bw.welderId}
                          type="button"
                          onClick={() => setAdvWelderFilter(bw.welderId)}
                          className="p-3 text-left hover:bg-slate-50 transition cursor-pointer"
                        >
                          <div className="text-xs font-bold text-slate-900 truncate">{bw.name}</div>
                          <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                            {formatINR(bw.totalAmount)}
                          </div>
                          <div className="text-[10px] font-semibold text-slate-600 mt-0.5 tabular-nums space-y-0.5">
                            <div>Daily: {formatINR(bw.dailyTotal ?? bw.totalAmount)}</div>
                            {bw.bigTotal > 0 && (
                              <div className="text-rose-700 font-bold">Big Adv: {formatINR(bw.bigTotal)}</div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Enterprise Advances Register Table */}
                <div className="bg-white border border-slate-300 rounded-xl shadow-xs overflow-hidden">
                  {loadingAdvances ? (
                    <div className="p-12 flex items-center justify-center gap-2 text-slate-800 font-semibold">
                      <Loader2 className="w-5 h-5 animate-spin" /> Loading advances...
                    </div>
                  ) : filteredAdvances.length === 0 ? (
                    <div className="p-10 text-center text-sm font-semibold text-slate-700">
                      No advance entries found for the selected filters.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse min-w-[820px]">
                        <thead>
                          <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider">
                            <th className="py-3 px-2.5 text-center w-10 border-r border-slate-700">#</th>
                            <th className="py-3 px-3 w-[110px] border-r border-slate-700">Date</th>
                            <th className="py-3 px-3.5 min-w-[140px] border-r border-slate-700">Welder</th>
                            <th className="py-3 px-2.5 text-center w-[95px] border-r border-slate-700">Type</th>
                            <th className="py-3 px-3 text-right w-[110px] border-r border-slate-700">Amount</th>
                            <th className="py-3 px-2.5 text-center w-[75px] border-r border-slate-700">Mode</th>
                            <th className="py-3 px-3.5 border-r border-slate-700">Notes / Remark</th>
                            <th className="py-3 px-3 text-center w-[115px] border-r border-slate-700">Status</th>
                            <th className="py-3 px-3 text-center w-[95px]">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredAdvances.map((a, idx) => (
                            <tr key={a._id} className="hover:bg-slate-50 transition-colors">
                              <td className="py-2.5 px-2 text-center font-bold text-slate-600 border-r border-slate-200 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-900 border-r border-slate-200 tabular-nums whitespace-nowrap">
                                {a.date}
                              </td>
                              <td className="py-2.5 px-3.5 font-bold text-slate-900 border-r border-slate-200">
                                {a.welderId?.name || 'Welder'}
                              </td>
                              <td className="py-2.5 px-2 text-center border-r border-slate-200">
                                {a.entryType === 'big_advance' || a.entryType === 'opening_balance' ? (
                                  <span className="inline-block px-2 py-0.5 rounded bg-rose-50 border border-rose-300 text-[10px] font-bold text-rose-800">
                                    Big Adv
                                  </span>
                                ) : (
                                  <span className="inline-block px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-[10px] font-bold text-amber-800">
                                    Daily
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold text-slate-900 border-r border-slate-200 tabular-nums">
                                {formatINR(a.amount)}
                              </td>
                              <td className="py-2.5 px-2.5 text-center font-semibold text-slate-800 border-r border-slate-200">
                                {a.paymentMode}
                              </td>
                              <td className="py-2.5 px-3.5 text-slate-800 border-r border-slate-200">
                                {a.notes || '—'}
                              </td>
                              <td className="py-2.5 px-2.5 text-center border-r border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => handleToggleAdvancePaid(a)}
                                  title="Click to toggle Paid / Pending"
                                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded border transition cursor-pointer ${
                                    a.isDeducted
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                      : 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                                  }`}
                                >
                                  {a.isDeducted ? 'Paid ✓' : 'Pending'}
                                </button>
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditAdvanceModal(a)}
                                    className="p-1.5 rounded border border-slate-300 bg-white hover:bg-amber-50 hover:border-amber-400 text-slate-800 cursor-pointer"
                                    title="Edit advance"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAdvance(a._id)}
                                    className="p-1.5 rounded border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-400 text-rose-700 cursor-pointer"
                                    title="Delete advance"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-100 border-t-2 border-slate-400 font-extrabold text-slate-900">
                            <td colSpan={4} className="py-3 px-3.5 text-right uppercase text-[11px] tracking-wider border-r border-slate-300">
                              Total ({filteredAdvances.length} Entries)
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums border-r border-slate-300">
                              {formatINR(shownTotal)}
                            </td>
                            <td colSpan={4} className="py-3 px-3.5 text-[11px] font-bold text-slate-800 tabular-nums">
                              Daily: <span className="text-amber-800">{formatINR(shownDaily)}</span>
                              {'  ·  '}
                              Big Adv: <span className="text-slate-900">{formatINR(shownBig)}</span>
                              {'  ·  '}
                              Pending: <span className="text-rose-700">{formatINR(shownPending)}</span>
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* TAB 4: WELDERS LIST */}
      {activeTab === 'welders' && (
        <div className="bg-white border border-slate-300 rounded-lg overflow-hidden">
          {loadingWelders ? (
            <div className="p-12 flex items-center justify-center gap-2 text-slate-800 font-semibold">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading welders...
            </div>
          ) : weldersList.length === 0 ? (
            <div className="p-10 text-center text-sm font-semibold text-slate-700">No welders added yet.</div>
          ) : (
            <>
              {/* Mobile Welders Cards */}
              <div className="md:hidden divide-y divide-slate-200">
                {weldersList.map((w) => (
                  <div key={w._id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 truncate">{w.name}</div>
                        <div className="text-xs font-semibold text-slate-700 tabular-nums mt-0.5">
                          Wage: {formatINR(w.defaultDailyWage)}/day · {w.loginId || w.phone || 'No phone'}
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                        w.isActive ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-600 border-slate-300'
                      }`}>
                        {w.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`font-bold px-2 py-0.5 rounded border ${
                        w.hasPassword ? 'bg-blue-50 text-blue-800 border-blue-300' : 'bg-slate-50 text-slate-600 border-slate-300'
                      }`}>
                        {w.hasPassword ? 'Portal Login Ready' : 'No Password'}
                      </span>
                      {w.notes && <span className="text-slate-600 truncate">{w.notes}</span>}
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        onClick={() => openLoginModal(w)}
                        className="py-2 rounded border border-blue-300 bg-blue-50 text-blue-800 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" /> {w.hasPassword ? 'Reset' : 'Login'}
                      </button>
                      <button
                        onClick={() => openEditWelder(w)}
                        className="py-2 rounded border border-slate-300 bg-white text-slate-900 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        onClick={() => handleToggleWelderActive(w)}
                        className={`py-2 rounded text-[11px] font-bold border cursor-pointer ${
                          w.isActive ? 'border-rose-300 text-rose-700 bg-white' : 'border-emerald-300 text-emerald-800 bg-white'
                        }`}
                      >
                        {w.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Enterprise Welders Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider">
                      <th className="py-3 px-3 text-center w-10 border-r border-slate-700">#</th>
                      <th className="py-3 px-3.5 border-r border-slate-700">Welder Name</th>
                      <th className="py-3 px-3.5 border-r border-slate-700">Phone / Login ID</th>
                      <th className="py-3 px-3 text-center border-r border-slate-700">Portal Access</th>
                      <th className="py-3 px-3 text-right border-r border-slate-700">Daily Wage</th>
                      <th className="py-3 px-3.5 border-r border-slate-700">Notes</th>
                      <th className="py-3 px-3 text-center border-r border-slate-700">Status</th>
                      <th className="py-3 px-3.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {weldersList.map((w, idx) => (
                      <tr key={w._id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-2 text-center font-bold text-slate-600 border-r border-slate-200 tabular-nums">{idx + 1}</td>
                        <td className="py-2.5 px-3.5 text-[13px] font-bold text-slate-900 border-r border-slate-200">{w.name}</td>
                        <td className="py-2.5 px-3.5 font-semibold text-slate-800 border-r border-slate-200 tabular-nums">{w.loginId || w.phone || '—'}</td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-200">
                          <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${
                            w.hasPassword
                              ? 'bg-blue-50 text-blue-800 border-blue-300'
                              : 'bg-slate-50 text-slate-600 border-slate-300'
                          }`}>
                            {w.hasPassword ? 'Login Ready' : 'No Password'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-slate-900 border-r border-slate-200 tabular-nums">
                          {formatINR(w.defaultDailyWage)}
                        </td>
                        <td className="py-2.5 px-3.5 text-slate-700 border-r border-slate-200">{w.notes || '—'}</td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-200">
                          <span className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded border ${
                            w.isActive ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}>
                            {w.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => openLoginModal(w)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-bold cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3" /> {w.hasPassword ? 'Reset Login' : 'Set Login'}
                            </button>
                            <button
                              onClick={() => openEditWelder(w)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-[11px] font-bold cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" /> Edit
                            </button>
                            <button
                              onClick={() => handleToggleWelderActive(w)}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                                w.isActive ? 'border-rose-300 text-rose-700 bg-white hover:bg-rose-50' : 'border-emerald-300 text-emerald-800 bg-white hover:bg-emerald-50'
                              }`}
                            >
                              {w.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* MODAL: Add / Edit Welder */}
      {welderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveWelder} className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {welderModal.mode === 'edit' ? 'Edit Welder' : 'Add New Welder'}
              </h3>
              <button type="button" onClick={() => setWelderModal(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Welder Name *</label>
                <input
                  type="text"
                  required
                  value={welderForm.name}
                  onChange={(e) => setWelderForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Murugan"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={welderForm.phone}
                  onChange={(e) => setWelderForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Daily Wage (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={welderForm.defaultDailyWage}
                  onChange={(e) => setWelderForm((p) => ({ ...p, defaultDailyWage: e.target.value }))}
                  placeholder="e.g. 700"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={welderForm.notes}
                  onChange={(e) => setWelderForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="e.g. Arc / TIG welder"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setWelderModal(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold">
                Cancel
              </button>
              <button type="submit" disabled={savingWelder} className="px-4 py-2 rounded-xl bg-[#DC2C2B] text-white text-sm font-semibold inline-flex items-center gap-1.5">
                {savingWelder && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Welder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Record Advance */}
      {advanceModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveAdvance} className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingAdvanceId ? 'Edit Welder Advance' : 'Record Welder Advance'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingAdvanceId
                    ? 'Update amount, date, payment mode, status or note.'
                    : 'Save money given to a welder. Mark it Paid or Not Paid anytime.'}
                </p>
              </div>
              <button type="button" onClick={() => { setAdvanceModal(false); setEditingAdvanceId(null); }} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">1. Select Welder *</label>
                <select
                  required
                  value={advanceForm.welderId}
                  onChange={(e) => setAdvanceForm((p) => ({ ...p, welderId: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                >
                  <option value="">-- Choose Welder --</option>
                  {allWeldersForDropdown.map((w) => (
                    <option key={w._id} value={w._id}>{w.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">2. Date *</label>
                  <input
                    type="date"
                    required
                    value={advanceForm.date}
                    onChange={(e) => setAdvanceForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">3. Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={advanceForm.amount}
                    onChange={(e) => setAdvanceForm((p) => ({ ...p, amount: e.target.value }))}
                    placeholder="Enter amount"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-900"
                  />
                </div>
              </div>

              {/* Quick Amount Buttons */}
              <div className="flex flex-wrap gap-1.5">
                {[200, 500, 1000, 2000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAdvanceForm((p) => ({ ...p, amount: String(amt) }))}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      String(advanceForm.amount) === String(amt)
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    ₹{amt.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">4. How Paid?</label>
                <div className="grid grid-cols-3 gap-2">
                  {['Cash', 'UPI', 'Bank'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setAdvanceForm((p) => ({ ...p, paymentMode: mode }))}
                      className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        advanceForm.paymentMode === mode
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Advance Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdvanceForm((p) => ({ ...p, entryType: 'daily_advance' }))}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      advanceForm.entryType !== 'big_advance' && advanceForm.entryType !== 'opening_balance'
                        ? 'bg-amber-100 text-amber-900 border-amber-500'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Daily / Weekly (Deduct Sat)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdvanceForm((p) => ({ ...p, entryType: 'big_advance' }))}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      advanceForm.entryType === 'big_advance' || advanceForm.entryType === 'opening_balance'
                        ? 'bg-rose-100 text-rose-900 border-rose-500'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Big Advance Ledger
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">5. Payment Status</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdvanceForm((p) => ({ ...p, isDeducted: false }))}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      !advanceForm.isDeducted
                        ? 'bg-amber-100 text-amber-900 border-amber-400'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Not Paid Yet
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdvanceForm((p) => ({ ...p, isDeducted: true }))}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      advanceForm.isDeducted
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Already Paid ✓
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Reason (Optional)</label>
                <input
                  type="text"
                  value={advanceForm.notes}
                  onChange={(e) => setAdvanceForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="e.g. Medical, fuel, personal..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setAdvanceModal(false); setEditingAdvanceId(null); }} className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold">
                Cancel
              </button>
              <button type="submit" disabled={savingAdvance} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold inline-flex items-center gap-1.5">
                {savingAdvance && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingAdvanceId ? 'Update Advance' : 'Save Advance'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Mark Weekly Paid */}
      {payModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Confirm Saturday Payout</h3>
            <p className="text-sm text-slate-600">
              Mark <strong>{payModal.label}</strong> as Paid for week ending <strong>{weekEnd}</strong>?<br />
              Net Payable: <strong className="text-emerald-700">{formatINR(payModal.amount)}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
              <select
                value={payMode}
                onChange={(e) => {
                  setPayMode(e.target.value);
                  if (e.target.value === 'Cash') {
                    setPayProofFile(null);
                    setPayRef('');
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank">Bank Transfer</option>
              </select>
            </div>

            {(payMode === 'UPI' || payMode === 'Bank') && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Payment Proof Screenshot / Receipt <span className="text-rose-600">* (Mandatory)</span>
                  </label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-2 border-dashed border-slate-300 hover:border-slate-500 bg-white cursor-pointer text-xs font-semibold text-slate-700">
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span className="truncate">
                      {payProofFile ? payProofFile.name : `Upload ${payMode} Proof (Image / PDF)`}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => setPayProofFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">UTR / Reference No (Optional)</label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. 435612345678"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setPayModal(null);
                  setPayProofFile(null);
                  setPayRef('');
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmPaid}
                disabled={markingPaid || ((payMode === 'UPI' || payMode === 'Bank') && !payProofFile)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                {markingPaid && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm Paid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Download PDF Report (Week / Custom Range / Full Report) */}
      {reportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setReportModal(false)}>
          <div className="bg-white rounded-xl border border-slate-300 w-full max-w-md overflow-hidden shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Download Payout Report (PDF)</h3>
                <p className="text-[11px] text-slate-600">Professional letterhead PDF with SM Groups &amp; Sri Tech logos</p>
              </div>
              <button type="button" onClick={() => setReportModal(false)} className="p-1 rounded hover:bg-slate-200 text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Option 1: Current Week */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-300 bg-white">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">Current Selected Week</p>
                  <p className="text-[11px] text-slate-600 truncate">
                    {weeklyData ? `${formatShortDate(weeklyData.weekStart)} – ${formatShortDate(weeklyData.weekEnd)}` : weekEnd}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(downloadingPdf)}
                  onClick={() => handleDownloadPdf('week')}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {downloadingPdf === 'week' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Download
                </button>
              </div>

              {/* Option 2: Month-Wise Report */}
              <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Month-Wise Report</p>
                    <p className="text-[11px] text-slate-700">Full month attendance &amp; advances statement</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="month"
                    value={reportMonth}
                    onChange={(e) => setReportMonth(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={Boolean(downloadingPdf) || !reportMonth}
                    onClick={() => handleDownloadPdf('month')}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {downloadingPdf === 'month' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    Download Month
                  </button>
                </div>
              </div>

              {/* Option 3: Custom From - To Date Range */}
              <div className="p-3 rounded-lg border border-slate-300 bg-white space-y-2.5">
                <p className="text-xs font-bold text-slate-900">Custom Date Range</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 uppercase mb-1">From Date</label>
                    <input
                      type="date"
                      value={reportFrom}
                      onChange={(e) => setReportFrom(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 uppercase mb-1">To Date</label>
                    <input
                      type="date"
                      value={reportTo}
                      onChange={(e) => setReportTo(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(downloadingPdf) || !reportFrom || !reportTo}
                  onClick={() => handleDownloadPdf('range')}
                  className="w-full py-2 rounded-lg border border-slate-900 bg-white hover:bg-slate-900 hover:text-white disabled:opacity-50 text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {downloadingPdf === 'range' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Download Date Range PDF
                </button>
              </div>

              {/* Option 3: Full Report (All Time) */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-300 bg-slate-50">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">Full Report (All Time)</p>
                  <p className="text-[11px] text-slate-600">First recorded date to today</p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(downloadingPdf)}
                  onClick={() => handleDownloadPdf('full')}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {downloadingPdf === 'full' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Full PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Set / Reset Welder Login */}
      {loginModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveLogin} className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Welder Portal Login</h3>
              <button type="button" onClick={() => setLoginModal(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Set phone login for <strong>{loginModal.name}</strong>. Portal URL: <strong className="text-blue-700">/welder</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number (Login ID)</label>
              <input
                type="tel"
                value={loginForm.phone}
                onChange={(e) => setLoginForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="10-digit phone number"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {loginModal.hasPassword ? 'New Password (leave blank to keep current)' : 'Password (min 4 chars)'}
              </label>
              <input
                type="text"
                value={loginForm.password}
                onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
                placeholder={loginModal.hasPassword ? 'Enter new password to reset' : 'e.g. 1234'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLoginModal(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold">
                Cancel
              </button>
              <button type="submit" disabled={savingLogin} className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5">
                {savingLogin && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Login
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Photo Preview */}
      {previewPhoto && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4" onClick={() => setPreviewPhoto(null)}>
          <div className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <h4 className="font-bold text-slate-900 text-sm">{previewPhoto.title}</h4>
              <button onClick={() => setPreviewPhoto(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-900 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img src={previewPhoto.url} alt={previewPhoto.title} className="max-h-[75vh] w-auto object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WeldersAttendancePage;
