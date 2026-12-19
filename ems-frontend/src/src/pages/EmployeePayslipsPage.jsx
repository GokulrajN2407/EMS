import React, { useState, useEffect, useRef } from 'react';
import API from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { useAuth } from '../context/AuthContext';
import {
  CreditCard,
  Download,
  Printer,
  Eye,
  CheckCircle2,
  Calendar,
  AlertCircle,
  FileCheck2,
  RefreshCw,
  X
} from 'lucide-react';

const EmployeePayslipsPage = () => {
  const { user } = useAuth();
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlip, setSelectedSlip] = useState(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const printRef = useRef(null);

  const fetchMyPayslips = async () => {
    try {
      setLoading(true);
      const res = await API.get('/payslips/my-payslips');
      if (res.data?.data) {
        setPayslips(res.data.data);
      }
    } catch (err) {
      console.error('Error fetching personal payslips:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyPayslips();
  }, []);

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
              Personal Finance
            </span>
            <span className="text-xs text-slate-400 font-medium">Verified Payroll Records</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
            My Salary Slips & Payslips
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            View and download your monthly salary slips, tax deductions, and official payment receipts.
          </p>
        </div>

        <button
          onClick={fetchMyPayslips}
          className="p-2 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors self-start md:self-auto"
          title="Refresh"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Payslips List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center space-y-3">
            <LogoSpinner label="Retrieving your salary slips..." />
          </div>
        ) : payslips.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <CreditCard className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">No payslips found</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              No salary slips have been disbursed yet for your employee account ({user?.employeeId || user?.staffId}). Please contact HR or Payroll.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {payslips.map((slip) => (
              <div
                key={slip._id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 font-black shrink-0">
                    <FileCheck2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <h4 className="font-black text-slate-900 text-sm">{slip.month} Salary Slip</h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-800">
                        {slip.status || 'paid'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Disbursed on {new Date(slip.generatedAt || slip.createdAt).toLocaleDateString('en-GB')} via {slip.paymentMode || 'Bank Transfer'}
                    </p>
                    <div className="text-[11px] text-slate-400">
                      Basic: ₹{(slip.basicSalary || 0).toLocaleString('en-IN')}
                      {slip.lopDays > 0 && ` • LOP: ${slip.lopDays} days`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-5">
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Take-Home Pay</span>
                    <span className="text-lg font-black font-mono text-emerald-700">
                      ₹{(slip.netSalary || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedSlip(slip);
                      setPreviewModalOpen(true);
                    }}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View & Download</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* OFFICIAL SALARY CERTIFICATE MODAL */}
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
              <div className="text-center border-b-2 border-slate-900 pb-5">
                <h2 className="text-xl font-black text-slate-900 tracking-tight uppercase">THE SM GROUPS</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  2nd Floor, Om Shiva Towers, Fairlands, Salem, Tamil Nadu - 636004
                </p>
                <div className="inline-block mt-2 px-3 py-1 bg-slate-100 rounded-lg text-xs font-black uppercase tracking-wider text-slate-900">
                  SALARY SLIP FOR {selectedSlip.month}
                </div>
              </div>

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

              <div className="grid grid-cols-2 gap-4 text-xs">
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

              <div className="p-4 bg-slate-100 rounded-xl flex justify-between items-center border border-slate-300">
                <span className="text-xs font-black uppercase text-slate-800 tracking-wider">NET TAKE-HOME PAY:</span>
                <span className="text-xl font-black font-mono text-emerald-800">₹{(selectedSlip.netSalary || 0).toLocaleString('en-IN')}</span>
              </div>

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

export default EmployeePayslipsPage;
