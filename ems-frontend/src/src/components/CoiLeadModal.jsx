import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import API from '../services/api';
import { 
  X, 
  User, 
  Phone, 
  Mail, 
  MapPin, 
  GraduationCap, 
  CreditCard,
  DollarSign, 
  Calendar, 
  Clock, 
  MessageSquare, 
  Briefcase, 
  Sparkles,
  CheckCircle2, 
  Loader2 
} from 'lucide-react';

export const COI_LEAD_STATUSES = [
  'New Inquiry / Profile',
  'Screening / First Talk',
  'Interview Scheduled',
  'Demo Session',
  'Shortlisted',
  'Salary Negotiation',
  'Hired / Selected',
  'Completed / Handled',
  'On Hold',
  'Not Interested / Rejected'
];

export const COI_DOMAINS = [
  'Full Stack Python / Django',
  'Full Stack Java / Spring Boot',
  'MERN / React / Node.js',
  'Data Science & AI / ML',
  'Aptitude & Soft Skills',
  'Cloud Computing / AWS / DevOps',
  'Cyber Security / Ethical Hacking',
  'VLSI / Embedded Systems',
  'Mechanical / CAD / SolidWorks',
  'Civil / Structural Design',
  'Digital Marketing / SEO',
  'Corporate Communication',
  'Other Technical Domain'
];

export const COI_LEAD_TYPES = [
  'Trainer Hiring',
  'College Training Lead',
  'Corporate Training',
  'Internship Coordination',
  'Workshop / Guest Lecture',
  'Other'
];

export const SALARY_TYPES = [
  'Monthly',
  'Per Day',
  'Per Hour',
  'Per Batch / Session',
  'Negotiable'
];

