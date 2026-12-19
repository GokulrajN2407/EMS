import React, { useEffect, useState, useContext } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { 
  CheckSquare, 
  Clock, 
  CheckCircle2, 
  Award, 
  QrCode,
  ArrowRight,
  ClipboardList,
  LogOut,
  Building2,
  Calendar,
  Sparkles,
  MapPin,
  Check,
  Receipt,
  CalendarDays,
  ShieldAlert,
  Banknote,
  FileText,
  FileSpreadsheet,
  Calculator
} from 'lucide-react';
import ShippingCalculatorModal from '../components/ShippingCalculatorModal';

const EmployeeDashboard = () => {
  const { user, refreshUser } = useContext(AuthContext);
  const [tasks, setTasks] = useState([]);
  const [todayData, setTodayData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isCalcOpen, setIsCalcOpen] = useState(false);

  const isSalesOrDhanush = 
    user?.role === 'admin' || 
    (user?.department || '').toLowerCase().includes('sales') || 
    (user?.department || '').toLowerCase().includes('mechanical') || 
    (user?.designation || '').toLowerCase().includes('mechanical') || 
    user?.employeeId === 'TSMG006' || 
    user?.staffId === 'TSMG006';

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [tasksRes, attendanceRes] = await Promise.all([
        API.get('/tasks/employee'),
        API.get('/attendance/today').catch(() => ({ data: { attendance: null } }))
      ]);
      setTasks(tasksRes.data);
      setTodayData(attendanceRes.data?.attendance || null);
    } catch (err) {
      console.error('Failed to load employee dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (refreshUser) refreshUser();
    fetchDashboardData();
  }, [refreshUser]);

  const assignedCount = tasks.length;
  const pendingCount = tasks.filter(t => t.status === 'In Progress' || t.status === 'Pending Review' || t.status === 'Pending').length;
  const completedCount = tasks.filter(t => t.status === 'Completed').length;

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in pb-12">
      {/* Pure White SaaS Executive Welcome Banner */}
      <div className="bg-white text-slate-900 border border-slate-200/90 rounded-2xl p-4 sm:p-5 pl-5 sm:pl-6 shadow-xs space-y-3.5 relative overflow-hidden transition-all duration-200">
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#DC2C2B]" />
        
        <div className="flex items-start justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3.5 min-w-0">
            {user?.profilePhoto ? (
              <img 
                src={user.profilePhoto} 
                alt={user?.name} 
                className="w-12 h-12 rounded-full object-cover border-2 border-slate-200 shadow-2xs shrink-0" 
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center text-sm border border-slate-200 shadow-2xs shrink-0">
                {user?.name?.[0]?.toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug truncate">
                Welcome back, {user?.name}
              </h1>
              <p className="text-xs font-semibold text-slate-700 leading-tight">
                {user?.designation || 'Staff Member'}
              </p>
              <p className="text-xs text-slate-600 font-medium leading-tight mt-1 flex items-center gap-1.5 flex-wrap">
                <span>{user?.department}</span>
                <span className="text-slate-400">•</span>
                <span className="font-mono font-bold px-2 py-0.5 rounded-md border bg-slate-50 text-slate-900 border-slate-200 shadow-2xs text-[11px]">ID: {user?.employeeId}</span>
              </p>
            </div>
          </div>

          <span className={`px-2.5 py-1 rounded-md text-xs font-semibold tracking-tight border shrink-0 inline-flex items-center gap-1.5 shadow-2xs ${
            todayData && !todayData.checkOut 
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
              : todayData?.checkOut
              ? 'bg-slate-100 text-slate-800 border-slate-200'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              todayData && !todayData.checkOut ? 'bg-emerald-500 animate-pulse' : todayData?.checkOut ? 'bg-slate-500' : 'bg-amber-500'
            }`} />
            {todayData && !todayData.checkOut ? 'On Duty' : todayData?.checkOut ? 'Shift Done' : 'Not Checked In'}
          </span>
        </div>

        {/* Action Controls Bar */}
        <div className="flex items-center gap-2 pt-3 border-t border-slate-100 flex-wrap relative z-10">
          {!todayData ? (
            <Link 
              to="/employee/attendance" 
              className="bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none shadow-xs transition-all hover:scale-[1.02] active:scale-95"
            >
              <CheckSquare className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Check In</span>
            </Link>
          ) : !todayData.checkOut ? (
            <Link 
              to="/employee/attendance" 
              className="bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs font-bold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none shadow-xs transition-all hover:scale-[1.02] active:scale-95"
            >
              <LogOut className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Check Out</span>
            </Link>
          ) : (
            <Link 
              to="/employee/attendance" 
              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none transition-colors shadow-2xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>Shift Done</span>
            </Link>
          )}

          <Link 
            to="/employee/tasks" 
            className="bg-white hover:bg-slate-50 text-slate-800 hover:text-slate-900 border border-slate-300 hover:border-slate-400 text-xs font-semibold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none shadow-2xs transition-all hover:scale-[1.02] active:scale-95"
          >
            <CheckSquare className="w-3.5 h-3.5 text-slate-600" />
            <span>Tasks</span>
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-mono font-bold shadow-2xs">
                {pendingCount}
              </span>
            )}
          </Link>

          <Link 
            to={`/verify/${user?.employeeId}`} 
            target="_blank" 
            className="bg-white hover:bg-slate-50 text-slate-800 hover:text-slate-900 border border-slate-300 hover:border-slate-400 text-xs font-semibold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none shadow-2xs transition-all hover:scale-[1.02] active:scale-95"
          >
            <QrCode className="w-3.5 h-3.5 text-slate-600" />
            <span>ID Badge</span>
          </Link>

          <Link 
            to="/employee/payslips" 
            className="bg-white hover:bg-slate-50 text-slate-800 hover:text-slate-900 border border-slate-300 hover:border-slate-400 text-xs font-semibold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none shadow-2xs transition-all hover:scale-[1.02] active:scale-95"
          >
            <Banknote className="w-3.5 h-3.5 text-slate-600" />
            <span>Payslips</span>
          </Link>

          <Link
            to="/employee/calculator"
            className="bg-red-50 hover:bg-red-100 text-[#DC2C2B] border border-red-200 text-xs font-bold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none shadow-2xs transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
            title="Open Full-Page Shiprocket Delivery Charge Calculator"
          >
            <Calculator className="w-3.5 h-3.5 text-[#DC2C2B]" />
            <span>Delivery Calc</span>
          </Link>

          {isSalesOrDhanush && (
            <>
              <Link 
                to="/employee/invoices" 
                className="bg-rose-50 hover:bg-rose-100 text-[#DC2C2B] border border-rose-200 text-xs font-bold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none shadow-2xs transition-all hover:scale-[1.02] active:scale-95"
              >
                <FileText className="w-3.5 h-3.5 text-[#DC2C2B]" />
                <span>Invoices</span>
              </Link>

              <Link 
                to="/employee/quotations" 
                className="bg-rose-50 hover:bg-rose-100 text-[#DC2C2B] border border-rose-200 text-xs font-bold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 flex-1 sm:flex-none shadow-2xs transition-all hover:scale-[1.02] active:scale-95"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#DC2C2B]" />
                <span>Quotations</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* KPI Grid with Admin-Style Cards & Icon Badges (Reduced by 10%) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {/* Assigned */}
        <div className="bg-white rounded-xl p-3.5 sm:p-4 border-2 border-slate-300 hover:border-slate-900 hover:shadow-md transition-all duration-200 group flex flex-col justify-between cursor-pointer">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">Assigned</span>
            <div className="w-9 h-9 rounded-lg bg-slate-950 text-white flex items-center justify-center shadow-md shadow-slate-950/25 shrink-0 group-hover:scale-105 transition-transform">
              <CheckSquare className="w-4.5 h-4.5 text-amber-400" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">{assignedCount}</div>
            <p className="text-[11px] font-semibold text-slate-700 mt-0.5 truncate">Total objectives</p>
          </div>
        </div>

        {/* Pending */}
        <div className="bg-white rounded-xl p-3.5 sm:p-4 border-2 border-slate-300 hover:border-slate-900 hover:shadow-md transition-all duration-200 group flex flex-col justify-between cursor-pointer">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">Pending</span>
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-md shadow-amber-500/30 shrink-0 group-hover:scale-105 transition-transform">
              <Clock className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">{pendingCount}</div>
            <p className="text-[11px] font-semibold text-slate-700 mt-0.5 truncate">Awaiting action</p>
          </div>
        </div>

        {/* Completed */}
        <div className="bg-white rounded-xl p-3.5 sm:p-4 border-2 border-slate-300 hover:border-slate-900 hover:shadow-md transition-all duration-200 group flex flex-col justify-between cursor-pointer">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">Completed</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/30 shrink-0 group-hover:scale-105 transition-transform">
              <CheckCircle2 className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">{completedCount}</div>
            <p className="text-[11px] font-semibold text-slate-700 mt-0.5 truncate">Tasks delivered</p>
          </div>
        </div>

        {/* My Points */}
        <div className="bg-white rounded-xl p-3.5 sm:p-4 border-2 border-slate-300 hover:border-slate-900 hover:shadow-md transition-all duration-200 group flex flex-col justify-between cursor-pointer">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">My Points</span>
            <div className="w-9 h-9 rounded-lg bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-600/30 shrink-0 group-hover:scale-105 transition-transform">
              <Award className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">
              {user?.totalPoints || 0} <span className="text-xs font-bold text-purple-700 uppercase">pts</span>
            </div>
            <p className="text-[11px] font-semibold text-slate-700 mt-0.5 truncate">Performance score</p>
          </div>
        </div>
      </div>

      {/* Employee Quick Services Hub */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${isSalesOrDhanush ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-3.5 sm:gap-4`}>
        {/* Invoices & Quotations for Sales & Dhanush */}
        {isSalesOrDhanush && (
          <>
            <Link
              to="/employee/invoices"
              className="bg-white rounded-xl p-4 sm:p-5 border border-rose-200 shadow-2xs hover:border-[#DC2C2B] hover:shadow-xs transition-all group flex items-start gap-3.5 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-12 h-12 bg-rose-50 rounded-bl-full flex items-start justify-end p-1.5 pointer-events-none">
                <span className="text-[9px] font-black uppercase text-[#DC2C2B]">Sales</span>
              </div>
              <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200/80 text-[#DC2C2B] group-hover:bg-[#DC2C2B] group-hover:text-white group-hover:border-[#DC2C2B] flex items-center justify-center shrink-0 transition-all shadow-2xs">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between pr-4">
                  <h3 className="font-bold text-sm text-slate-900 group-hover:text-[#DC2C2B] transition-colors">
                    My Invoices
                  </h3>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[#DC2C2B] group-hover:translate-x-0.5 transition-all" />
                </div>
                <p className="text-xs font-medium text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                  Manage billing invoices, track payments & download branded PDFs.
                </p>
              </div>
            </Link>

            <Link
              to="/employee/quotations"
              className="bg-white rounded-xl p-4 sm:p-5 border border-rose-200 shadow-2xs hover:border-[#DC2C2B] hover:shadow-xs transition-all group flex items-start gap-3.5 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-12 h-12 bg-rose-50 rounded-bl-full flex items-start justify-end p-1.5 pointer-events-none">
                <span className="text-[9px] font-black uppercase text-[#DC2C2B]">Sales</span>
              </div>
              <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200/80 text-[#DC2C2B] group-hover:bg-[#DC2C2B] group-hover:text-white group-hover:border-[#DC2C2B] flex items-center justify-center shrink-0 transition-all shadow-2xs">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between pr-4">
                  <h3 className="font-bold text-sm text-slate-900 group-hover:text-[#DC2C2B] transition-colors">
                    My Quotations
                  </h3>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[#DC2C2B] group-hover:translate-x-0.5 transition-all" />
                </div>
                <p className="text-xs font-medium text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                  Create price quotes, review rate estimates & track approvals.
                </p>
              </div>
            </Link>
          </>
        )}
        {/* Payslips */}
        <Link
          to="/employee/payslips"
          className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs hover:border-slate-400 hover:shadow-xs transition-all group flex items-start gap-3.5"
        >
          <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 group-hover:bg-[#DC2C2B] group-hover:text-white group-hover:border-[#DC2C2B] flex items-center justify-center shrink-0 transition-all shadow-2xs">
            <Banknote className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-[#DC2C2B] transition-colors">
                My Payslips
              </h3>
              <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[#DC2C2B] group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-xs font-medium text-slate-600 mt-1 line-clamp-2 leading-relaxed">
              View & download monthly salary slips and payment history.
            </p>
          </div>
        </Link>

        {/* Expenses */}
        <Link
          to="/employee/expenses"
          className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs hover:border-slate-400 hover:shadow-xs transition-all group flex items-start gap-3.5"
        >
          <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 group-hover:bg-[#DC2C2B] group-hover:text-white group-hover:border-[#DC2C2B] flex items-center justify-center shrink-0 transition-all shadow-2xs">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-[#DC2C2B] transition-colors">
                My Expenses
              </h3>
              <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[#DC2C2B] group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-xs font-medium text-slate-600 mt-1 line-clamp-2 leading-relaxed">
              Submit business expense bills & track reimbursements.
            </p>
          </div>
        </Link>

        {/* Leave Requests */}
        <Link
          to="/employee/leaves"
          className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs hover:border-slate-400 hover:shadow-xs transition-all group flex items-start gap-3.5"
        >
          <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 group-hover:bg-[#DC2C2B] group-hover:text-white group-hover:border-[#DC2C2B] flex items-center justify-center shrink-0 transition-all shadow-2xs">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-[#DC2C2B] transition-colors">
                Leave Requests
              </h3>
              <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[#DC2C2B] group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-xs font-medium text-slate-600 mt-1 line-clamp-2 leading-relaxed">
              Apply for leaves & monitor annual quota balance.
            </p>
          </div>
        </Link>

        {/* Complaints & Support */}
        <Link
          to="/employee/complaints"
          className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs hover:border-slate-400 hover:shadow-xs transition-all group flex items-start gap-3.5"
        >
          <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 group-hover:bg-[#DC2C2B] group-hover:text-white group-hover:border-[#DC2C2B] flex items-center justify-center shrink-0 transition-all shadow-2xs">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-[#DC2C2B] transition-colors">
                Submit Complaint
              </h3>
              <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[#DC2C2B] group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-xs font-medium text-slate-600 mt-1 line-clamp-2 leading-relaxed">
              Report workplace grievances confidentially or anonymously.
            </p>
          </div>
        </Link>
      </div>

      {/* Recent Assigned Tasks Section Card */}
      <div className="bg-white rounded-2xl border-2 border-slate-300 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b-2 border-slate-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-950 text-white rounded-xl shadow-xs">
              <ClipboardList className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h3 className="font-black text-base text-slate-950 tracking-tight">Recent Tasks Assigned to You</h3>
              <p className="text-xs text-slate-800 font-bold">Complete assigned work & request Admin approval</p>
            </div>
          </div>

          <Link to="/employee/tasks" className="text-xs font-black text-slate-950 hover:text-indigo-600 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors">
            See All <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <LogoSpinner label="Syncing your portal..." />
        ) : tasks.length === 0 ? (
          <div className="text-center py-12 space-y-2 bg-slate-100/70 rounded-2xl border-2 border-dashed border-slate-300">
            <CheckSquare className="w-10 h-10 text-slate-400 mx-auto" />
            <h4 className="text-sm font-black text-slate-950">No active tasks assigned</h4>
            <p className="text-xs font-bold text-slate-800">Your manager will assign new objectives here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.slice(0, 4).map((task) => (
              <div 
                key={task._id} 
                className="p-4 rounded-2xl bg-white border border-slate-300 hover:border-slate-900 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-extrabold text-sm text-slate-950 leading-snug">{task.title}</h4>
                    <span className="font-mono text-xs font-black text-amber-950 bg-amber-100 px-2.5 py-0.5 rounded-md border border-amber-400 inline-flex items-center gap-1">
                      <Award className="w-3 h-3 text-amber-700" />
                      +{task.points} Pts
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 line-clamp-1 font-bold">{task.description}</p>
                  <div className="flex items-center gap-2 text-xs text-slate-700 font-bold">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Calendar className="w-3.5 h-3.5 text-slate-600" />
                      Due: {new Date(task.dueDate).toLocaleDateString('en-GB')}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center justify-end">
                  <span className={
                    task.status === 'Completed' ? 'badge-success' :
                    task.status === 'In Progress' ? 'badge-info' :
                    task.status === 'Pending Review' ? 'badge-purple' :
                    'badge-warning'
                  }>
                    <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                    {task.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default EmployeeDashboard;

