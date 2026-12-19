import { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Coins, 
  ShieldAlert, 
  History, 
  Mail, 
  Receipt, 
  Download, 
  FileText, 
  Send, 
  CheckCircle2, 
  Clock, 
  Edit3, 
  Trash2, 
  ChevronDown, 
  Info,
  Building2,
  CreditCard,
  CalendarDays,
  Printer,
  Search,
  User,
  Check,
  X
} from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import LogoSpinner from '../../components/LogoSpinner';

const getCurrentMonthStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

// Staff Avatar with image support and reliable fallback
const StaffAvatar = ({ staff, size = "w-8 h-8", textSize = "text-xs" }) => {
  const [imgError, setImgError] = useState(false);
  
  const getAvatarUrl = (profilePic) => {
    if (!profilePic) return null;
    if (profilePic.startsWith('data:') || profilePic.startsWith('http://') || profilePic.startsWith('https://')) return profilePic;
    const backendUrl = import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5004';
    return `${backendUrl}${profilePic}`;
  };

  const avatarUrl = getAvatarUrl(staff?.profilePic);

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={staff?.name || 'Staff'}
        onError={() => setImgError(true)}
        className={`${size} rounded-full object-cover shrink-0 border border-slate-200 shadow-sm`}
      />
    );
  }

  const initial = (staff?.name?.trim()?.charAt(0) || 'U').toUpperCase();
  return (
    <div className={`${size} rounded-full bg-slate-800 text-white font-bold ${textSize} flex items-center justify-center shrink-0 shadow-sm`}>
      {initial}
    </div>
  );
};

