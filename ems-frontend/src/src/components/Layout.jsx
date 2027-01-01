import React, { useContext, useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import toast from 'react-hot-toast';
import { 
  Users, 
  CheckSquare, 
  Trophy, 
  History, 
  LogOut, 
  User as UserIcon, 
  Menu, 
  X,
  LayoutDashboard,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Search,
  CreditCard,
  Calendar,
  Receipt,
  CalendarDays,
  ShieldAlert,
  FileCheck2,
  FileCheck,
  LifeBuoy,
  Banknote,
  ExternalLink,
  FileText,
  FileSpreadsheet,
  Sparkles,
  Target,
  Flame,
  GraduationCap,
  Truck,
  Building2,
  Package,
  Boxes,
  Tag,
  Bell,
  Calculator,
  ArrowRightLeft,
  Wrench,
  MessageSquare,
  ShoppingBag,
  QrCode
} from 'lucide-react';
import logoImg from '../assets/sm_groups_logo.png';
import FestivalCelebrationPopup from './FestivalCelebrationPopup';
import EmsAssistantWidget from './EmsAssistantWidget';
import SupportAlertPopup from './SupportAlertPopup';
import TeamAnnouncementPopup from './TeamAnnouncementPopup';
import MandatoryTaskReviewModal from './MandatoryTaskReviewModal';
import MandatoryDataRemarkModal from './MandatoryDataRemarkModal';
import FloatingTeamChat from './FloatingTeamChat';

const Layout = ({ children }) => {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [pendingSummary, setPendingSummary] = useState({ total: 0, leaves: 0, expenses: 0, complaints: 0, attendance: 0, npc: 0 });
  const [pendingForwards, setPendingForwards] = useState([]);
  const [pendingEstAccounts, setPendingEstAccounts] = useState({ count: 0, items: [] });
  const prevPendingEstCountRef = React.useRef(null);

  const isLeadApprover = user?.role === 'admin' || user?.employeeId === 'TSMG018';
  const isEstAccountsNotifier =
    user?.role === 'admin' ||
    String(user?.employeeId || user?.staffId || '').toUpperCase() === 'TSMG025' ||
    (user?.name || '').toLowerCase().includes('samaraj') ||
    /\bsam\b/i.test(user?.name || '') ||
    (user?.department || '').toLowerCase().includes('account') ||
    (user?.department || '').toLowerCase().includes('audit') ||
    (user?.designation || '').toLowerCase().includes('account') ||
    (user?.designation || '').toLowerCase().includes('audit');

  useEffect(() => {
    if (!isEstAccountsNotifier) return;
    let isMounted = true;
    const fetchPendingEstimations = async () => {
      try {
        const res = await API.get('/estimations/pending-accounts', { headers: { 'x-skip-cache': 'true' } });
        if (!isMounted) return;
        const count = Number(res.data?.count) || 0;
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        if (prevPendingEstCountRef.current !== null && count > prevPendingEstCountRef.current) {
          const newest = items[0];
          toast.success(
            newest
              ? `New estimation pending: ${newest.estimationNumber} (${newest.company?.name || 'Estimation'})`
              : `${count} estimation(s) ready for processing!`,
            { duration: 6000 }
          );
        }
        prevPendingEstCountRef.current = count;
        setPendingEstAccounts({ count, items });
      } catch {
        // silent
      }
    };
    fetchPendingEstimations();
    const interval = setInterval(fetchPendingEstimations, 25000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isEstAccountsNotifier, location.pathname]);

  useEffect(() => {
    if (!isLeadApprover) return;
    let isMounted = true;
    const fetchForwards = async () => {
      try {
        const res = await API.get('/leads/forward-requests', { headers: { 'x-skip-cache': 'true' } });
        if (isMounted && Array.isArray(res.data?.requests)) {
          setPendingForwards(res.data.requests);
        }
      } catch {
        // silent
      }
    };
    fetchForwards();
    const interval = setInterval(fetchForwards, 25000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isLeadApprover, location.pathname]);

  useEffect(() => {
    if (user?.role !== 'admin') return;
    let isMounted = true;
    const fetchPendingSummary = async () => {
      try {
        const res = await API.get('/dashboard/pending-summary', { headers: { 'x-skip-cache': 'true' } });
        if (isMounted && res.data) {
          setPendingSummary(res.data);
        }
      } catch (err) {
        // silent fail
      }
    };
    fetchPendingSummary();
    const interval = setInterval(fetchPendingSummary, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [user?.role, location.pathname]);

  const checkIsActive = (linkPath) => {
    if (!linkPath) return false;
    if (linkPath.includes('?')) {
      return (location.pathname + location.search) === linkPath;
    }
    return location.pathname === linkPath;
  };

  const handleLogout = () => {
    try {
      const uid = user?._id || user?.id || user?.employeeId || '';
      if (uid) sessionStorage.removeItem(`ems_support_popup_seen_${uid}`);
    } catch {
      // ignore
    }
    logout();
    navigate('/login');
  };

  const handlePayslipsClick = async (e) => {
    if (e) e.preventDefault();
    // Open a blank tab synchronously within user gesture to avoid popup blocker
    const newTab = window.open('about:blank', '_blank');
    try {
      const res = await API.get('/employees/payslips-sso');
      if (res.data?.ssoUrl) {
        if (newTab) {
          newTab.location.href = res.data.ssoUrl;
        } else {
          window.location.href = res.data.ssoUrl;
        }
        return;
      }
      throw new Error(res.data?.message || 'Billing portal did not return an SSO link');
    } catch (err) {
      if (newTab) newTab.close();
      let errMsg = err.response?.data?.message || err.message || 'Unable to connect to Billing Portal';
      if (typeof errMsg === 'string' && (errMsg.includes('502') || errMsg.includes('Bad Gateway') || errMsg.includes('<html'))) {
        errMsg = 'The Billing System backend is currently offline or unreachable (502 Bad Gateway). Please ensure billing-backend is running.';
      }
      console.error('Payslips SSO error:', errMsg);
      alert(`Could not open Payslips:\n${errMsg}`);
    }
  };

  const isAdmin = user?.role === 'admin';
  const isMarketingOrAdmin = 
    isAdmin || 
    user?.employeeId === 'TSMG018' ||
    user?.employeeId === 'TSMG002' ||
    (user?.department || '').toLowerCase().includes('marketing') || 
    (user?.department || '').toLowerCase().includes('sales') || 
    (user?.designation || '').toLowerCase().includes('marketing') || 
    (user?.designation || '').toLowerCase().includes('sales');

  const lowerName = (user?.name || '').toLowerCase();
  const isDeepakOrSatyarasu =
    user?.employeeId === 'TSMG018' ||
    user?.staffId === 'TSMG018' ||
    lowerName.includes('deepak') ||
    lowerName.includes('satya');

  const isDeepakOrAdmin =
    isAdmin ||
    user?.employeeId === 'TSMG018' ||
    user?.staffId === 'TSMG018' ||
    lowerName.includes('deepak');

  const isAccountant =
    user?.employeeId === 'TSMG025' ||
    user?.staffId === 'TSMG025' ||
    lowerName.includes('samaraj') ||
    (user?.department || '').toLowerCase().includes('account') ||
    (user?.designation || '').toLowerCase().includes('account');

  const isSalesOrDhanush = 
    isAdmin || 
    isAccountant ||
    user?.employeeId === 'TSMG018' ||
    user?.staffId === 'TSMG018' ||
    lowerName.includes('deepak') ||
    (user?.department || '').toLowerCase().includes('sales') || 
    (user?.department || '').toLowerCase().includes('mechanical') || 
    (user?.designation || '').toLowerCase().includes('mechanical') || 
    user?.employeeId === 'TSMG006' || 
    user?.staffId === 'TSMG006';

  const isCoiOrAdmin =
    isAdmin ||
    (user?.department || '').toLowerCase().includes('coi') ||
    (user?.department || '').toLowerCase().includes('information') ||
    (user?.department || '').toLowerCase().includes('hr') ||
    (user?.designation || '').toLowerCase().includes('hr') ||
    (user?.designation || '').toLowerCase().includes('pr') ||
    (user?.designation || '').toLowerCase().includes('information');

  const isItTeam =
    /\bit\b/i.test(user?.department || '') ||
    (user?.department || '').toLowerCase().includes('information') ||
    /\bit\b/i.test(user?.designation || '') ||
    (user?.designation || '').toLowerCase().includes('information');

  const isWarehouseOrDhanush = 
    isAdmin || 
    isDeepakOrSatyarasu ||
    (user?.department || '').toLowerCase().includes('warehouse') || 
    (user?.department || '').toLowerCase().includes('inventory') || 
    user?.employeeId === 'TSMG006' || 
    user?.staffId === 'TSMG006';

  // Organized Hierarchical Categories for Admin
  const adminSections = [
    {
      title: 'Overview',
      items: [
        { name: 'Dashboard', path: '/admin', icon: LayoutDashboard },
        { name: 'Attendance', path: '/admin/attendance', icon: Calendar },
        { name: 'Welders Attendance', path: '/admin/welders', icon: Wrench },
        { name: 'Tasks Board', path: '/admin/tasks', icon: CheckSquare },
        { name: 'Request Support', path: '/admin/support-requests', icon: LifeBuoy },
        { name: 'Team Chat', path: '/admin/chat', icon: MessageSquare },
      ]
    },
    {
      title: 'Billing & Sales',
      items: [
        { name: 'Invoices', path: '/admin/invoices', icon: FileText },
        { name: 'Quotations', path: '/admin/quotations', icon: FileSpreadsheet },
        { name: 'Marketing Leads', path: '/admin/leads', icon: Target },
        { name: 'COI Trainer Leads', path: '/admin/coi-leads', icon: GraduationCap },
        { name: 'Placement & Internship', path: '/admin/placement-leads', icon: Building2 },
        { name: 'Stove Media & Catalogue', path: '/admin/stoves', icon: Flame },
      ]
    },
    {
      title: 'Inventory & Stock',
      items: [
        { name: 'Operations Hub', path: '/admin/commerce-hub', icon: Boxes },
        { name: 'Flipkart Orders', path: '/admin/flipkart-orders', icon: ShoppingBag },
        { name: 'Products Catalog', path: '/admin/products', icon: Package },
        { name: 'Couriers & Shipments', path: '/admin/couriers', icon: Truck },
      ]
    },
    {
      title: 'Workforce & HR',
      items: [
        { name: 'Estimations', path: '/admin/estimations', icon: Calculator },
        { name: 'Department Heads', path: '/admin/department-heads', icon: Users },
        { name: 'Employees', path: '/admin/employees', icon: Users },
        { name: 'Requests & Claims', path: '/admin/requests', icon: FileCheck2 },
        { name: 'NPC Documents', path: '/admin/requests?tab=npc', icon: FileCheck },
        { name: 'Payslips Portal', path: '/admin/payslips', icon: Banknote },
        { name: 'ID Cards', path: '/admin/id-cards', icon: CreditCard },
        { name: 'Leaderboard', path: '/admin/performance', icon: Trophy },
      ]
    },
    {
      title: 'Organization & Logs',
      items: [
        { name: 'Companies (9 Entities)', path: '/admin/companies', icon: Building2 },
        { name: 'Office Assets', path: '/admin/assets', icon: QrCode },
        { name: 'Activity Logs', path: '/admin/logs', icon: History },
        { name: 'Memories Gallery', path: '/admin/memories', icon: Sparkles },
      ]
    }
  ];

  // Organized Hierarchical Categories for Employees
  const employeeSections = [
    {
      title: 'Daily Workspace',
      items: [
        { name: 'Dashboard', path: '/employee', icon: LayoutDashboard },
        { name: 'My Attendance', path: '/employee/attendance', icon: Calendar },
        ...(isAccountant ? [{ name: 'All Attendance', path: '/employee/all-attendance', icon: Users }] : []),
        ...(isDeepakOrAdmin || isAccountant ? [{ name: 'Welders Attendance', path: '/employee/welders', icon: Wrench }] : []),
        { name: 'My Tasks', path: '/employee/tasks', icon: CheckSquare },
        { name: 'Request Support', path: '/employee/support-requests', icon: LifeBuoy },
        { name: 'Team Chat', path: '/employee/chat', icon: MessageSquare },
      ]
    },
    {
      title: 'Sales & Products',
      items: [
        { name: 'Stove Media & Catalogue', path: '/employee/stoves', icon: Flame },
        ...(isMarketingOrAdmin ? [{ name: 'Marketing Leads', path: '/employee/leads', icon: Target }] : []),
        ...(isCoiOrAdmin ? [
          { name: 'COI Trainer Leads', path: '/employee/coi-leads', icon: GraduationCap },
          { name: 'Placement & Internship', path: '/employee/placement-leads', icon: Building2 },
        ] : []),
        ...(isSalesOrDhanush ? [
          { name: 'Invoices', path: '/employee/invoices', icon: FileText },
          { name: 'Quotations', path: '/employee/quotations', icon: FileSpreadsheet },
        ] : []),
        { name: 'Estimations', path: '/employee/estimations', icon: Calculator },
      ]
    },
    ...((isWarehouseOrDhanush || isItTeam) ? [{
      title: 'Inventory & Stock',
      items: [
        ...(isWarehouseOrDhanush ? [
          { name: 'Operations Hub', path: '/employee/commerce-hub', icon: Boxes },
          { name: 'Flipkart Orders', path: '/employee/flipkart-orders', icon: ShoppingBag },
          { name: 'Products Catalog', path: '/employee/products', icon: Package },
        ] : []),
        { name: 'Couriers & Shipments', path: '/employee/couriers', icon: Truck },
      ]
    }] : []),
    {
      title: 'HR & Self Service',
      items: [
        { name: 'Leave Requests', path: '/employee/leaves', icon: CalendarDays },
        { name: 'My Expenses', path: '/employee/expenses', icon: Receipt },
        ...(isAccountant ? [{ name: 'Employee Expenses', path: '/employee/all-expenses', icon: FileCheck2 }] : []),
        { name: 'File Complaint', path: '/employee/complaints', icon: ShieldAlert },
        { name: 'My Payslips', path: '/employee/payslips', icon: Banknote },
        { name: 'My ID Card', path: '/employee/id-card', icon: CreditCard },
        { name: 'NPC Document', path: '/employee/npc-document', icon: FileCheck },
        { name: 'Assign Team Task', path: '/employee/assign-tasks', icon: CheckSquare },
      ]
    },
    {
      title: 'Profile & Culture',
      items: [
        { name: 'My Profile', path: '/employee/profile', icon: UserIcon },
        { name: 'Memories', path: '/employee/memories', icon: Sparkles },
      ]
    }
  ];

  const sections = isAdmin ? adminSections : employeeSections;

  // Helper to render a navigation item cleanly with readable text-sm
  const renderNavItem = (link, isMobile = false) => {
    const Icon = link.icon;
    const isActive = checkIsActive(link.path);

    if (link.isSso) {
      return (
        <a
          key={link.name}
          href="#payslips"
          onClick={(e) => {
            if (isMobile) setMobileMenuOpen(false);
            handlePayslipsClick(e);
          }}
          rel="noopener noreferrer"
          className={`group flex items-center ${isCollapsed && !isMobile ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2.5'} rounded-xl text-sm transition-all duration-150 relative overflow-hidden text-slate-700 font-medium hover:bg-red-50/80 hover:text-[#DC2C2B] border border-transparent`}
          title={isCollapsed && !isMobile ? `${link.name} (Opens Billing Portal)` : undefined}
        >
          <div className="flex items-center gap-3">
            <Icon className="w-5 h-5 shrink-0 transition-colors text-slate-500 group-hover:text-[#DC2C2B]" />
            {(!isCollapsed || isMobile) && <span className="truncate">{link.name}</span>}
          </div>
          {(!isCollapsed || isMobile) && (
            <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-[#DC2C2B] transition-colors shrink-0" />
          )}
        </a>
      );
    }

    return (
      <Link
        key={link.path}
        to={link.path}
        onClick={() => isMobile && setMobileMenuOpen(false)}
        className={`group flex items-center ${isCollapsed && !isMobile ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2.5'} rounded-xl text-sm transition-all duration-150 relative overflow-hidden ${
          isActive
            ? 'bg-[#DC2C2B] text-white font-semibold shadow-sm shadow-[#DC2C2B]/20 border border-[#B91C1C]'
            : 'text-slate-700 font-medium hover:bg-red-50/80 hover:text-[#DC2C2B] border border-transparent'
        }`}
        title={isCollapsed && !isMobile ? link.name : undefined}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <Icon className={`w-5 h-5 shrink-0 transition-colors ${isActive ? 'text-white' : 'text-slate-500 group-hover:text-[#DC2C2B]'}`} />
            {isCollapsed && !isMobile && link.path === '/admin/requests' && pendingSummary.total > 0 && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#DC2C2B] rounded-full border-2 border-white" />
            )}
            {isCollapsed && !isMobile && isLeadApprover && (link.path === '/admin/leads' || link.path === '/employee/leads') && pendingForwards.length > 0 && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white" />
            )}
            {isCollapsed && !isMobile && isEstAccountsNotifier && (link.path === '/admin/estimations' || link.path === '/employee/estimations') && pendingEstAccounts.count > 0 && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-600 rounded-full border-2 border-white" />
            )}
          </div>
          {(!isCollapsed || isMobile) && <span className="truncate">{link.name}</span>}
        </div>
        {(!isCollapsed || isMobile) && (
          <div className="flex items-center gap-1.5 shrink-0">
            {link.path === '/admin/requests' && pendingSummary.total > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-tight ${
                isActive ? 'bg-white text-[#DC2C2B]' : 'bg-[#DC2C2B] text-white'
              }`}>
                {pendingSummary.total}
              </span>
            )}
            {isLeadApprover && (link.path === '/admin/leads' || link.path === '/employee/leads') && pendingForwards.length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-tight ${
                isActive ? 'bg-white text-[#DC2C2B]' : 'bg-amber-500 text-slate-950 font-black'
              }`}>
                {pendingForwards.length}
              </span>
            )}
            {isEstAccountsNotifier && (link.path === '/admin/estimations' || link.path === '/employee/estimations') && pendingEstAccounts.count > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-tight ${
                isActive ? 'bg-white text-[#DC2C2B]' : 'bg-blue-600 text-white'
              }`}>
                {pendingEstAccounts.count}
              </span>
            )}
            {link.path === '/admin/attendance' && pendingSummary.attendance > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                isActive ? 'bg-white text-slate-900' : 'bg-amber-500 text-slate-950 font-black'
              }`}>
                {pendingSummary.attendance}
              </span>
            )}
            {isActive && <ChevronRight className="w-4 h-4 text-white/90 shrink-0" />}
            {!isActive && <ChevronRight className="w-4 h-4 text-transparent group-hover:text-[#DC2C2B]/40 transition-colors shrink-0" />}
          </div>
        )}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 flex flex-col md:flex-row font-sans overflow-x-hidden md:h-screen md:overflow-hidden">
      
      {/* Collapsible Sidebar for Desktop */}
      <aside className={`hidden md:flex flex-col ${isCollapsed ? 'w-18 p-2.5' : 'w-72 p-3.5'} bg-white border-r border-slate-200/80 h-screen justify-between z-30 shrink-0 transition-all duration-200 ease-in-out select-none`}>
        <div className="flex flex-col flex-1 min-h-0 overflow-y-auto pr-0.5">
          {/* Header Branding */}
          <div className={`flex items-center ${isCollapsed ? 'flex-col gap-2 justify-center' : 'justify-between'} pb-4 mb-3 border-b border-slate-100`}>
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-12 h-12 rounded-2xl bg-white border-2 border-[#DC2C2B]/40 hover:border-[#DC2C2B] p-1 flex items-center justify-center shrink-0 shadow-sm hover:shadow-[0_0_16px_rgba(220,44,43,0.22)] transition-all">
                <img src={logoImg} alt="THE SM GROUPS" className="w-10 h-10 object-contain" />
              </div>
              {!isCollapsed && (
                <div className="truncate">
                  <h1 className="font-bold text-slate-900 text-base tracking-tight leading-none truncate">THE SM GROUPS</h1>
                </div>
              )}
            </div>
            
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-md transition-colors border border-slate-200/60"
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Navigation Links Grouped by Section */}
          <nav className="space-y-4">
            {sections.map((section, sIdx) => (
              <div key={section.title} className="space-y-1">
                {/* Section Header */}
                {!isCollapsed ? (
                  <div className={`px-3.5 ${sIdx > 0 ? 'pt-2.5' : 'pt-0.5'} pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400`}>
                    {section.title}
                  </div>
                ) : (
                  sIdx > 0 && <div className="my-2 border-t border-slate-100 mx-2" />
                )}

                {/* Section Items */}
                <div className="space-y-0.5">
                  {section.items.map((link) => renderNavItem(link))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* User Profile Card */}
        <div className="pt-3 mt-2 border-t border-slate-200">
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              <Link to={isAdmin ? '#' : '/employee/profile'} className="shrink-0">
                <div 
                  className="w-8 h-8 rounded-full bg-slate-950 text-white flex items-center justify-center font-bold text-xs shadow-sm hover:ring-2 hover:ring-slate-400 cursor-pointer transition-all"
                  title={`${user?.name} (${user?.role})`}
                >
                  {user?.name ? user.name[0].toUpperCase() : 'U'}
                </div>
              </Link>
              <button
                onClick={handleLogout}
                title="Logout"
                className="p-1.5 text-slate-700 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between p-2 rounded-xl bg-slate-100 border border-slate-300">
              <Link to={isAdmin ? '#' : '/employee/profile'} className="flex items-center gap-2.5 overflow-hidden hover:opacity-80 transition-opacity">
                <div className="w-8 h-8 rounded-full bg-slate-950 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                  {user?.name ? user.name[0].toUpperCase() : 'U'}
                </div>
                <div className="truncate">
                  <p className="text-xs font-bold text-slate-900 truncate leading-tight">{user?.name}</p>
                  <p className="text-[10px] text-slate-600 font-semibold capitalize">{user?.role} Account</p>
                </div>
              </Link>
              <button
                onClick={handleLogout}
                title="Logout"
                className="p-1.5 text-slate-700 hover:text-rose-700 hover:bg-rose-100 rounded-md transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Header Bar */}
      <header className="md:hidden bg-white border-b border-slate-200/80 px-4 py-3 sticky top-0 z-40 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-white border-2 border-[#DC2C2B]/40 rounded-2xl p-1 shadow-sm flex items-center justify-center shrink-0">
            <img src={logoImg} alt="THE SM GROUPS" className="w-10 h-10 object-contain" />
          </div>
          <div>
            <span className="font-extrabold text-base text-slate-900 tracking-tight block leading-none">THE SM GROUPS</span>
            <span className="text-xs text-[#DC2C2B] font-bold block mt-0.5">Enterprise Portal</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && pendingSummary.total > 0 && (
            <Link 
              to="/admin/requests" 
              className="p-1.5 text-slate-700 hover:text-slate-900 border border-slate-200/90 rounded-xl bg-slate-50 relative"
              title={`${pendingSummary.total} Pending Requests`}
            >
              <Bell className="w-5 h-5 text-[#DC2C2B]" />
              <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-[#DC2C2B] text-white text-[9px] font-bold shadow-xs">
                {pendingSummary.total}
              </span>
            </Link>
          )}

          <Link to={isAdmin ? '#' : '/employee/profile'} onClick={() => setMobileMenuOpen(false)} className="block shrink-0">
            {user?.profilePhoto ? (
              <img src={user.profilePhoto} alt={user?.name} className="w-7 h-7 rounded-full object-cover border border-slate-200 hover:ring-2 hover:ring-slate-300 transition-all cursor-pointer" />
            ) : (
              <div className="w-7 h-7 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center hover:ring-2 hover:ring-slate-300 transition-all cursor-pointer">
                {user?.name?.[0]}
              </div>
            )}
          </Link>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-slate-700 hover:text-slate-900 focus:outline-none border border-slate-200/90 rounded-xl bg-slate-50"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer / Slide-Up Bottom Sheet Overlay */}
      {mobileMenuOpen && (
        <div 
          className="md:hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col justify-end transition-opacity duration-200"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div 
            className="bg-white rounded-t-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl animate-slide-up border-t border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Grab handle indicator */}
            <div className="w-12 h-1 bg-slate-300 rounded-full mx-auto -mt-1 mb-2" />

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-white border border-slate-200/80 rounded-xl p-1 flex items-center justify-center shrink-0 shadow-2xs">
                  <img src={logoImg} alt="THE SM GROUPS" className="w-full h-full object-contain" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 leading-tight">THE SM GROUPS</h3>
                  <p className="text-[10px] text-[#DC2C2B] font-bold uppercase tracking-wider">Enterprise Navigation</p>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-xl bg-slate-100/80"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="space-y-4">
              {sections.map((section) => (
                <div key={section.title} className="space-y-1">
                  <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {section.title}
                  </div>
                  <div className="space-y-0.5">
                    {section.items.map((link) => renderNavItem(link, true))}
                  </div>
                </div>
              ))}
            </nav>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-slate-950 text-white flex items-center justify-center font-black text-xs">
                  {user?.name ? user.name[0].toUpperCase() : 'U'}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 leading-tight">{user?.name}</p>
                  <p className="text-[10px] text-slate-500 capitalize">{user?.role} Account</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-rose-50 border border-rose-200 text-rose-600 rounded-xl text-xs font-extrabold"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 md:h-full overflow-hidden">
        <FestivalCelebrationPopup user={user} />
        <main className="flex-1 p-3.5 sm:p-5 md:p-6 overflow-y-auto overflow-x-hidden min-w-0 max-w-7xl mx-auto w-full md:h-full pb-20 md:pb-6">
          {isEstAccountsNotifier && pendingEstAccounts.count > 0 && location.pathname !== '/admin/estimations' && location.pathname !== '/employee/estimations' && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-2.5 text-xs text-blue-950">
                <Bell className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  <strong>
                    {pendingEstAccounts.count} Estimation{pendingEstAccounts.count > 1 ? 's' : ''} Pending for Accounts Processing:
                  </strong>{' '}
                  {pendingEstAccounts.items[0]?.estimationNumber}
                  {pendingEstAccounts.items[0]?.company?.name ? ` · ${pendingEstAccounts.items[0].company.name}` : ''}
                  {pendingEstAccounts.items[0]?.grandTotal !== undefined
                    ? ` · ₹${(Number(pendingEstAccounts.items[0].grandTotal) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    : ''}
                </span>
              </div>
              <Link
                to={user?.role === 'admin' ? '/admin/estimations' : '/employee/estimations'}
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
              >
                Process Now
              </Link>
            </div>
          )}
          {isLeadApprover && pendingForwards.length > 0 && location.pathname !== '/admin/leads' && location.pathname !== '/employee/leads' && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-2 text-xs text-amber-950">
                <ArrowRightLeft className="w-4 h-4 text-[#DC2C2B] shrink-0" />
                <span>
                  <strong>{pendingForwards.length} Call Forward Request{pendingForwards.length > 1 ? 's' : ''} Pending Approval:</strong>{' '}
                  {pendingForwards[0]?.pendingForward?.requestedByName} → {pendingForwards[0]?.pendingForward?.targetEmployeeName}
                  {pendingForwards[0]?.pendingForward?.language ? ` (${pendingForwards[0].pendingForward.language})` : ''}
                </span>
              </div>
              <Link
                to={user?.role === 'admin' ? '/admin/leads' : '/employee/leads'}
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-[#DC2C2B] hover:bg-red-700 text-white text-xs font-bold shrink-0"
              >
                Review &amp; Approve
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Modern Fixed Mobile Bottom Tab Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-1.5 py-1.5 flex items-center justify-around select-none">
        {isAdmin ? (
          <>
            {/* Admin Bottom Tabs: 4 primary + More */}
            <Link
              to="/admin/attendance"
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                location.pathname === '/admin/attendance'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <Calendar className={`w-5 h-5 ${location.pathname === '/admin/attendance' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">Attendance</span>
            </Link>

            <Link
              to="/admin"
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                location.pathname === '/admin'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <LayoutDashboard className={`w-5 h-5 ${location.pathname === '/admin' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">Dashboard</span>
            </Link>

            <Link
              to="/admin/employees"
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                location.pathname === '/admin/employees'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <Users className={`w-5 h-5 ${location.pathname === '/admin/employees' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">Employees</span>
            </Link>

            <Link
              to="/admin/payslips"
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                location.pathname === '/admin/payslips'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <Banknote className={`w-5 h-5 ${location.pathname === '/admin/payslips' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">Payslips</span>
            </Link>

            <button
              onClick={() => setMobileMenuOpen(true)}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                ['/admin/id-cards', '/admin/performance', '/admin/logs', '/admin/tasks'].includes(location.pathname) || mobileMenuOpen
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <Menu className={`w-5 h-5 ${['/admin/id-cards', '/admin/performance', '/admin/logs'].includes(location.pathname) || mobileMenuOpen ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">More</span>
            </button>
          </>
        ) : (
          <>
            {/* Employee Bottom Tabs: All 5 tabs */}
            <Link
              to="/employee/attendance"
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                location.pathname === '/employee/attendance'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <Calendar className={`w-5 h-5 ${location.pathname === '/employee/attendance' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">Attendance</span>
            </Link>

            <Link
              to="/employee"
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                location.pathname === '/employee'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <LayoutDashboard className={`w-5 h-5 ${location.pathname === '/employee' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">Dashboard</span>
            </Link>

            <Link
              to="/employee/payslips"
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                location.pathname === '/employee/payslips'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <Banknote className={`w-5 h-5 ${location.pathname === '/employee/payslips' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">Payslips</span>
            </Link>

            <Link
              to="/employee/leaves"
              className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl flex-1 transition-all ${
                location.pathname === '/employee/leaves'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <CalendarDays className={`w-5 h-5 ${location.pathname === '/employee/leaves' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none whitespace-nowrap">Leave Request</span>
            </Link>

            <Link
              to="/employee/profile"
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl flex-1 transition-all ${
                location.pathname === '/employee/profile'
                  ? 'text-[#DC2C2B] font-extrabold bg-red-50/80 scale-[1.02]'
                  : 'text-slate-700 hover:text-slate-950 font-semibold'
              }`}
            >
              <UserIcon className={`w-5 h-5 ${location.pathname === '/employee/profile' ? 'text-[#DC2C2B]' : 'text-slate-600'}`} />
              <span className="text-[10px] tracking-tight mt-0.5 leading-none">Profile</span>
            </Link>
          </>
        )}
      </div>

      {/* Mandatory Task Review Popup for Assigner (Approve / Revise required) */}
      <MandatoryTaskReviewModal />

      {/* Mandatory Missing Data Remark Popup for Support Request Creator */}
      <MandatoryDataRemarkModal />

      {/* Support Request Login Alert Popup */}
      <SupportAlertPopup />

      {/* Targeted Team Announcement Popup */}
      <TeamAnnouncementPopup />

      {/* Floating WhatsApp-style Team Chat Widget */}
      <FloatingTeamChat />

      {/* Built-in Live EMS Chatbot Assistant (Zero External API Key) */}
      <EmsAssistantWidget />
    </div>
  );
};

export default Layout;
