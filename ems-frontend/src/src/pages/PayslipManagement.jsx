import React, { useState, useEffect, useMemo, useRef } from 'react';
import API from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { useAuth } from '../context/AuthContext';
import {
  CreditCard,
  Plus,
  Search,
  Filter,
  Download,
  Printer,
  Eye,
  Trash2,
  RefreshCw,
  CheckCircle2,
  User,
  Building2,
  Calendar,
  DollarSign,
  FileCheck2,
  X
} from 'lucide-react';

const PayslipManagement = () => {
  const { user } = useAuth();
  const [payslips, setPayslips] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedMonth, setSelectedMonth] = useState('all');

  // Modals
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [selectedSlip, setSelectedSlip] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Generate Payslip Form State
  const [formData, setFormData] = useState({
    employeeId: '',
    month: new Date().toISOString().slice(0, 7), // "YYYY-MM"
    basicSalary: 0,
    hra: 0,
    allowances: 0,
    incentive: 0,
    deductions: 0,
    pf: 0,
    esi: 0,
    tds: 0,
    lopDays: 0,
    paymentMode: 'Bank Transfer',
    status: 'paid',
    notes: ''
  });

  const printRef = useRef(null);

  // Fetch Payslips & Employees
  const fetchData = async () => {
    try {
      setLoading(true);
      const [slipRes, empRes] = await Promise.all([
        API.get('/payslips'),
        API.get('/employees')
      ]);

      if (slipRes.data?.data) {
        setPayslips(slipRes.data.data);
      }
      if (empRes.data?.data) {
        setEmployees(empRes.data.data);
      }
    } catch (err) {
      console.error('Error fetching payslips/employees:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Handle Employee selection in generate form
  const handleEmployeeSelect = (empId) => {
    const emp = employees.find(e => (e.employeeId || e.customEmployeeId) === empId);
    if (emp) {
      const base = Number(emp.baseSalary) || 15000;
      const hra = Math.round(base * 0.2); // 20% standard HRA
      const pf = Math.round(base * 0.12);  // 12% standard PF
      setFormData(prev => ({
        ...prev,
        employeeId: empId,
        basicSalary: base,
        hra,
        allowances: 2000,
        pf,
        esi: 0,
        tds: 0,
        lopDays: 0
      }));
    } else {
      setFormData(prev => ({ ...prev, employeeId: empId }));
    }
  };

  // Live calculation of net salary
  const calculatedSalary = useMemo(() => {
    const basic = Number(formData.basicSalary) || 0;
    const hra = Number(formData.hra) || 0;
    const allowances = Number(formData.allowances) || 0;
    const incentive = Number(formData.incentive) || 0;
    const gross = basic + hra + allowances + incentive;

    const lopDays = Number(formData.lopDays) || 0;
    const perDay = basic > 0 ? (basic / 30) : 0;
    const lopDeduction = Math.round(perDay * lopDays);

    const pf = Number(formData.pf) || 0;
    const esi = Number(formData.esi) || 0;
    const tds = Number(formData.tds) || 0;
    const otherDeductions = Number(formData.deductions) || 0;

    const totalDeductions = pf + esi + tds + otherDeductions + lopDeduction;
    const netSalary = Math.max(0, Math.round(gross - totalDeductions));

    return { gross, lopDeduction, totalDeductions, netSalary };
  }, [formData]);

  // Statistics
  const stats = useMemo(() => {
    const totalCount = payslips.length;
    const totalDisbursed = payslips.reduce((sum, p) => sum + (p.netSalary || 0), 0);
    const months = Array.from(new Set(payslips.map(p => p.month).filter(Boolean))).sort().reverse();
    return { totalCount, totalDisbursed, months };
  }, [payslips]);

  // Filtered List
  const filteredPayslips = useMemo(() => {
    return payslips.filter(p => {
      const matchSearch =
        !search.trim() ||
        p.employeeName?.toLowerCase().includes(search.toLowerCase()) ||
        p.staffId?.toLowerCase().includes(search.toLowerCase()) ||
        p.employeeId?.toLowerCase().includes(search.toLowerCase());

      const matchMonth = selectedMonth === 'all' || p.month === selectedMonth;

      return matchSearch && matchMonth;
    });
  }, [payslips, search, selectedMonth]);

  // Submit Generate Payslip
  const handleGenerateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.employeeId) {
      alert('Please select an employee');
      return;
    }

    try {
      setSubmitting(true);
      await API.post('/payslips/generate', {
        ...formData,
        netSalary: calculatedSalary.netSalary
      });

      setActionSuccess('Payslip generated and disbursed successfully!');
      setGenerateModalOpen(false);
      fetchData();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      alert(err.response?.data?.message || 'Error generating payslip');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Payslip
  const handleDelete = async (id, staffName) => {
    if (!window.confirm(`Delete payslip record for ${staffName}?`)) return;
    try {
      await API.delete(`/payslips/${id}`);
      setActionSuccess('Payslip record removed');
      fetchData();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      alert(err.response?.data?.message || 'Error deleting payslip');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
              Finance & Compensation
            </span>
            <span className="text-xs text-slate-400 font-medium">Native Payroll Gateway</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
            Staff Payslips & Payroll Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Auto-generate monthly salary slips, calculate LOP deductions from attendance, and disburse official PDF salary certificates.
          </p>
        </div>

        <button
          onClick={() => {
            const firstEmp = employees[0];
            const empId = firstEmp ? (firstEmp.employeeId || firstEmp.customEmployeeId) : '';
            handleEmployeeSelect(empId);
            setGenerateModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#DC2C2B] hover:bg-[#b82322] text-white rounded-xl text-xs font-bold shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Generate New Payslip</span>
        </button>
      </div>

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* KPI Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Disbursed Payslips</span>
          <div className="text-2xl font-black text-slate-900">{stats.totalCount} records</div>
          <span className="text-[11px] text-slate-500 font-medium">All historical salary slips</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Cumulative Net Disbursal</span>
          <div className="text-2xl font-black text-emerald-700">₹{stats.totalDisbursed.toLocaleString('en-IN')}</div>
          <span className="text-[11px] text-emerald-600/80 font-medium">Total bank settlement value</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">Active Staff Members</span>
          <div className="text-2xl font-black text-blue-700">{employees.length} Staff</div>
          <span className="text-[11px] text-blue-600/80 font-medium">Eligible for payroll</span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by staff name or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#DC2C2B]"
            />
          </div>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#DC2C2B]"
          >
            <option value="all">All Months</option>
            {stats.months.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <button
          onClick={fetchData}
          className="p-2 text-slate-500 hover:text-slate-800 bg-slate-50 rounded-xl border border-slate-200"
          title="Refresh"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Payslips Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center space-y-3">
            <LogoSpinner label="Loading staff payslips..." />
          </div>
        ) : filteredPayslips.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <CreditCard className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">No payslips found</h3>
            <p className="text-xs text-slate-400">Generate a new monthly payslip using the button above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Staff ID</th>
                  <th className="py-3 px-4">Employee Details</th>
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4 text-right">Basic Pay</th>
                  <th className="py-3 px-4 text-center">LOP Days</th>
                  <th className="py-3 px-4 text-right">Net Salary</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayslips.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {p.staffId || p.employeeId}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{p.employeeName}</div>
                      <div className="text-[11px] text-slate-400">{p.designation} • {p.department}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 font-bold">
                      {p.month}
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      ₹{(p.basicSalary || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {p.lopDays > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[10px] border border-rose-200">
                          {p.lopDays} days (-₹{p.lopDeduction || 0})
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-emerald-700 font-mono text-sm whitespace-nowrap">
                      ₹{(p.netSalary || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-[10px] uppercase">
                        {p.status || 'paid'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setSelectedSlip(p);
                            setPreviewModalOpen(true);
                          }}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View & Print</span>
                        </button>
                        <button
                          onClick={() => handleDelete(p._id, p.employeeName)}
                          className="p-1.5 text-rose-600 hover:text-rose-800 rounded-lg hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* GENERATE PAYSLIP MODAL */}
      {generateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 animate-scale-up space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-bold text-[#DC2C2B] uppercase tracking-wider">Payroll Processor</span>
                <h3 className="text-lg font-black text-slate-900">Generate Staff Payslip</h3>
              </div>
              <button onClick={() => setGenerateModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGenerateSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Select Employee *</label>
                  <select
                    value={formData.employeeId}
                    onChange={(e) => handleEmployeeSelect(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                  >
                    {employees.map(e => (
                      <option key={e._id} value={e.employeeId || e.customEmployeeId}>
                        {e.name} ({e.employeeId || e.customEmployeeId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Payroll Month (YYYY-MM) *</label>
                  <input
                    type="month"
                    required
                    value={formData.month}
                    onChange={(e) => setFormData({ ...formData, month: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* Earnings Breakdown */}
              <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200/80 space-y-3">
                <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider block">Gross Earnings</span>
                <div className="grid grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Basic Salary (₹)</label>
                    <input
                      type="number"
                      required
                      value={formData.basicSalary}
                      onChange={(e) => setFormData({ ...formData, basicSalary: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">HRA (₹)</label>
                    <input
                      type="number"
                      value={formData.hra}
                      onChange={(e) => setFormData({ ...formData, hra: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Allowances (₹)</label>
                    <input
                      type="number"
                      value={formData.allowances}
                      onChange={(e) => setFormData({ ...formData, allowances: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Incentives (₹)</label>
                    <input
                      type="number"
                      value={formData.incentive}
                      onChange={(e) => setFormData({ ...formData, incentive: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Deductions Breakdown */}
              <div className="bg-rose-50/60 p-4 rounded-xl border border-rose-200/80 space-y-3">
                <span className="text-xs font-bold text-rose-800 uppercase tracking-wider block">Deductions & LOP</span>
                <div className="grid grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">LOP Days (Unpaid)</label>
                    <input
                      type="number"
                      value={formData.lopDays}
                      onChange={(e) => setFormData({ ...formData, lopDays: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold text-rose-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">PF Deduction (₹)</label>
                    <input
                      type="number"
                      value={formData.pf}
                      onChange={(e) => setFormData({ ...formData, pf: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">ESI (₹)</label>
                    <input
                      type="number"
                      value={formData.esi}
                      onChange={(e) => setFormData({ ...formData, esi: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">TDS / Other (₹)</label>
                    <input
                      type="number"
                      value={formData.deductions}
                      onChange={(e) => setFormData({ ...formData, deductions: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Net Payable Summary */}
              <div className="p-4 bg-slate-900 text-white rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Net Payable Salary</span>
                  <span className="text-xs text-slate-300">
                    Gross: ₹{calculatedSalary.gross.toLocaleString('en-IN')} | Deductions: ₹{calculatedSalary.totalDeductions.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="text-2xl font-black font-mono text-emerald-400">
                  ₹{calculatedSalary.netSalary.toLocaleString('en-IN')}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setGenerateModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-[#DC2C2B] hover:bg-[#b82322] text-white rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Disburse & Issue Payslip</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINT / VIEW PAYSLIP MODAL */}
      {previewModalOpen && selectedSlip && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 animate-scale-up">
            <div className="sticky top-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 p-4 flex items-center justify-between z-10 print:hidden">
              <span className="text-xs font-bold text-slate-500 uppercase">Official Salary Certificate</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  onClick={() => setPreviewModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 bg-slate-100 rounded-xl"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Payslip Slip */}
            <div ref={printRef} className="p-8 space-y-6 text-slate-800">
              {/* Slip Header */}
              <div className="text-center border-b-2 border-slate-900 pb-5">
                <h2 className="text-xl font-black text-slate-900 tracking-tight uppercase">THE SM GROUPS</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  2nd Floor, Om Shiva Towers, Fairlands, Salem, Tamil Nadu - 636004
                </p>
                <div className="inline-block mt-2 px-3 py-1 bg-slate-100 rounded-lg text-xs font-black uppercase tracking-wider text-slate-900">
                  SALARY SLIP FOR {selectedSlip.month}
                </div>
              </div>

              {/* Employee Snapshot */}
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <div>Staff Name: <strong className="text-slate-900 font-bold">{selectedSlip.employeeName}</strong></div>
                  <div>Staff ID: <strong className="font-mono">{selectedSlip.staffId || selectedSlip.employeeId}</strong></div>
                  <div>Department: <strong>{selectedSlip.department || 'Operations'}</strong></div>
                </div>
                <div className="text-right">
                  <div>Designation: <strong>{selectedSlip.designation || 'Staff'}</strong></div>
                  <div>Payment Mode: <strong>{selectedSlip.paymentMode || 'Bank Transfer'}</strong></div>
                  <div>Disbursed On: <strong>{new Date(selectedSlip.generatedAt || selectedSlip.createdAt).toLocaleDateString('en-GB')}</strong></div>
                </div>
              </div>

              {/* Earnings vs Deductions Matrix */}
              <div className="grid grid-cols-2 gap-4 text-xs">
                {/* Earnings */}
                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <div className="bg-slate-100 p-2 font-bold uppercase text-[11px] text-slate-700">Earnings</div>
                  <div className="p-3 space-y-2">
                    <div className="flex justify-between">
                      <span>Basic Salary:</span>
                      <span className="font-mono font-bold">₹{(selectedSlip.basicSalary || 0).toLocaleString('en-IN')}</span>
                    </div>
                    {selectedSlip.hra > 0 && (
                      <div className="flex justify-between">
                        <span>HRA:</span>
                        <span className="font-mono">₹{selectedSlip.hra.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {selectedSlip.allowances > 0 && (
                      <div className="flex justify-between">
                        <span>Allowances:</span>
                        <span className="font-mono">₹{selectedSlip.allowances.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {selectedSlip.incentive > 0 && (
                      <div className="flex justify-between">
                        <span>Incentive:</span>
                        <span className="font-mono">₹{selectedSlip.incentive.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Deductions */}
                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <div className="bg-slate-100 p-2 font-bold uppercase text-[11px] text-slate-700">Deductions</div>
                  <div className="p-3 space-y-2">
                    {selectedSlip.lopDeduction > 0 && (
                      <div className="flex justify-between text-rose-700">
                        <span>LOP ({selectedSlip.lopDays} days):</span>
                        <span className="font-mono font-bold">-₹{selectedSlip.lopDeduction.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {selectedSlip.pf > 0 && (
                      <div className="flex justify-between">
                        <span>Provident Fund (PF):</span>
                        <span className="font-mono">₹{selectedSlip.pf.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {selectedSlip.esi > 0 && (
                      <div className="flex justify-between">
                        <span>ESI:</span>
                        <span className="font-mono">₹{selectedSlip.esi.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {selectedSlip.deductions > 0 && (
                      <div className="flex justify-between">
                        <span>Other Deductions:</span>
                        <span className="font-mono">₹{selectedSlip.deductions.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Net Pay Bar */}
              <div className="p-4 bg-slate-100 rounded-xl flex justify-between items-center border border-slate-300">
                <span className="text-xs font-black uppercase text-slate-800 tracking-wider">NET TAKE-HOME PAY:</span>
                <span className="text-xl font-black font-mono text-emerald-800">₹{(selectedSlip.netSalary || 0).toLocaleString('en-IN')}</span>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-6 pt-10 text-xs border-t border-slate-300 mt-6">
                <div>
                  <div className="font-bold">Employee Signature:</div>
                  <div className="w-40 h-8 border-b border-dashed border-slate-400 mt-4"></div>
                </div>
                <div className="text-right">
                  <div className="font-bold">For THE SM GROUPS:</div>
                  <div className="w-40 h-8 border-b border-dashed border-slate-400 mt-4 ml-auto"></div>
                  <div className="text-[10px] text-slate-400 mt-1">Authorized Payroll Officer</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PayslipManagement;