const CoiLeadModal = ({
  isOpen,
  onClose,
  onSaved,
  lead = null,
  currentUser = null
}) => {
  const isEdit = Boolean(lead?._id);

  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);

  // Form State
  const [trainerName, setTrainerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [company, setCompany] = useState('The SM Groups');
  const [trainerCategory, setTrainerCategory] = useState('New Trainer');
  const [domain, setDomain] = useState('');
  const [aadharNumber, setAadharNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [tretQualified, setTretQualified] = useState('Not Qualified');
  const [leadType, setLeadType] = useState('Trainer Hiring');
  const [experienceYears, setExperienceYears] = useState('');
  const [salaryAmount, setSalaryAmount] = useState('');
  const [salaryType, setSalaryType] = useState('Monthly');
  const [salaryRemarks, setSalaryRemarks] = useState('');
  const [status, setStatus] = useState('Screening / First Talk');
  const [assignedTo, setAssignedTo] = useState('');
  const [initialContactDate, setInitialContactDate] = useState('');
  const [initialContactTime, setInitialContactTime] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [remarks, setRemarks] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Helper to find employee match for currentUser
  const getMyEmployeeMatch = (empList = employees) => {
    if (!currentUser || currentUser.role === 'admin') return null;
    return empList.find(e =>
      (currentUser._id && e._id === currentUser._id) ||
      (currentUser.id && e._id === currentUser.id) ||
      (currentUser.employeeId && e.employeeId === currentUser.employeeId) ||
      (currentUser.name && e.name?.toLowerCase() === currentUser.name?.toLowerCase())
    ) || null;
  };

  // Fetch employees for Assigned Person dropdown
  useEffect(() => {
    if (isOpen) {
      setLoadingEmployees(true);
      API.get('/coi-leads/employees')
        .then(res => {
          const list = res.data || [];
          setEmployees(list);
          // If adding new lead, auto-assign to current employee
          if (!lead) {
            const myEmp = getMyEmployeeMatch(list);
            if (myEmp) {
              setAssignedTo(myEmp._id);
            }
          }
        })
        .catch(err => console.error('Failed to load employees for assignment:', err))
        .finally(() => setLoadingEmployees(false));
    }
  }, [isOpen]);

  // Initialize or populate form
  useEffect(() => {
    if (!isOpen) return;

    if (lead) {
      setTrainerName(lead.trainerName || '');
      setPhoneNumber(lead.phoneNumber || '');
      setEmail(lead.email || '');
      setLocation(lead.location || '');
      setCompany(lead.company || 'The SM Groups');
      setTrainerCategory(lead.trainerCategory || 'New Trainer');
      setDomain(lead.domain || '');
      setAadharNumber(lead.aadharNumber || '');
      setPanNumber(lead.panNumber || '');
      setTretQualified(lead.tretQualified || 'Not Qualified');
      setLeadType(lead.leadType || 'Trainer Hiring');
      setExperienceYears(lead.experienceYears || '');
      setSalaryAmount(lead.salaryAmount ? String(lead.salaryAmount) : '');
      setSalaryType(lead.salaryType || 'Monthly');
      setSalaryRemarks(lead.salaryRemarks || '');
      setStatus(lead.status || 'Screening / First Talk');
      setAssignedTo(lead.assignedTo?._id || lead.assignedTo || '');

      if (lead.initialContactDate) {
        const d = new Date(lead.initialContactDate);
        setInitialContactDate(d.toISOString().split('T')[0]);
        setInitialContactTime(d.toTimeString().slice(0, 5));
      } else {
        const now = new Date();
        setInitialContactDate(now.toISOString().split('T')[0]);
        setInitialContactTime(now.toTimeString().slice(0, 5));
      }

      setNextFollowUpDate(
        lead.nextFollowUpDate
          ? new Date(lead.nextFollowUpDate).toISOString().split('T')[0]
          : ''
      );
      setRemarks(lead.remarks || '');
    } else {
      // New lead defaults
      const now = new Date();
      setTrainerName('');
      setPhoneNumber('');
      setEmail('');
      setLocation('');
      setCompany('The SM Groups');
      setTrainerCategory('New Trainer');
      setDomain('');
      setAadharNumber('');
      setPanNumber('');
      setTretQualified('Not Qualified');
      setLeadType('Trainer Hiring');
      setExperienceYears('');
      setSalaryAmount('');
      setSalaryType('Monthly');
      setSalaryRemarks('');
      setStatus('Screening / First Talk');

      const myEmp = getMyEmployeeMatch(employees);
      setAssignedTo(myEmp ? myEmp._id : (currentUser?.role !== 'admin' ? (currentUser?._id || currentUser?.id || '') : ''));

      setInitialContactDate(now.toISOString().split('T')[0]);
      setInitialContactTime(now.toTimeString().slice(0, 5));
      setNextFollowUpDate('');
      setRemarks('');
    }
    setError(null);
  }, [isOpen, lead, currentUser]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!trainerName.trim()) {
      setError('Trainer / Candidate name is required.');
      return;
    }
    if (!phoneNumber.trim()) {
      setError('Trainer phone number is required.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      // Combine date and time for initial contact
      let contactTimestamp = new Date();
      if (initialContactDate) {
        const [year, month, day] = initialContactDate.split('-').map(Number);
        const [hours, minutes] = initialContactTime ? initialContactTime.split(':').map(Number) : [10, 0];
        contactTimestamp = new Date(year, month - 1, day, hours, minutes);
      }

      const assignedEmp = employees.find(emp => emp._id === assignedTo);
      let finalAssignedId = assignedTo || null;
      let finalAssignedName = assignedEmp ? assignedEmp.name : '';
      let finalAssignedStaffId = assignedEmp ? assignedEmp.employeeId : '';

      if (!finalAssignedId && currentUser && currentUser.role !== 'admin') {
        const myMatch = getMyEmployeeMatch(employees);
        finalAssignedId = myMatch ? myMatch._id : (currentUser._id || currentUser.id || null);
        finalAssignedName = myMatch ? myMatch.name : (currentUser.name || '');
        finalAssignedStaffId = myMatch ? myMatch.employeeId : (currentUser.employeeId || '');
      }

      const payload = {
        trainerName: trainerName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim(),
        location: location.trim(),
        company,
        trainerCategory,
        tretQualified,
        domain: '',
        aadharNumber: aadharNumber.trim(),
        panNumber: panNumber.trim().toUpperCase(),
        leadType,
        experienceYears: experienceYears.trim(),
        salaryAmount: salaryAmount ? Number(salaryAmount) : 0,
        salaryType,
        salaryRemarks: salaryRemarks.trim(),
        status,
        assignedTo: finalAssignedId,
        assignedPersonName: finalAssignedName,
        assignedPersonStaffId: finalAssignedStaffId,
        initialContactDate: contactTimestamp,
        nextFollowUpDate: nextFollowUpDate || null,
        remarks: remarks.trim()
      };

      let res;
      if (isEdit) {
        res = await API.put(`/coi-leads/${lead._id}`, payload);
      } else {
        res = await API.post('/coi-leads', payload);
      }

      if (onSaved) {
        onSaved(res.data.lead, isEdit ? 'updated' : 'created');
      }
      onClose();
    } catch (err) {
      console.error('Save COI Trainer Lead Error:', err);
      setError(err.response?.data?.message || 'Failed to save trainer lead record.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto animate-fade-in">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-4xl lg:max-w-5xl my-auto overflow-hidden transition-all text-left flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 text-[#DC2C2B] flex items-center justify-center font-bold text-lg shadow-2xs">
              <GraduationCap className="w-5 h-5 text-[#DC2C2B]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                {isEdit ? 'Edit Trainer / Candidate Lead' : 'Register New Trainer Lead'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                COI Center of Information • Trainer Hiring & Discussion Management
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
              <X className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Row 1: Candidate Basic Info (Trainer Name, Phone, Email) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Trainer / Candidate Name <span className="text-[#DC2C2B]">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="e.g. Arun Kumar, Dr. Priya Shankar"
                  value={trainerName}
                  onChange={(e) => setTrainerName(e.target.value)}
                  className="input-saas w-full pl-9 text-xs sm:text-sm py-2"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Contact Phone Number <span className="text-[#DC2C2B]">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="input-saas w-full pl-9 text-xs sm:text-sm py-2 font-mono font-medium"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Email Address <span className="text-[11px] font-normal text-slate-400">(Optional)</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  placeholder="e.g. trainer@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-saas w-full pl-9 text-xs sm:text-sm py-2"
                />
              </div>
            </div>
          </div>

          {/* Row 2: Target Company, Trainer Category & TRET Qualified */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Target Company <span className="text-[#DC2C2B]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCompany('The SM Groups')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    company === 'The SM Groups'
                      ? 'bg-red-50 border-[#DC2C2B] text-[#DC2C2B] shadow-2xs ring-1 ring-[#DC2C2B]/30'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  The SM Groups
                </button>
                <button
                  type="button"
                  onClick={() => setCompany('Chemy Reach Pvt Ltd')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    company === 'Chemy Reach Pvt Ltd'
                      ? 'bg-blue-50 border-blue-600 text-blue-700 shadow-2xs ring-1 ring-blue-600/30'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Chemy Reach
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Trainer Category <span className="text-[#DC2C2B]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTrainerCategory('New Trainer')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    trainerCategory === 'New Trainer'
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-800 shadow-2xs ring-1 ring-emerald-600/30 font-extrabold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  🌱 New Trainer
                </button>
                <button
                  type="button"
                  onClick={() => setTrainerCategory('Old Trainer')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    trainerCategory === 'Old Trainer'
                      ? 'bg-purple-50 border-purple-600 text-purple-800 shadow-2xs ring-1 ring-purple-600/30 font-extrabold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  ⭐ Old Trainer
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                TRET Qualified? <span className="text-[#DC2C2B]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTretQualified('Qualified')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    tretQualified === 'Qualified'
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-800 shadow-2xs ring-1 ring-emerald-600/30 font-extrabold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  ✅ Qualified
                </button>
                <button
                  type="button"
                  onClick={() => setTretQualified('Not Qualified')}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                    tretQualified === 'Not Qualified'
                      ? 'bg-rose-50 border-rose-500 text-rose-700 shadow-2xs ring-1 ring-rose-500/30 font-extrabold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  ❌ Not Qualified
                </button>
              </div>
            </div>
          </div>

          {/* Row 3: Aadhar Number, PAN Number & Lead Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Aadhar Card Number <span className="text-[11px] font-normal text-slate-400">(Optional)</span>
              </label>
              <div className="relative">
                <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  maxLength={14}
                  placeholder="e.g. 1234 5678 9012"
                  value={aadharNumber}
                  onChange={(e) => setAadharNumber(e.target.value)}
                  className="input-saas w-full pl-9 text-xs sm:text-sm py-2 font-mono font-medium text-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                PAN Card Number <span className="text-[11px] font-normal text-slate-400">(Optional)</span>
              </label>
              <div className="relative">
                <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  maxLength={10}
                  placeholder="e.g. ABCDE1234F"
                  value={panNumber}
                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                  className="input-saas w-full pl-9 text-xs sm:text-sm py-2 font-mono font-bold uppercase text-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Lead Type
              </label>
              <div className="relative">
                <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="e.g. Trainer Hiring, College Training..."
                  value={leadType}
                  onChange={(e) => setLeadType(e.target.value)}
                  className="input-saas w-full pl-9 text-xs sm:text-sm py-2 font-medium text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Row 3: Assigned Person (Who Spoke to Trainer) & Current Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Assigned Person (Who Spoke to Trainer)
                </label>
                {currentUser?.role !== 'admin' && (
                  <span className="text-[10px] text-emerald-800 font-bold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                    Auto-assigned to you
                  </span>
                )}
              </div>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="input-saas w-full text-xs sm:text-sm py-2 font-semibold text-slate-800 cursor-pointer"
              >
                {currentUser?.role !== 'admin' && (
                  <option value={getMyEmployeeMatch(employees)?._id || currentUser?._id || currentUser?.id}>
                    👤 Assigned to Me ({currentUser?.name || 'Current User'} - {currentUser?.employeeId || 'COI Team'})
                  </option>
                )}
                <option value="">{currentUser?.role !== 'admin' ? '-- Or Select Another Coordinator --' : '-- Select COI / Staff Coordinator --'}</option>
                {employees.map(emp => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name} ({emp.employeeId}) {emp.department ? `— ${emp.department}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Hiring / Discussion Status
              </label>
              <div className="relative">
                <Sparkles className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="e.g. Screening, Interview, Selected, In Talk..."
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="input-saas w-full pl-9 text-xs sm:text-sm py-2 font-semibold text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Row 4: Initial Talk Date & Time Stamp */}
          <div className="p-3.5 bg-slate-50 border border-slate-200/90 rounded-xl space-y-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-600" />
              <span className="text-xs font-bold text-slate-800">
                Initial Call / First Discussion Timestamp
              </span>
              <span className="text-[10px] text-slate-500 ml-auto">
                Exact time when COI first spoke to this trainer
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Contact Date
                </label>
                <input
                  type="date"
                  value={initialContactDate}
                  onChange={(e) => setInitialContactDate(e.target.value)}
                  className="input-saas w-full text-xs py-1.5"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Exact Time
                  </label>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded font-bold border border-emerald-200">
                    Auto-captured
                  </span>
                </div>
                <input
                  type="time"
                  value={initialContactTime}
                  readOnly
                  disabled
                  className="input-saas w-full text-xs py-1.5 bg-slate-100 text-slate-600 font-mono font-bold cursor-not-allowed select-none"
                  title="Exact time is automatically captured by the system"
                />
              </div>
            </div>
          </div>

          {/* Row 5: Salary Amount & Remuneration Basis */}
          <div className="p-3.5 bg-emerald-50/50 border border-emerald-200/80 rounded-xl space-y-2">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-700" />
              <span className="text-xs font-bold text-emerald-950">
                Remuneration & Salary Details
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                  Salary / Fee Amount (₹)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 25000"
                  value={salaryAmount}
                  onChange={(e) => setSalaryAmount(e.target.value)}
                  className="input-saas w-full text-xs py-1.5 font-bold font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                  Payment Basis
                </label>
                <input
                  type="text"
                  placeholder="e.g. Monthly, Per Day, Per Hour, Negotiable"
                  value={salaryType}
                  onChange={(e) => setSalaryType(e.target.value)}
                  className="input-saas w-full text-xs py-1.5 font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                  Salary Discussion Notes
                </label>
                <input
                  type="text"
                  placeholder="e.g. Expected ₹30k, Negotiable"
                  value={salaryRemarks}
                  onChange={(e) => setSalaryRemarks(e.target.value)}
                  className="input-saas w-full text-xs py-1.5"
                />
              </div>
            </div>
          </div>

          {/* Row 6: Location & Next Follow-up Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Candidate Location / City
              </label>
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="e.g. Salem, Chennai"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="input-saas w-full pl-8 text-xs py-1.5"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Experience / Background
              </label>
              <input
                type="text"
                placeholder="e.g. 4 Years Corporate Trainer"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                className="input-saas w-full text-xs py-1.5"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Next Follow-up Date
              </label>
              <input
                type="date"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
                className="input-saas w-full text-xs py-1.5"
              />
            </div>
          </div>

          {/* Row 7: Discussion Remarks */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Discussion Remarks & Interview Feedback
            </label>
            <textarea
              rows={3}
              placeholder="Record candidate conversation notes (e.g. Discussed syllabus for FullStack batch. Available on weekends. Demo scheduled for Friday 11 AM)..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="input-saas w-full text-xs sm:text-sm py-2 resize-none"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="px-6 py-2 rounded-xl bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-bold shadow-sm shadow-[#DC2C2B]/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Trainer Lead...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{isEdit ? 'Update Lead' : 'Save Trainer Lead'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CoiLeadModal;