const PayslipManagement = () => {
  const [staffList, setStaffList] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr());
  
  // Custom Staff Dropdown State
  const [isStaffDropdownOpen, setIsStaffDropdownOpen] = useState(false);
  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const staffDropdownRef = useRef(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (staffDropdownRef.current && !staffDropdownRef.current.contains(event.target)) {
        setIsStaffDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Helper to determine if staff is relieved or inactive
  const isStaffInactiveOrRelieved = (staff) => {
    const s = staff?.status?.trim()?.toLowerCase();
    return s === 'relieved' || s === 'inactive';
  };

  // Sort staff members: Active first, Inactive & Relieved staff placed at the very last
  const sortedStaffList = useMemo(() => {
    if (!Array.isArray(staffList)) return [];
    return [...staffList].sort((a, b) => {
      const aIsInactive = isStaffInactiveOrRelieved(a) ? 1 : 0;
      const bIsInactive = isStaffInactiveOrRelieved(b) ? 1 : 0;
      if (aIsInactive !== bIsInactive) {
        return aIsInactive - bIsInactive; // 0 (Active) first, 1 (Inactive/Relieved) last
      }
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [staffList]);

  // Filter staff based on search query
  const filteredStaffList = useMemo(() => {
    if (!staffSearchQuery.trim()) return sortedStaffList;
    const q = staffSearchQuery.toLowerCase().trim();
    return sortedStaffList.filter(s =>
      (s.name && s.name.toLowerCase().includes(q)) ||
      (s.staffId && s.staffId.toLowerCase().includes(q)) ||
      (s.role && s.role.toLowerCase().includes(q)) ||
      (s.designation && s.designation.toLowerCase().includes(q)) ||
      (s.department && s.department.toLowerCase().includes(q))
    );
  }, [sortedStaffList, staffSearchQuery]);

  const selectedStaff = useMemo(() => {
    return staffList.find(s => s._id === selectedStaffId) || null;
  }, [staffList, selectedStaffId]);
  
  // Form fields
  const [basicSalary, setBasicSalary] = useState(0);
  const [lopDays, setLopDays] = useState(0);
  const [lopDeduction, setLopDeduction] = useState(0);
  const [allowances, setAllowances] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [deductions, setDeductions] = useState(0);
  const [netSalary, setNetSalary] = useState(0);
  const [daysInMonth, setDaysInMonth] = useState(30);

  // Metadata fields for Payslip Statement
  const [department, setDepartment] = useState('Operations');
  const [designation, setDesignation] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [hasSavedBank, setHasSavedBank] = useState(false);
  const [isEditingBank, setIsEditingBank] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [paymentMode, setPaymentMode] = useState('Bank Transfer');
  const [payDate, setPayDate] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  
  const [loading, setLoading] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(null); // 'draft' | 'publish' | 'publish_and_email'
  const [existingRecord, setExistingRecord] = useState(null);
  
  // History & Filter
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'published' | 'draft'
  const [actionLoadingId, setActionLoadingId] = useState(null);
  
  // Modal for detail view
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Fetch all staff on mount
  useEffect(() => {
    const fetchStaff = async () => {
      try {
        const res = await api.get('/staff/all');
        setStaffList(res.data);
      } catch (err) {
        toast.error('Failed to load staff list');
      }
    };
    fetchStaff();
    fetchHistory();
  }, []);

  // Fetch Payslip History
  const fetchHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await api.get('/payslips/history');
      const list = Array.isArray(res.data) 
        ? res.data 
        : (Array.isArray(res.data?.data) ? res.data.data : []);
      setHistory(list);
    } catch (err) {
      console.error('Failed to fetch history:', err);
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const getMonthName = (monthStr) => {
    if (!monthStr) return '';
    const [year, month] = monthStr.split('-');
    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun", 
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];
    return `${monthNames[parseInt(month, 10) - 1]} ${year}`;
  };

  const getFullMonthName = (monthStr) => {
    if (!monthStr) return '';
    const [year, month] = monthStr.split('-');
    const monthNames = [
      "January", "February", "March", "April", "May", "June", 
      "July", "August", "September", "October", "November", "December"
    ];
    return `${monthNames[parseInt(month, 10) - 1]} ${year}`;
  };

  const getTodayFormattedDate = () => {
    const now = new Date();
    const monthNames = [
      "January", "February", "March", "April", "May", "June", 
      "July", "August", "September", "October", "November", "December"
    ];
    return `${now.getDate()} ${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  };

  // Pre-calculate payroll details when staff & month are selected
  useEffect(() => {
    if (!selectedStaffId || !selectedMonth) {
      setBasicSalary(0);
      setLopDays(0);
      setLopDeduction(0);
      setAllowances(0);
      setBonus(0);
      setDeductions(0);
      setNetSalary(0);
      setExistingRecord(null);
      setDepartment('Operations');
      setDesignation('');
      setBankAccount('');
      setIfscCode('');
      setHasSavedBank(false);
      setIsEditingBank(false);
      setPayDate('');
      return;
    }

    const calculate = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/payslips/calculate?userId=${selectedStaffId}&month=${selectedMonth}`);
        const { 
          employee, 
          lopDays: calcLop, 
          lopDeduction: calcDeduct, 
          netSalary: calcNet, 
          daysInMonth: calcDays, 
          existingPayslip 
        } = res.data;
        
        setDaysInMonth(calcDays);

        // Auto compute default pay date (current date)
        const defaultPayDate = getTodayFormattedDate();

        const empBank = employee.bankAccount || '';
        const empIfsc = employee.ifscCode || '';
        const hasBank = Boolean(empBank || empIfsc);
        setHasSavedBank(hasBank);

        if (existingPayslip) {
          // If record exists (draft or published), pre-populate saved values
          setExistingRecord(existingPayslip);
          setBasicSalary(existingPayslip.basicSalary ?? employee.basicSalary ?? 0);
          setLopDays(existingPayslip.lopDays ?? calcLop ?? 0);
          setLopDeduction(existingPayslip.lopDeduction ?? calcDeduct ?? 0);
          setAllowances(existingPayslip.allowances ?? 0);
          setBonus(existingPayslip.bonus ?? 0);
          setDeductions(existingPayslip.deductions ?? 0);
          setNetSalary(existingPayslip.netSalary ?? calcNet ?? 0);
          setDepartment(existingPayslip.department || employee.department || 'Operations');
          setDesignation(existingPayslip.designation || employee.designation || employee.role?.toUpperCase() || 'Staff');
          setBankAccount(existingPayslip.bankAccount || empBank || '');
          setIfscCode(existingPayslip.ifscCode || empIfsc || '');
          setPaymentMode(existingPayslip.paymentMode || 'Bank Transfer');
          setPayDate(existingPayslip.payDate || defaultPayDate);
          setIsEditingBank(!hasBank);
          
          if (existingPayslip.status === 'draft') {
            toast('Draft found for this month. You can edit and publish.', { icon: '📝' });
          } else {
            toast('Payslip already published for this month.', { icon: 'ℹ️' });
          }
        } else {
          // New calculation
          setExistingRecord(null);
          setBasicSalary(employee.basicSalary || 0);
          setLopDays(calcLop || 0);
          setLopDeduction(calcDeduct || 0);
          setAllowances(0);
          setBonus(0);
          setDeductions(0);
          setNetSalary(calcNet || 0);
          setDepartment(employee.department || 'Operations');
          setDesignation(employee.designation || employee.role?.toUpperCase() || 'Staff');
          setBankAccount(empBank);
          setIfscCode(empIfsc);
          setIsEditingBank(!hasBank);
          setPaymentMode('Bank Transfer');
          setPayDate(defaultPayDate);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to calculate payslip details');
      } finally {
        setLoading(false);
      }
    };

    calculate();
  }, [selectedStaffId, selectedMonth]);

  // Handle direct save/update of Bank Account & IFSC to Staff Profile
  const handleSaveStaffBankDetails = async () => {
    if (!selectedStaffId) {
      toast.error('Please select a staff member first');
      return;
    }
    setSavingBank(true);
    try {
      await api.put(`/staff/${selectedStaffId}`, {
        bankAccount,
        ifscCode
      });
      setHasSavedBank(Boolean(bankAccount || ifscCode));
      setIsEditingBank(false);
      toast.success('Staff Bank Account & IFSC saved successfully!');
      // Update local staff list cache
      setStaffList(prev => prev.map(s => s._id === selectedStaffId ? { ...s, bankAccount, ifscCode } : s));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save staff bank details');
    } finally {
      setSavingBank(false);
    }
  };

  // Handle live recalculation in frontend
  const handleRecalculate = (updatedLopDays, updatedAllowances, updatedBonus, updatedDeductions, updatedBasicSalary, updatedLopDeduction) => {
    const sal = updatedBasicSalary !== undefined ? Number(updatedBasicSalary) : Number(basicSalary);
    const lDays = updatedLopDays !== undefined ? Number(updatedLopDays) : Number(lopDays);
    const allow = updatedAllowances !== undefined ? Number(updatedAllowances) : Number(allowances);
    const bon = updatedBonus !== undefined ? Number(updatedBonus) : Number(bonus);
    const deduct = updatedDeductions !== undefined ? Number(updatedDeductions) : Number(deductions);
    
    let calculatedLopDeduction = lopDeduction;
    if (updatedLopDeduction !== undefined) {
      calculatedLopDeduction = Number(updatedLopDeduction);
    } else if (updatedBasicSalary !== undefined || updatedLopDays !== undefined) {
      calculatedLopDeduction = daysInMonth > 0 ? Math.round(((sal / daysInMonth) * lDays) * 100) / 100 : 0;
    }
    
    const calculatedNetSalary = Math.max(0, Math.round((sal + allow + bon - deduct - calculatedLopDeduction) * 100) / 100);
    
    if (updatedBasicSalary !== undefined) setBasicSalary(updatedBasicSalary);
    if (updatedLopDays !== undefined) setLopDays(updatedLopDays);
    if (updatedLopDeduction !== undefined || updatedBasicSalary !== undefined || updatedLopDays !== undefined) {
      setLopDeduction(calculatedLopDeduction);
    }
    if (updatedAllowances !== undefined) setAllowances(updatedAllowances);
    if (updatedBonus !== undefined) setBonus(updatedBonus);
    if (updatedDeductions !== undefined) setDeductions(updatedDeductions);
    setNetSalary(calculatedNetSalary);
  };

  // Submit action: 'draft' | 'publish' | 'publish_and_email'
  const handleSubmitAction = async (actionType) => {
    if (!selectedStaffId) {
      toast.error('Please select an employee first');
      return;
    }
    if (!selectedMonth) {
      toast.error('Please choose the target month');
      return;
    }

    setSubmittingAction(actionType);
    try {
      const res = await api.post('/payslips/generate', {
        userId: selectedStaffId,
        month: selectedMonth,
        basicSalary,
        allowances,
        bonus,
        deductions,
        lopDays,
        lopDeduction,
        netSalary,
        department,
        designation,
        bankAccount,
        ifscCode,
        paymentMode,
        payDate,
        saveBankToProfile: true,
        action: actionType
      });

      if (actionType === 'draft') {
        toast.success(res.data.message || 'Saved as Draft (Admin Only)');
      } else if (actionType === 'publish') {
        toast.success(res.data.message || 'Published to Staff Dashboard');
      } else {
        if (res.data.emailSent) {
          toast.success(res.data.message || 'Generated, Published & Emailed!');
        } else {
          toast.success('Payslip published to staff dashboard!', { duration: 4000 });
          if (res.data.emailError) {
            toast.error(`Email delivery failed: ${res.data.emailError}`, { duration: 6000 });
          }
        }
      }
      
      // Reset form
      setSelectedStaffId('');
      setSelectedMonth('');
      setExistingRecord(null);
      fetchHistory();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Operation failed');
    } finally {
      setSubmittingAction(null);
    }
  };

  // Quick Publish from history table
  const handleQuickPublish = async (id, employeeName, month) => {
    setActionLoadingId(id);
    try {
      const res = await api.post(`/payslips/${id}/publish`);
      toast.success(res.data.message || `Published payslip for ${month} to staff dashboard!`);
      fetchHistory();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to publish draft');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Quick Send / Resend Email
  const handleSendEmail = async (id, staffEmail) => {
    if (!id || id === 'undefined') {
      toast.error('Please save or publish the payslip to the system first before sending an email.');
      return;
    }
    setActionLoadingId(id);
    try {
      const res = await api.post(`/payslips/${id}/send-email`);
      toast.success(res.data.message || `Email sent successfully to ${staffEmail || 'staff'}`);
      fetchHistory();
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to send email to ${staffEmail || 'staff'}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Load an existing record into the form for editing
  const handleEditRecord = (payslip) => {
    setSelectedStaffId(payslip.userId?._id || payslip.userId);
    setSelectedMonth(payslip.month);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getPayslipFilename = (payslip) => {
    const staffObj = typeof payslip?.userId === 'object' ? payslip.userId : null;
    const staffId = staffObj?.staffId || payslip?.staffId || '';
    const name = staffObj?.name || payslip?.employeeName || 'Staff';
    
    // Format Month & Year logically: e.g. "October_2026"
    const monthStr = payslip?.month || '';
    const [year, monthNum] = monthStr.split('-');
    const monthNames = [
      "January", "February", "March", "April", "May", "June", 
      "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNum ? (monthNames[parseInt(monthNum, 10) - 1] || monthNum) : '';
    
    const cleanId = (staffId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanName = (name || 'Staff').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanMonth = monthName ? `${monthName}_` : '';
    const cleanYear = year ? `${year}` : '';

    const idPrefix = cleanId ? `${cleanId}_` : '';
    return `${idPrefix}${cleanName}_Payslip_${cleanMonth}${cleanYear}.pdf`;
  };

  const handleSaveDraftFromModal = async () => {
    const staffIdToUse = selectedStaffId || selectedPayslip?.userId?._id || selectedPayslip?.userId;
    const monthToUse = selectedMonth || selectedPayslip?.month;

    if (!staffIdToUse) {
      toast.error('Please select an employee first');
      return null;
    }
    if (!monthToUse) {
      toast.error('Please choose the target month');
      return null;
    }

    setSubmittingAction('draft');
    try {
      const res = await api.post('/payslips/generate', {
        userId: staffIdToUse,
        month: monthToUse,
        basicSalary: Number(selectedPayslip?.basicSalary ?? basicSalary),
        allowances: Number(selectedPayslip?.allowances ?? allowances),
        bonus: Number(selectedPayslip?.bonus ?? bonus),
        deductions: Number(selectedPayslip?.deductions ?? deductions),
        lopDays: Number(selectedPayslip?.lopDays ?? lopDays),
        lopDeduction: Number(selectedPayslip?.lopDeduction ?? lopDeduction),
        netSalary: Number(selectedPayslip?.netSalary ?? netSalary),
        department: selectedPayslip?.department || department,
        designation: selectedPayslip?.designation || designation,
        bankAccount: selectedPayslip?.bankAccount || bankAccount,
        ifscCode: selectedPayslip?.ifscCode || ifscCode,
        paymentMode: selectedPayslip?.paymentMode || paymentMode,
        payDate: selectedPayslip?.payDate || payDate,
        saveBankToProfile: true,
        action: 'draft'
      });

      toast.success(res.data.message || 'Saved as Draft (Admin Only)');
      setExistingRecord(res.data.payslip);
      fetchHistory();
      return res.data.payslip;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save draft');
      return null;
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleDownloadPDF = async (payslip) => {
    let targetPayslip = payslip;
    if (!targetPayslip?._id || targetPayslip._id === 'undefined') {
      toast('Saving as draft to prepare PDF download...', { icon: '⏳' });
      const saved = await handleSaveDraftFromModal();
      if (!saved?._id) return;
      targetPayslip = {
        ...payslip,
        ...saved,
        _id: saved._id,
        userId: payslip.userId || saved.userId
      };
      setSelectedPayslip(targetPayslip);
    }

    try {
      const response = await api.get(`/payslips/${targetPayslip._id}/download`, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(blob);
      link.download = getPayslipFilename(targetPayslip);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('PDF Payslip downloaded successfully!');
    } catch (err) {
      toast.error('Failed to download PDF Payslip');
      console.error(err);
    }
  };

  const handlePrintDocument = (payslip) => {
    if (!payslip) return;
    const employeeName = payslip.userId?.name || 'Staff Member';
    const staffId = payslip.userId?.staffId || '-';
    const monthFormatted = getFullMonthName(payslip.month);
    const departmentName = payslip.department || 'Operations';
    const designationName = payslip.designation || payslip.userId?.role?.toUpperCase() || '-';
    const formattedPayDate = payslip.payDate 
      ? (new Date(payslip.payDate).toLocaleDateString('en-GB') !== 'Invalid Date' 
          ? new Date(payslip.payDate).toLocaleDateString('en-GB') 
          : payslip.payDate) 
      : 'End of Month';

    const origin = window.location.origin;

    const allowanceRow = Number(payslip.allowances || 0) > 0 ? `
      <tr>
        <td class="col-desc">Allowance</td>
        <td class="col-amt">₹${Number(payslip.allowances).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>` : '';

    const bonusRow = Number(payslip.bonus || 0) > 0 ? `
      <tr>
        <td class="col-desc">Performance Bonus</td>
        <td class="col-amt">₹${Number(payslip.bonus).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>` : '';

    const lopRow = (Number(payslip.lopDeduction || 0) > 0 || Number(payslip.lopDays || 0) > 0) ? `
      <tr>
        <td class="col-desc">LOP Deduction (${payslip.lopDays || 0} days)</td>
        <td class="col-amt">- ₹${Number(payslip.lopDeduction || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>` : '';

    const deductionsRow = Number(payslip.deductions || 0) > 0 ? `
      <tr>
        <td class="col-desc">Other Deductions</td>
        <td class="col-amt">- ₹${Number(payslip.deductions).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>` : '';

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${getPayslipFilename(payslip).replace(/\.pdf$/i, '')}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 210mm;
      height: 297mm;
      background-color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      -webkit-font-smoothing: antialiased;
    }
    .print-sheet {
      position: relative;
      width: 210mm;
      height: 297mm;
      max-width: 210mm;
      max-height: 297mm;
      padding: 44px 58px 36px 58px;
      overflow: hidden;
      background-color: #ffffff;
    }
    .bg-watermark {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: fill;
      z-index: 0;
      pointer-events: none;
    }
    .content-layer {
      position: relative;
      z-index: 10;
    }
    .logo-row {
      text-align: center;
      margin-bottom: 6px;
    }
    .logo-row img {
      height: 64px;
      max-width: 260px;
      object-fit: contain;
      display: inline-block;
    }
    .header-banner {
      display: table;
      width: 100%;
      margin-top: 10px;
    }
    .building-cell {
      display: table-cell;
      vertical-align: middle;
      width: 130px;
    }
    .building-cell img {
      height: 95px;
      width: auto;
      max-width: 125px;
      object-fit: contain;
      display: block;
    }
    .title-cell {
      display: table-cell;
      vertical-align: middle;
      padding-left: 20px;
    }
    .statement-title {
      font-size: 26px;
      font-weight: 900;
      color: #0B1528;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      margin: 0;
      font-family: inherit;
    }
    .divider-line {
      width: 100%;
      height: 1.5px;
      background-color: #94a3b8;
      margin-top: 10px;
      margin-bottom: 20px;
    }
    .info-list {
      margin-bottom: 22px;
      font-size: 13px;
    }
    .info-row {
      display: flex;
      align-items: center;
      margin-bottom: 8px;
    }
    .info-label {
      width: 140px;
      font-weight: 700;
      color: #0f172a;
      flex-shrink: 0;
    }
    .info-val {
      font-weight: 500;
      color: #1e293b;
    }
    .info-val-bold {
      font-weight: 800;
      color: #0f172a;
    }
    .table-section {
      margin-top: 20px;
      margin-bottom: 22px;
    }
    .section-title {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 8px;
    }
    .earnings-table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #0f172a;
      font-size: 12.5px;
    }
    .earnings-table th {
      background-color: #000000 !important;
      color: #ffffff !important;
      font-weight: 700;
      text-align: center;
      padding: 7px 12px;
      border-right: 1.5px solid #0f172a;
      border-bottom: 1.5px solid #0f172a;
    }
    .earnings-table th:last-child {
      border-right: none;
    }
    .earnings-table td {
      padding: 6px 14px;
      border-bottom: 1px solid #334155;
      color: #0f172a;
    }
    .earnings-table td.col-desc {
      font-weight: 500;
      border-right: 1.5px solid #0f172a;
      width: 50%;
    }
    .earnings-table td.col-amt {
      text-align: center;
      font-weight: 500;
      width: 50%;
    }
    .earnings-table tr.total-row td {
      border-top: 2px solid #0f172a;
      border-bottom: none;
      font-weight: 800;
      background-color: #ffffff;
      padding: 8px 14px;
    }
    .bottom-payment {
      margin-top: 20px;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <div class="print-sheet">
    <img src="${origin}/templates/payslip-bg.png" class="bg-watermark" alt="Background" />
    <div class="content-layer">
      <div class="logo-row">
        <img src="${origin}/templates/sm-groups-logo.png" alt="The SM Groups" />
      </div>
      <div class="header-banner">
        <div class="building-cell">
          <img src="${origin}/templates/building_sketch.png" alt="Building" />
        </div>
        <div class="title-cell">
          <h1 class="statement-title">PAYSLIP STATEMENT</h1>
        </div>
      </div>
      <div class="divider-line"></div>
      
      <div class="info-list">
        <div class="info-row">
          <span class="info-label">Month</span>
          <span class="info-val">: ${monthFormatted}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Employee Name</span>
          <span class="info-val-bold">: ${employeeName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Employee ID</span>
          <span class="info-val">: ${staffId}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Department</span>
          <span class="info-val">: ${departmentName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Designation</span>
          <span class="info-val">: ${designationName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Pay Date</span>
          <span class="info-val">: ${formattedPayDate}</span>
        </div>
      </div>

      <div class="table-section">
        <div class="section-title">Earnings</div>
        <table class="earnings-table">
          <thead>
            <tr>
              <th style="width: 50%;">Description</th>
              <th style="width: 50%;">Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="col-desc">Basic Salary</td>
              <td class="col-amt">₹${Number(payslip.basicSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>
            ${allowanceRow}
            ${bonusRow}
            ${lopRow}
            ${deductionsRow}
            <tr class="total-row">
              <td class="col-desc" style="text-align: center; font-weight: 800;">Total Earnings</td>
              <td class="col-amt" style="font-weight: 800;">₹${Number(payslip.netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="bottom-payment">
        <div class="info-row">
          <span class="info-label">Net Pay</span>
          <span class="info-val-bold">: ₹${Number(payslip.netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Bank Account</span>
          <span class="info-val">: ${payslip.bankAccount || payslip.userId?.bankAccount || '-'}</span>
        </div>
        <div class="info-row">
          <span class="info-label">IFSC Code</span>
          <span class="info-val" style="text-transform: uppercase;">: ${payslip.ifscCode || payslip.userId?.ifscCode || '-'}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Payment Mode</span>
          <span class="info-val">: ${payslip.paymentMode || 'Bank Transfer'}</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

    const printFrame = document.createElement('iframe');
    printFrame.style.position = 'fixed';
    printFrame.style.top = '-9999px';
    printFrame.style.left = '-9999px';
    printFrame.style.width = '210mm';
    printFrame.style.height = '297mm';
    printFrame.style.border = 'none';
    document.body.appendChild(printFrame);

    const frameDoc = printFrame.contentWindow.document;
    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    const triggerPrint = () => {
      try {
        printFrame.contentWindow.focus();
        printFrame.contentWindow.print();
      } catch (e) {
        console.error('Iframe print failed, falling back to window.open', e);
        const win = window.open('', '_blank');
        if (win) {
          win.document.write(html);
          win.document.close();
          win.focus();
          setTimeout(() => { win.print(); }, 400);
        }
      } finally {
        setTimeout(() => {
          if (document.body.contains(printFrame)) {
            document.body.removeChild(printFrame);
          }
        }, 60000);
      }
    };

    const imgs = frameDoc.querySelectorAll('img');
    let loadedCount = 0;
    const totalCount = imgs.length;

    if (totalCount === 0) {
      setTimeout(triggerPrint, 150);
    } else {
      let triggered = false;
      const onAllDone = () => {
        if (!triggered) {
          triggered = true;
          setTimeout(triggerPrint, 250);
        }
      };

      imgs.forEach(img => {
        if (img.complete) {
          loadedCount++;
          if (loadedCount >= totalCount) onAllDone();
        } else {
          img.onload = img.onerror = () => {
            loadedCount++;
            if (loadedCount >= totalCount) onAllDone();
          };
        }
      });
      setTimeout(onAllDone, 1200);
    }
  };

  const handleDeletePayslip = async (id) => {
    if (!window.confirm('Are you sure you want to delete this payslip permanently? This action cannot be undone.')) {
      return;
    }
    try {
      await api.delete(`/payslips/${id}`);
      toast.success('Payslip deleted successfully');
      fetchHistory();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete payslip');
      console.error(err);
    }
  };

  // Filtered History
  const filteredHistory = history.filter(p => {
    if (activeTab === 'published') return p.status === 'published' || p.status === 'paid';
    if (activeTab === 'draft') return p.status === 'draft';
    return true;
  });

  const draftCount = history.filter(p => p.status === 'draft').length;
  const publishedCount = history.filter(p => p.status !== 'draft').length;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">Staff Payroll & Payslips</h1>
          <p className="text-sm text-slate-500 mt-1">
            Generate SM Groups Payslip Statements, save drafts, publish directly to employee dashboards, or dispatch via email.
          </p>
        </div>
      </div>

      <div className="space-y-8">
        {/* 1. Generate Monthly Payslip (Full Page Top Section) */}
        <div className="w-full bg-white p-6 sm:p-8 rounded-2xl border border-slate-100 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2.5">
                <Coins className="text-primary" size={22} />
                Generate Monthly Payslip
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Calculate earnings, LOP deductions & issue official SM Groups payslip statements
              </p>
            </div>
            {existingRecord && (
              <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider self-start sm:self-auto ${
                existingRecord.status === 'draft' 
                  ? 'bg-amber-100 text-amber-700 border border-amber-200' 
                  : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
              }`}>
                {existingRecord.status === 'draft' ? 'Draft' : 'Finalized'}
              </span>
            )}
          </div>

          <div className="space-y-6">
            {/* Top Row: Employee & Month Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              {/* Select Employee */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  1. Select Staff Member
                </label>
                <div ref={staffDropdownRef} className="relative">
                  {/* Dropdown Trigger Button */}
                  <button
                    type="button"
                    onClick={() => setIsStaffDropdownOpen(prev => !prev)}
                    className={`w-full pl-3.5 pr-10 py-2 border rounded-xl outline-none text-left bg-white transition-all flex items-center justify-between min-h-[42px] cursor-pointer ${
                      isStaffDropdownOpen 
                        ? 'border-primary ring-2 ring-primary/20 shadow-sm' 
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {selectedStaff ? (
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <StaffAvatar staff={selectedStaff} size="w-7 h-7" textSize="text-xs" />
                        <div className="flex items-center gap-2 min-w-0 truncate">
                          <span className="font-semibold text-slate-800 truncate text-xs sm:text-sm">
                            {selectedStaff.name}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 shrink-0">
                            ({selectedStaff.staffId || 'No ID'})
                          </span>
                          {isStaffInactiveOrRelieved(selectedStaff) && (
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${
                              selectedStaff.status?.trim()?.toLowerCase() === 'relieved'
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-rose-100 text-rose-800 border-rose-300'
                            }`}>
                              {selectedStaff.status?.trim()?.toLowerCase() === 'relieved' ? 'Relieved' : 'Inactive'}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5 text-slate-400">
                        <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                          <User size={15} />
                        </div>
                        <span className="font-medium text-xs sm:text-sm">-- Choose Staff Member --</span>
                      </div>
                    )}

                    <ChevronDown 
                      size={18} 
                      className={`text-slate-400 transition-transform duration-200 shrink-0 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                        isStaffDropdownOpen ? 'rotate-180 text-primary' : ''
                      }`} 
                    />
                  </button>

                  {/* Dropdown Popover */}
                  <AnimatePresence>
                    {isStaffDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden"
                      >
                        {/* Search Input */}
                        <div className="p-2 border-b border-slate-100 bg-slate-50/80">
                          <div className="relative">
                            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={staffSearchQuery}
                              onChange={(e) => setStaffSearchQuery(e.target.value)}
                              placeholder="Search staff by name, ID or role..."
                              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all text-slate-800 placeholder:text-slate-400"
                              onClick={(e) => e.stopPropagation()}
                              autoFocus
                            />
                            {staffSearchQuery && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setStaffSearchQuery('');
                                }}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                              >
                                <X size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Options List */}
                        <div className="max-h-64 overflow-y-auto divide-y divide-slate-50">
                          {/* Default Unselect Option */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStaffId('');
                              setIsStaffDropdownOpen(false);
                              setStaffSearchQuery('');
                            }}
                            className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-xs font-medium text-slate-500 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                              <User size={14} />
                            </div>
                            <span>-- Choose Staff Member --</span>
                          </button>

                          {filteredStaffList.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400">
                              No staff members found matching "{staffSearchQuery}"
                            </div>
                          ) : (
                            filteredStaffList.map((staff, idx) => {
                              const isSelected = staff._id === selectedStaffId;
                              const isInactiveOrRelieved = isStaffInactiveOrRelieved(staff);
                              
                              // Check if this is the first inactive/relieved item in the sorted list to display section indicator
                              const prevStaff = idx > 0 ? filteredStaffList[idx - 1] : null;
                              const isFirstInactiveOrRelieved = isInactiveOrRelieved && (!prevStaff || !isStaffInactiveOrRelieved(prevStaff));

                              return (
                                <div key={staff._id}>
                                  {isFirstInactiveOrRelieved && (
                                    <div className="px-3 py-1.5 bg-amber-50/90 border-y border-amber-200/60 text-[10px] font-bold text-amber-800 uppercase tracking-wider flex items-center justify-between">
                                      <span>Inactive / Relieved Staff</span>
                                      <span className="text-[9px] font-medium text-amber-600 lowercase bg-white/70 px-1.5 py-0.5 rounded border border-amber-200">placed at end</span>
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedStaffId(staff._id);
                                      setIsStaffDropdownOpen(false);
                                      setStaffSearchQuery('');
                                    }}
                                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                                      isSelected 
                                        ? 'bg-primary/10 hover:bg-primary/15' 
                                        : isInactiveOrRelieved
                                        ? 'bg-slate-50/50 hover:bg-amber-50/50'
                                        : 'hover:bg-slate-50'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <StaffAvatar staff={staff} size="w-8 h-8" textSize="text-xs" />
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                          <span className={`text-xs sm:text-sm truncate ${isSelected ? 'font-bold text-primary' : 'font-semibold text-slate-800'}`}>
                                            {staff.name}
                                          </span>
                                          {isInactiveOrRelieved && (
                                            <span className={`shrink-0 px-1.5 py-0.5 text-[10px] font-bold rounded-full border ${
                                              staff.status?.trim()?.toLowerCase() === 'relieved'
                                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                                : 'bg-rose-100 text-rose-800 border-rose-300'
                                            }`}>
                                              {staff.status?.trim()?.toLowerCase() === 'relieved' ? 'Relieved' : 'Inactive'}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate mt-0.5">
                                          <span className="font-semibold text-indigo-600">{staff.staffId || 'No ID'}</span>
                                          <span>•</span>
                                          <span className="capitalize">{staff.designation || staff.role || 'Staff'}</span>
                                          {staff.department && (
                                            <>
                                              <span>•</span>
                                              <span>{staff.department}</span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                    {isSelected && (
                                      <Check size={16} className="text-primary shrink-0" />
                                    )}
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Target Month */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  2. Statement Month
                </label>
                <div className="relative">
                  <input
                    type="month"
                    required
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-medium bg-white hover:border-slate-300 transition-colors text-xs sm:text-sm"
                  />
                </div>
              </div>
            </div>

            {loading && (
              <div className="py-10 text-center text-slate-500 flex flex-col items-center justify-center gap-2.5 bg-slate-50/50 rounded-xl border border-slate-100">
                <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                <span className="text-xs font-medium">Calculating LOP & fetching employee payroll rates...</span>
              </div>
            )}

            {!loading && selectedStaffId && selectedMonth && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pt-4 border-t border-slate-100">
                
                {/* Status Banner */}
                {existingRecord ? (
                  existingRecord.status === 'draft' ? (
                    <div className="p-3.5 rounded-xl flex items-start gap-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200">
                      <Info size={18} className="shrink-0 mt-0.5 text-amber-600" />
                      <div>
                        <strong className="font-bold">Draft in Progress:</strong>
                        <p className="mt-0.5">
                          Saved in admin drafts. You can adjust values and choose to update draft, publish to staff dashboard, or email.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl flex items-start gap-2.5 text-xs bg-rose-50 text-rose-800 border border-rose-200">
                      <ShieldAlert size={18} className="shrink-0 mt-0.5 text-rose-600" />
                      <div className="space-y-1">
                        <strong className="font-bold text-rose-900">Payslip Finalized for {getMonthName(selectedMonth)}:</strong>
                        <p className="leading-relaxed">
                          This payslip has already been generated and published. Duplicate generation for the same month is locked.
                        </p>
                      </div>
                    </div>
                  )
                ) : null}

                {/* Section A (Earnings) & Section B (Deductions) in a 2-Column Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Section A: Earnings */}
                  <div className="bg-slate-50/80 p-4 sm:p-5 rounded-xl border border-slate-200/80 space-y-4">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block border-b border-slate-200/60 pb-2">
                      3. Earnings & Inclusions
                    </span>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Basic Salary (₹)</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={basicSalary === 0 ? '' : basicSalary}
                          onChange={(e) => handleRecalculate(lopDays, allowances, bonus, deductions, e.target.value)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-bold bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Days in Month</label>
                        <input
                          type="number"
                          disabled
                          value={daysInMonth}
                          className="w-full p-2.5 text-xs sm:text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-500 cursor-not-allowed font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Allowance (+ ₹)</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={allowances === 0 ? '' : allowances}
                          onChange={(e) => handleRecalculate(lopDays, e.target.value, bonus, deductions, basicSalary)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-emerald-600 font-bold bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Bonus (+ ₹)</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={bonus === 0 ? '' : bonus}
                          onChange={(e) => handleRecalculate(lopDays, allowances, e.target.value, deductions, basicSalary)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-emerald-600 font-bold bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section B: Deductions & LOP */}
                  <div className="bg-slate-50/80 p-4 sm:p-5 rounded-xl border border-slate-200/80 space-y-4">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block border-b border-slate-200/60 pb-2">
                      4. Loss of Pay & Deductions
                    </span>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">LOP Days (Unpaid)</label>
                        <input
                          type="number"
                          min="0"
                          max={daysInMonth}
                          step="0.5"
                          placeholder="0"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={lopDays === 0 ? '' : lopDays}
                          onChange={(e) => handleRecalculate(e.target.value, allowances, bonus, deductions, basicSalary)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-semibold disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">LOP Deduction (- ₹)</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={lopDeduction === 0 ? '' : lopDeduction}
                          onChange={(e) => handleRecalculate(lopDays, allowances, bonus, deductions, basicSalary, e.target.value)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-red-500 font-bold bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Other Deductions (- ₹)</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        disabled={existingRecord && existingRecord.status !== 'draft'}
                        value={deductions === 0 ? '' : deductions}
                        onChange={(e) => handleRecalculate(lopDays, allowances, bonus, e.target.value, basicSalary)}
                        className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-red-500 font-semibold disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Section C (Bank Details) & Section D (Statement Metadata) in a 2-Column Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Section C: Staff Bank Account & IFSC Code */}
                  <div className="bg-slate-50/90 p-4 sm:p-5 rounded-xl border border-slate-200/90 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200/60 pb-2">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <CreditCard size={15} className="text-primary" />
                        5. Bank Account & IFSC Code
                      </label>
                      {hasSavedBank && !isEditingBank && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          <CheckCircle2 size={11} /> Saved in Profile
                        </span>
                      )}
                    </div>

                    {!isEditingBank && hasSavedBank ? (
                      <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-2.5">
                        <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Bank Account</span>
                            <span className="font-mono font-bold text-slate-900">{bankAccount || '-'}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">IFSC Code</span>
                            <span className="font-mono font-bold text-slate-900 uppercase">{ifscCode || '-'}</span>
                          </div>
                        </div>
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setIsEditingBank(true)}
                            className="text-xs font-semibold text-primary hover:text-blue-700 flex items-center gap-1 bg-primary/5 hover:bg-primary/10 px-2.5 py-1 rounded-md transition-colors"
                          >
                            <Edit3 size={12} /> Edit Bank Info
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">Bank Account</label>
                            <input
                              type="text"
                              placeholder="e.g. 123456789012"
                              value={bankAccount}
                              onChange={(e) => setBankAccount(e.target.value)}
                              className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-mono bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">IFSC Code</label>
                            <input
                              type="text"
                              placeholder="e.g. SBIN0001234"
                              value={ifscCode}
                              onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                              className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 font-mono uppercase bg-white"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleSaveStaffBankDetails}
                            disabled={savingBank}
                            className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shadow-sm flex items-center gap-1.5 transition-all disabled:opacity-50"
                          >
                            {savingBank ? (
                              <div className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <CheckCircle2 size={13} className="text-emerald-400" />
                            )}
                            {hasSavedBank ? 'Save & Update Profile' : 'Save to Staff Profile'}
                          </button>
                          {hasSavedBank && (
                            <button
                              type="button"
                              onClick={() => setIsEditingBank(false)}
                              className="text-xs text-slate-500 hover:text-slate-700 px-2 py-1"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Section D: Statement Options */}
                  <div className="bg-slate-50/90 p-4 sm:p-5 rounded-xl border border-slate-200/90 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200/60 pb-2">
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Building2 size={15} className="text-primary" />
                        6. Department, Role & Pay Details
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Department</label>
                        <input
                          type="text"
                          placeholder="Operations"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg text-slate-800 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Designation</label>
                        <input
                          type="text"
                          placeholder="Specialist / Developer"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={designation}
                          onChange={(e) => setDesignation(e.target.value)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg text-slate-800 bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Payment Mode</label>
                        <input
                          type="text"
                          placeholder="Bank Transfer"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={paymentMode}
                          onChange={(e) => setPaymentMode(e.target.value)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg text-slate-800 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Pay Date</label>
                        <input
                          type="text"
                          placeholder="e.g. 10 October 2026"
                          disabled={existingRecord && existingRecord.status !== 'draft'}
                          value={payDate}
                          onChange={(e) => setPayDate(e.target.value)}
                          className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-lg text-slate-800 bg-white font-medium"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dynamic Executive Net Take-Home Calculation Box (Clean White Theme) */}
                <div className="bg-white text-slate-800 p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Net Take-Home Calculation</span>
                    <div className="text-xs sm:text-sm font-medium text-slate-700 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-semibold text-slate-800">Basic (₹{Number(basicSalary || 0).toLocaleString('en-IN')})</span>
                      {Number(allowances || 0) > 0 && (
                        <span className="text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">+ Allow (₹{Number(allowances).toLocaleString('en-IN')})</span>
                      )}
                      {Number(bonus || 0) > 0 && (
                        <span className="text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">+ Bonus (₹{Number(bonus).toLocaleString('en-IN')})</span>
                      )}
                      {Number(lopDeduction || 0) > 0 && (
                        <span className="text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200/60">- LOP (₹{Number(lopDeduction).toLocaleString('en-IN')})</span>
                      )}
                      {Number(deductions || 0) > 0 && (
                        <span className="text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200/60">- Deduct (₹{Number(deductions).toLocaleString('en-IN')})</span>
                      )}
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-xs text-slate-400 block font-medium">Estimated Net Pay</span>
                    <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">₹{Number(netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                {existingRecord && existingRecord.status !== 'draft' ? (
                  <div className="pt-2 space-y-4">
                    <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-amber-900 text-xs sm:text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div>
                        <strong className="font-bold block">Payslip Already Finalized & Published:</strong>
                        <p className="text-xs text-amber-800 mt-0.5">
                          A payslip for {getFullMonthName(selectedMonth)} has already been generated and published. Duplicate generation for the same month is disabled to ensure financial accuracy.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPayslip(existingRecord);
                          setIsDetailOpen(true);
                        }}
                        className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 py-2.5 px-5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm transition-all flex items-center justify-center gap-2"
                      >
                        <FileText size={16} className="text-slate-500" />
                        View Statement
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadPDF(existingRecord)}
                        className="bg-slate-850 hover:bg-slate-900 bg-slate-900 text-white py-2.5 px-5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm transition-all flex items-center justify-center gap-2"
                      >
                        <Download size={16} />
                        Download PDF
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSendEmail(existingRecord._id, existingRecord.userId?.email)}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm shadow-indigo-600/10 transition-all flex items-center justify-center gap-2"
                      >
                        <Mail size={16} />
                        Resend Email
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeletePayslip(existingRecord._id)}
                        className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 py-2.5 px-5 rounded-xl font-semibold text-xs sm:text-sm transition-all flex items-center justify-center gap-2"
                      >
                        <Trash2 size={16} />
                        Delete to Re-issue
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                    {/* Live Preview Button */}
                    <button
                      type="button"
                      onClick={() => {
                        const previewObj = {
                          userId: staffList.find(s => s._id === selectedStaffId) || { name: 'Staff Member', staffId: 'ID' },
                          month: selectedMonth,
                          basicSalary: Number(basicSalary),
                          allowances: Number(allowances),
                          bonus: Number(bonus),
                          lopDays: Number(lopDays),
                          lopDeduction: Number(lopDeduction),
                          deductions: Number(deductions),
                          netSalary: Number(netSalary),
                          department: department || 'Operations',
                          designation: designation || 'Staff Member',
                          bankAccount: bankAccount || '-',
                          ifscCode: ifscCode || '-',
                          paymentMode: paymentMode || 'Bank Transfer',
                          payDate: payDate || getTodayFormattedDate(),
                          status: existingRecord ? existingRecord.status : 'draft'
                        };
                        setSelectedPayslip(previewObj);
                        setIsDetailOpen(true);
                      }}
                      className="w-full bg-white hover:bg-slate-50 text-slate-700 py-3 px-4 rounded-xl font-semibold text-xs sm:text-sm border border-slate-300 shadow-sm transition-all duration-150 flex items-center justify-center gap-2"
                    >
                      <FileText size={16} className="text-slate-500" />
                      Preview Statement Layout
                    </button>

                    {/* 1. Save as Draft */}
                    <button
                      type="button"
                      disabled={!!submittingAction}
                      onClick={() => handleSubmitAction('draft')}
                      className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 py-3 px-4 rounded-xl font-semibold text-xs sm:text-sm border border-slate-300/80 shadow-sm transition-all duration-150 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {submittingAction === 'draft' ? (
                        <div className="w-4 h-4 border-2 border-slate-600 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <FileText size={16} className="text-slate-600" />
                      )}
                      <span>{existingRecord ? 'Update Draft' : 'Save as Draft'}</span>
                    </button>

                    {/* 2. Publish to Dashboard */}
                    <button
                      type="button"
                      disabled={!!submittingAction}
                      onClick={() => handleSubmitAction('publish')}
                      className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3 px-4 rounded-xl font-semibold text-xs sm:text-sm shadow-md shadow-slate-900/10 transition-all duration-150 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {submittingAction === 'publish' ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Send size={16} />
                      )}
                      <span>Publish to Dashboard</span>
                    </button>

                    {/* 3. Publish & Email */}
                    <button
                      type="button"
                      disabled={!!submittingAction}
                      onClick={() => handleSubmitAction('publish_and_email')}
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 px-4 rounded-xl font-semibold text-xs sm:text-sm shadow-md shadow-indigo-600/20 transition-all duration-150 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {submittingAction === 'publish_and_email' ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Mail size={16} />
                      )}
                      <span>Publish & Send Email</span>
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </div>
        </div>

        {/* 2. Payroll Records & History (Full Page Bottom Section) */}
        <div className="w-full bg-white p-6 sm:p-8 rounded-2xl border border-slate-100 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2.5">
                <History className="text-primary" size={22} />
                Payroll Records & History
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                View, manage, email and download all generated monthly employee payslips
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto">
              <button
                onClick={() => setActiveTab('all')}
                className={`px-3.5 py-1.5 rounded-lg transition-all ${
                  activeTab === 'all' ? 'bg-white text-slate-800 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                All ({history.length})
              </button>
              <button
                onClick={() => setActiveTab('published')}
                className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  activeTab === 'published' ? 'bg-white text-emerald-700 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Dashboard ({publishedCount})
              </button>
              <button
                onClick={() => setActiveTab('draft')}
                className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                  activeTab === 'draft' ? 'bg-white text-amber-700 shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                Drafts ({draftCount})
              </button>
            </div>
          </div>

          {historyLoading ? (
            <LogoSpinner label="Loading historical records..." />
          ) : filteredHistory.length === 0 ? (
              <div className="py-20 border border-dashed border-slate-200 rounded-xl text-center text-slate-400 flex flex-col items-center justify-center gap-2">
                <Receipt size={36} />
                <span className="text-sm font-medium">No payslips found in this view.</span>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-100 rounded-xl">
                <table className="w-full text-left border-collapse" aria-label="Payslip audit list">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-xs font-bold text-slate-500 uppercase tracking-wider">
                      <th className="p-3.5">Employee</th>
                      <th className="p-3.5">Month</th>
                      <th className="p-3.5 text-right">Net Pay</th>
                      <th className="p-3.5 text-center">Status</th>
                      <th className="p-3.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm text-slate-600">
                    {filteredHistory.map((payslip) => {
                      const isDraft = payslip.status === 'draft';
                      const isLoadingThis = actionLoadingId === payslip._id;

                      return (
                        <tr key={payslip._id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="p-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-800">{payslip.userId?.name || payslip.employeeName || 'Removed Employee'}</span>
                              {payslip.userId?.status && (payslip.userId.status.trim().toLowerCase() === 'relieved' || payslip.userId.status.trim().toLowerCase() === 'inactive') && (
                                <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${
                                  payslip.userId.status.trim().toLowerCase() === 'relieved'
                                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                                    : 'bg-rose-100 text-rose-800 border-rose-300'
                                }`}>
                                  {payslip.userId.status.trim().toLowerCase() === 'relieved' ? 'Relieved' : 'Inactive'}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400">{payslip.userId?.staffId || payslip.staffId || payslip.employeeId || '—'} • {payslip.designation || payslip.userId?.role || payslip.department || 'Staff'}</div>
                          </td>
                          <td className="p-3.5">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-700">
                              {getMonthName(payslip.month)}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="font-extrabold text-slate-900">₹{payslip.netSalary.toLocaleString('en-IN')}</div>
                            <div className="text-xs text-slate-400">Basic: ₹{payslip.basicSalary.toLocaleString('en-IN')}</div>
                          </td>
                          <td className="p-3.5 text-center">
                            <div className="flex flex-col items-center gap-1">
                              {isDraft ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  <Clock size={12} />
                                  Draft (Admin Only)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 size={12} />
                                  On Dashboard
                                </span>
                              )}

                              {payslip.emailSent && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-600">
                                  <Mail size={10} />
                                  Emailed
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5 text-center">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              {/* If Draft: Quick Publish */}
                              {isDraft && (
                                <button
                                  onClick={() => handleQuickPublish(payslip._id, payslip.userId?.name, payslip.month)}
                                  disabled={isLoadingThis}
                                  title="Publish to Staff Dashboard"
                                  className="bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-700 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 shadow-sm"
                                >
                                  {isLoadingThis ? <div className="w-3 h-3 border border-indigo-600 border-t-transparent rounded-full animate-spin" /> : <Send size={12} />}
                                  Publish
                                </button>
                              )}

                              {/* Send Email Button */}
                              <button
                                onClick={() => handleSendEmail(payslip._id, payslip.userId?.email)}
                                disabled={isLoadingThis}
                                title={payslip.emailSent ? "Resend Email" : "Send to Email"}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 ${
                                  payslip.emailSent 
                                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-600' 
                                    : 'bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-700'
                                }`}
                              >
                                <Mail size={12} />
                                {payslip.emailSent ? 'Resend' : 'Email'}
                              </button>

                              {/* Edit in form */}
                              {isDraft && (
                                <button
                                  onClick={() => handleEditRecord(payslip)}
                                  title="Edit draft in form"
                                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1"
                                >
                                  <Edit3 size={12} />
                                  Edit
                                </button>
                              )}

                              {/* View Details Modal */}
                              <button
                                onClick={() => {
                                  setSelectedPayslip(payslip);
                                  setIsDetailOpen(true);
                                }}
                                className="bg-slate-100 hover:bg-primary hover:text-white text-slate-600 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all"
                              >
                                View
                              </button>

                              {/* Download PDF */}
                              <button
                                onClick={() => handleDownloadPDF(payslip)}
                                title="Download Statement PDF"
                                className="bg-slate-100 hover:bg-slate-800 hover:text-white text-slate-600 p-1.5 rounded-lg text-xs font-semibold transition-all"
                              >
                                <Download size={13} />
                              </button>

                              {/* Delete */}
                              <button
                                onClick={() => handleDeletePayslip(payslip._id)}
                                title="Delete payslip"
                                className="bg-red-50 hover:bg-red-600 hover:text-white text-red-600 p-1.5 rounded-lg text-xs font-semibold transition-all"
                              >
                                <Trash2 size={13} />
                              </button>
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
        </div>

      {/* Payslip Statement Detail Modal - PDF Document View */}
      {selectedPayslip && (
        <Modal 
          isOpen={isDetailOpen} 
          onClose={() => setIsDetailOpen(false)} 
          title="Payslip Statement Preview"
          maxWidth="max-w-4xl sm:max-w-4xl w-full"
        >
          <div className="space-y-4">
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100/90 p-2.5 rounded-xl border border-slate-200 text-xs">
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold uppercase text-[11px] ${
                  selectedPayslip.status === 'draft' 
                    ? 'bg-amber-100 text-amber-800 border border-amber-300' 
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${selectedPayslip.status === 'draft' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                  {selectedPayslip.status === 'draft' ? 'Draft Statement' : 'Official Statement'}
                </span>
                <span className="text-slate-500 font-medium">Format: Official A4 PDF Layout</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintDocument(selectedPayslip)}
                  className="bg-white hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg border border-slate-200 font-bold flex items-center gap-1.5 shadow-sm transition-all"
                >
                  <Printer size={14} /> Print
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPDF(selectedPayslip)}
                  className="bg-primary hover:bg-primary-dark text-white px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 shadow-sm shadow-primary/20 transition-all text-xs"
                >
                  <Download size={14} /> Download PDF
                </button>
              </div>
            </div>

            {/* Document Paper Container (Exact A4 PDF Background & Layout) */}
            <div className="w-full overflow-x-auto p-1 sm:p-3 flex justify-center bg-slate-200/50 rounded-2xl border border-slate-200">
              <div 
                id="printable-pdf-document"
                style={{ 
                  backgroundImage: "url('/templates/payslip-bg.png')", 
                  backgroundSize: '100% 100%', 
                  backgroundRepeat: 'no-repeat',
                  backgroundPosition: 'center',
                  width: '720px',
                  height: '1018px'
                }}
                className="relative bg-white border border-slate-300 rounded-xl shadow-xl px-[66px] pt-[48px] pb-[40px] overflow-hidden text-slate-900 font-sans w-[720px] h-[1018px] max-w-full shrink-0 flex flex-col justify-start select-none"
              >
                <div>
                  {/* Header Content: Official Logo */}
                  <div className="relative z-10">
                    <div className="flex justify-center pb-1">
                      <img 
                        src="/templates/sm-groups-logo.png" 
                        alt="The SM Groups - Behind a thing" 
                        className="h-[68px] w-auto max-w-[280px] object-contain" 
                      />
                    </div>

                    {/* Building Sketch & Statement Title */}
                    <div className="mt-3 flex items-center gap-6">
                      <img 
                        src="/templates/building_sketch.png" 
                        alt="Building Sketch" 
                        className="h-[105px] w-auto object-contain shrink-0" 
                      />
                      <h3 className="text-[28px] font-black text-[#0B1528] tracking-wider uppercase font-sans">
                        PAYSLIP STATEMENT
                      </h3>
                    </div>

                    {/* Divider Line */}
                    <div className="w-full h-[1.5px] bg-slate-400 mt-3 mb-5"></div>
                  </div>

                  {/* Employee Details (Vertical List, Exact Spacing) */}
                  <div className="relative z-10 space-y-[9px] text-[13.5px] text-slate-900 mb-6">
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Month</span>
                      <span className="font-medium text-slate-800">: {getFullMonthName(selectedPayslip.month)}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Employee Name</span>
                      <span className="font-extrabold text-slate-900">: {selectedPayslip.userId?.name || 'Staff Member'}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Employee ID</span>
                      <span className="font-medium text-slate-800">: {selectedPayslip.userId?.staffId || '-'}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Department</span>
                      <span className="font-medium text-slate-800">: {selectedPayslip.department || 'Operations'}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Designation</span>
                      <span className="font-medium text-slate-800">: {selectedPayslip.designation || selectedPayslip.userId?.role?.toUpperCase() || '-'}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Pay Date</span>
                      <span className="font-medium text-slate-800">
                        : {selectedPayslip.payDate ? (new Date(selectedPayslip.payDate).toLocaleDateString('en-GB') !== 'Invalid Date' ? new Date(selectedPayslip.payDate).toLocaleDateString('en-GB') : selectedPayslip.payDate) : 'End of Month'}
                      </span>
                    </div>
                  </div>

                  {/* Earnings Table */}
                  <div className="relative z-10 space-y-2 mb-6 mt-6">
                    <h4 className="text-[14px] font-bold text-slate-900">Earnings</h4>
                    
                    <div className="border border-slate-900 overflow-hidden text-[13px]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-black text-white font-bold h-[28px]">
                            <th className="px-4 text-center border-r border-slate-900 w-1/2">Description</th>
                            <th className="px-4 text-center w-1/2">Amount (INR)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 text-slate-800">
                          <tr className="border-b border-slate-900 h-[24px]">
                            <td className="px-4 font-medium border-r border-slate-900">Basic Salary</td>
                            <td className="px-4 text-center font-medium">₹{Number(selectedPayslip.basicSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </tr>
                          {Number(selectedPayslip.allowances || 0) > 0 && (
                            <tr className="border-b border-slate-900 h-[24px]">
                              <td className="px-4 font-medium border-r border-slate-900">Allowance</td>
                              <td className="px-4 text-center font-medium">
                                ₹{Number(selectedPayslip.allowances).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )}
                          {Number(selectedPayslip.bonus || 0) > 0 && (
                            <tr className="border-b border-slate-900 h-[24px]">
                              <td className="px-4 font-medium border-r border-slate-900">Performance Bonus</td>
                              <td className="px-4 text-center font-medium">
                                ₹{Number(selectedPayslip.bonus).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )}
                          {(Number(selectedPayslip.lopDeduction || 0) > 0 || Number(selectedPayslip.lopDays || 0) > 0) && (
                            <tr className="border-b border-slate-900 h-[24px]">
                              <td className="px-4 font-medium border-r border-slate-900">
                                LOP Deduction ({selectedPayslip.lopDays || 0} days)
                              </td>
                              <td className="px-4 text-center font-medium">
                                - ₹{Number(selectedPayslip.lopDeduction || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )}
                          {Number(selectedPayslip.deductions || 0) > 0 && (
                            <tr className="border-b border-slate-900 h-[24px]">
                              <td className="px-4 font-medium border-r border-slate-900">Other Deductions</td>
                              <td className="px-4 text-center font-medium">- ₹{Number(selectedPayslip.deductions).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            </tr>
                          )}
                          <tr className="font-bold border-t-2 border-slate-900 text-slate-900 bg-white h-[26px]">
                            <td className="px-4 text-center border-r border-slate-900 font-bold">
                              Total Earnings
                            </td>
                            <td className="px-4 text-center font-bold">
                              ₹{Number(selectedPayslip.netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Bottom Payment Details (Vertical List, Exact Spacing) */}
                  <div className="relative z-10 grid grid-cols-2 gap-6 pt-5 text-[13.5px]">
                    {/* Left: Net Pay, Bank Account, IFSC Code & Payment Mode */}
                    <div className="space-y-[9px] text-slate-900">
                      <div className="flex items-center">
                        <span className="font-bold w-[145px] shrink-0">Net Pay</span>
                        <span className="font-bold text-slate-900">: ₹{Number(selectedPayslip.netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex items-center">
                        <span className="font-bold w-[145px] shrink-0">Bank Account</span>
                        <span className="font-medium text-slate-800">: {selectedPayslip.bankAccount || selectedPayslip.userId?.bankAccount || '-'}</span>
                      </div>
                      <div className="flex items-center">
                        <span className="font-bold w-[145px] shrink-0">IFSC Code</span>
                        <span className="font-medium text-slate-800 uppercase">: {selectedPayslip.ifscCode || selectedPayslip.userId?.ifscCode || '-'}</span>
                      </div>
                      <div className="flex items-center">
                        <span className="font-bold w-[145px] shrink-0">Payment Mode</span>
                        <span className="font-medium text-slate-800">: {selectedPayslip.paymentMode || 'Bank Transfer'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Action Footer */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {/* 1. Save to Draft / Update Draft Button */}
              <button
                type="button"
                disabled={!!submittingAction}
                onClick={async () => {
                  const saved = await handleSaveDraftFromModal();
                  if (saved) {
                    setSelectedPayslip(prev => ({
                      ...prev,
                      ...saved,
                      _id: saved._id,
                      status: 'draft',
                      userId: prev?.userId || saved.userId
                    }));
                  }
                }}
                className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex justify-center items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer ${
                  selectedPayslip?._id 
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300/80' 
                    : 'flex-1 bg-slate-900 hover:bg-slate-800 text-white shadow-md'
                }`}
              >
                {submittingAction === 'draft' ? (
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <FileText size={15} />
                )}
                <span>{selectedPayslip?.status === 'draft' ? 'Update Draft' : 'Save to Draft'}</span>
              </button>

              {/* 2. Download PDF Button */}
              <button
                type="button"
                disabled={!!submittingAction}
                onClick={() => handleDownloadPDF(selectedPayslip)}
                className="flex-1 bg-primary hover:bg-primary-dark text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all flex justify-center items-center gap-2 shadow-md shadow-primary/25 disabled:opacity-50 cursor-pointer"
              >
                <Download size={15} /> Download PDF
              </button>

              {/* 3. Send Email Button (Only when saved) */}
              {selectedPayslip?._id && (
                <button
                  type="button"
                  onClick={() => handleSendEmail(selectedPayslip._id, selectedPayslip.userId?.email)}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all flex justify-center items-center gap-2 shadow-md shadow-emerald-600/10 cursor-pointer"
                >
                  <Mail size={15} /> {selectedPayslip.emailSent ? 'Resend Email' : 'Send to Staff Email'}
                </button>
              )}

              {/* 4. Close Modal */}
              <button
                type="button"
                onClick={() => setIsDetailOpen(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 px-5 rounded-xl text-xs transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </motion.div>
  );
};

export default PayslipManagement;
