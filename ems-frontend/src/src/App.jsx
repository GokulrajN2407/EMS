import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { CompanyProvider } from './store/CompanyContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

// Auto-reload once if a stale cached tab requests an old Vite chunk hash after deployment
const lazy = (importer) =>
  React.lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      const msg = String(error?.message || error || '');
      const isChunkError =
        msg.includes('Failed to fetch dynamically imported module') ||
        msg.includes('Importing a module script failed') ||
        msg.includes('Loading chunk');
      if (isChunkError) {
        const lastReload = Number(sessionStorage.getItem('ems_chunk_reload_at') || 0);
        if (Date.now() - lastReload > 10000) {
          sessionStorage.setItem('ems_chunk_reload_at', String(Date.now()));
          window.location.reload();
          return new Promise(() => {});
        }
      }
      throw error;
    }
  });

// Public Pages (Eagerly Loaded for Immediate First Paint)
import HomePage from './pages/HomePage';
import Login from './pages/Login';

// Lazy Loaded Pages (Code-Split for 20X Faster Initial Page Load)
const PublicVerification = lazy(() => import('./pages/PublicVerification'));
const QRScannerPage = lazy(() => import('./pages/QRScannerPage'));

// Admin Pages - EMS Core
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const EstimationPage = lazy(() => import('./pages/EstimationPage'));
const SupportRequestPage = lazy(() => import('./pages/SupportRequestPage'));
const TeamChatPage = lazy(() => import('./pages/TeamChatPage'));
const DepartmentHeadsPage = lazy(() => import('./pages/DepartmentHeadsPage'));
const AdminMarketingLeads = lazy(() => import('./pages/AdminMarketingLeads'));
const EmployeeManagement = lazy(() => import('./pages/EmployeeManagement'));
const TaskManagement = lazy(() => import('./pages/TaskManagement'));
const PerformanceLeaderboard = lazy(() => import('./pages/PerformanceLeaderboard'));
const ActivityLogsPage = lazy(() => import('./pages/ActivityLogsPage'));
const AttendanceManagement = lazy(() => import('./pages/AttendanceManagement'));
const AdminRequestsHub = lazy(() => import('./pages/AdminRequestsHub'));
const KioskAttendancePage = lazy(() => import('./pages/KioskAttendancePage'));

// Admin Pages - Unified Billing Modules (from Billing Frontend)
const AdminInvoices = lazy(() => import('./pages/admin/AdminInvoices'));
const QuotationManagement = lazy(() => import('./pages/admin/QuotationManagement'));
const FlipkartInventory = lazy(() => import('./pages/admin/FlipkartInventory'));
const CompanyManagement = lazy(() => import('./pages/admin/CompanyManagement'));
const PayslipManagement = lazy(() => import('./pages/admin/PayslipManagement'));
const ProductManagement = lazy(() => import('./pages/admin/ProductManagement'));
const CategoryManagement = lazy(() => import('./pages/admin/CategoryManagement'));
const CommerceHubPage = lazy(() => import('./pages/admin/CommerceHubPage'));
const FlipkartOrdersPage = lazy(() => import('./pages/FlipkartOrdersPage'));
const StockSectionPage = lazy(() => import('./pages/admin/StockSectionPage'));
const CouriersPage = lazy(() => import('./pages/admin/CouriersPage'));
const EmployeeBillingContainer = lazy(() => import('./pages/EmployeeBillingContainer'));

// Employee Pages - EMS Core
const EmployeeDashboard = lazy(() => import('./pages/EmployeeDashboard'));
const EmployeeMarketingLeads = lazy(() => import('./pages/EmployeeMarketingLeads'));
const EmployeeMyTasks = lazy(() => import('./pages/EmployeeMyTasks'));
const EmployeeProfilePage = lazy(() => import('./pages/EmployeeProfilePage'));
const EmployeeAttendance = lazy(() => import('./pages/EmployeeAttendance'));
const EmployeeExpenses = lazy(() => import('./pages/EmployeeExpenses'));
const EmployeeLeaveRequest = lazy(() => import('./pages/EmployeeLeaveRequest'));
const EmployeeComplaints = lazy(() => import('./pages/EmployeeComplaints'));
const EmployeeNpcDocumentPage = lazy(() => import('./pages/EmployeeNpcDocumentPage'));

// Staff / Employee Billing Pages (from Billing Frontend)
const CreateInvoice = lazy(() => import('./pages/staff/InvoiceTemplateEditor'));
const MyInvoices = lazy(() => import('./pages/staff/MyInvoices'));
const MyQuotations = lazy(() => import('./pages/staff/MyQuotations'));
const PayslipHistory = lazy(() => import('./pages/staff/PayslipHistory'));

// Common / Shared Pages
const IDCardsPage = lazy(() => import('./pages/IDCardsPage'));
const MemoryGalleryPage = lazy(() => import('./pages/MemoryGalleryPage'));
const StoveMediaCataloguePage = lazy(() => import('./pages/StoveMediaCataloguePage'));
const CoiTrainerLeadsPage = lazy(() => import('./pages/CoiTrainerLeadsPage'));
const PlacementLeadsPage = lazy(() => import('./pages/PlacementLeadsPage'));
const AssetManagementPage = lazy(() => import('./pages/admin/AssetManagementPage'));
const PublicAssetView = lazy(() => import('./pages/PublicAssetView'));
const WeldersAttendancePage = lazy(() => import('./pages/WeldersAttendancePage'));
const WelderSelfPortalPage = lazy(() => import('./pages/WelderSelfPortalPage'));

import LogoSpinner from './components/LogoSpinner';
import ErrorBoundary from './components/ErrorBoundary';

// Fallback Page Loader with Full-Screen Bull Preloader
const PageLoader = () => (
  <LogoSpinner fullScreen={true} label="Opening page module..." />
);

function App() {
  return (
    <ErrorBoundary>
      <Toaster position="top-right" toastOptions={{ duration: 3200 }} />
      <AuthProvider>
        <CompanyProvider>
          <Router>
            <Suspense fallback={<PageLoader />}>
              <Routes>
              {/* Public Routes (No Auth Needed) */}
              <Route path="/" element={<HomePage />} />
              <Route path="/verify/:employeeId" element={<PublicVerification />} />
              <Route path="/asset/:assetId" element={<PublicAssetView />} />
              <Route path="/scan" element={<QRScannerPage />} />
              <Route path="/login" element={<Login />} />
              <Route path="/welder" element={<WelderSelfPortalPage />} />

              {/* Protected Admin Routes */}
              <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                <Route path="/admin" element={<Layout><AdminDashboard /></Layout>} />
                <Route path="/admin/estimations" element={<Layout><EstimationPage /></Layout>} />
                <Route path="/admin/support-requests" element={<Layout><SupportRequestPage /></Layout>} />
                <Route path="/admin/chat" element={<Layout><TeamChatPage /></Layout>} />
                <Route path="/admin/department-heads" element={<Layout><DepartmentHeadsPage /></Layout>} />
                <Route path="/admin/leads" element={<Layout><AdminMarketingLeads /></Layout>} />
                <Route path="/admin/coi-leads" element={<Layout><CoiTrainerLeadsPage /></Layout>} />
                <Route path="/admin/placement-leads" element={<Layout><PlacementLeadsPage /></Layout>} />
                <Route path="/admin/invoices" element={<Layout><AdminInvoices /></Layout>} />
                <Route path="/admin/invoices/new" element={<Layout><CreateInvoice /></Layout>} />
                <Route path="/admin/invoices/edit/:id" element={<Layout><CreateInvoice /></Layout>} />
                <Route path="/admin/quotations" element={<Layout><QuotationManagement /></Layout>} />
                <Route path="/admin/quotations/new" element={<Layout><CreateInvoice isQuotation={true} /></Layout>} />
                <Route path="/admin/quotations/edit/:id" element={<Layout><CreateInvoice isQuotation={true} /></Layout>} />
                <Route path="/admin/inventory" element={<Layout><FlipkartInventory /></Layout>} />
                <Route path="/admin/commerce-hub" element={<Layout><CommerceHubPage /></Layout>} />
                <Route path="/admin/flipkart-orders" element={<Layout><FlipkartOrdersPage /></Layout>} />
                <Route path="/admin/stock/open" element={<Layout><StockSectionPage section="open" /></Layout>} />
                <Route path="/admin/stock/sales" element={<Layout><StockSectionPage section="sales" /></Layout>} />
                <Route path="/admin/stock/current" element={<Layout><StockSectionPage section="current" /></Layout>} />
                <Route path="/admin/stock/requirements" element={<Layout><StockSectionPage section="requirements" /></Layout>} />
                <Route path="/admin/stock/transit" element={<Layout><StockSectionPage section="transit" /></Layout>} />
                <Route path="/admin/couriers" element={<Layout><CouriersPage /></Layout>} />
                <Route path="/admin/products" element={<Layout><ProductManagement /></Layout>} />
                <Route path="/admin/categories" element={<Layout><CategoryManagement /></Layout>} />
                <Route path="/admin/companies" element={<Layout><CompanyManagement /></Layout>} />
                <Route path="/admin/assets" element={<Layout><AssetManagementPage /></Layout>} />
                <Route path="/admin/employees" element={<Layout><EmployeeManagement /></Layout>} />
                <Route path="/admin/id-cards" element={<Layout><IDCardsPage /></Layout>} />
                <Route path="/admin/attendance" element={<Layout><AttendanceManagement /></Layout>} />
                <Route path="/admin/kiosk" element={<Layout><KioskAttendancePage /></Layout>} />
                <Route path="/admin/tasks" element={<Layout><TaskManagement /></Layout>} />
                <Route path="/admin/requests" element={<Layout><AdminRequestsHub /></Layout>} />
                <Route path="/admin/npc-documents" element={<Layout><AdminRequestsHub defaultTab="npc" /></Layout>} />
                <Route path="/admin/performance" element={<Layout><PerformanceLeaderboard /></Layout>} />
                <Route path="/admin/logs" element={<Layout><ActivityLogsPage /></Layout>} />
                <Route path="/admin/payslips" element={<Layout><PayslipManagement /></Layout>} />
                <Route path="/admin/memories" element={<Layout><MemoryGalleryPage /></Layout>} />
                <Route path="/admin/stoves" element={<Layout><StoveMediaCataloguePage isAdmin={true} /></Layout>} />
                <Route path="/admin/welders" element={<Layout><WeldersAttendancePage /></Layout>} />
              </Route>

              {/* Protected Employee Routes */}
              <Route element={<ProtectedRoute allowedRoles={['employee']} />}>
                <Route path="/employee" element={<Layout><EmployeeDashboard /></Layout>} />
                <Route path="/employee/commerce-hub" element={<Layout><CommerceHubPage /></Layout>} />
                <Route path="/employee/flipkart-orders" element={<Layout><FlipkartOrdersPage /></Layout>} />
                <Route path="/employee/products" element={<Layout><ProductManagement /></Layout>} />
                <Route path="/employee/stock/open" element={<Layout><StockSectionPage section="open" /></Layout>} />
                <Route path="/employee/stock/sales" element={<Layout><StockSectionPage section="sales" /></Layout>} />
                <Route path="/employee/stock/current" element={<Layout><StockSectionPage section="current" /></Layout>} />
                <Route path="/employee/stock/requirements" element={<Layout><StockSectionPage section="requirements" /></Layout>} />
                <Route path="/employee/stock/transit" element={<Layout><StockSectionPage section="transit" /></Layout>} />
                <Route path="/employee/couriers" element={<Layout><CouriersPage /></Layout>} />
                <Route path="/employee/leads" element={<Layout><EmployeeMarketingLeads /></Layout>} />
                <Route path="/employee/coi-leads" element={<Layout><CoiTrainerLeadsPage /></Layout>} />
                <Route path="/employee/placement-leads" element={<Layout><PlacementLeadsPage /></Layout>} />
                <Route path="/employee/stoves" element={<Layout><StoveMediaCataloguePage isAdmin={false} /></Layout>} />
                <Route path="/employee/estimations" element={<Layout><EstimationPage /></Layout>} />
                <Route path="/employee/support-requests" element={<Layout><SupportRequestPage /></Layout>} />
                <Route path="/employee/chat" element={<Layout><TeamChatPage /></Layout>} />
                <Route path="/employee/assign-tasks" element={<Layout><TaskManagement /></Layout>} />
                <Route path="/employee/invoices" element={<Layout><MyInvoices /></Layout>} />
                <Route path="/employee/invoices/new" element={<Layout><CreateInvoice /></Layout>} />
                <Route path="/employee/invoices/edit/:id" element={<Layout><CreateInvoice /></Layout>} />
                <Route path="/employee/quotations" element={<Layout><MyQuotations /></Layout>} />
                <Route path="/employee/quotations/new" element={<Layout><CreateInvoice isQuotation={true} /></Layout>} />
                <Route path="/employee/quotations/edit/:id" element={<Layout><CreateInvoice isQuotation={true} /></Layout>} />
                <Route path="/employee/attendance" element={<Layout><EmployeeAttendance /></Layout>} />
                <Route path="/employee/all-attendance" element={<Layout><AttendanceManagement /></Layout>} />
                <Route path="/employee/id-card" element={<Layout><IDCardsPage /></Layout>} />
                <Route path="/employee/tasks" element={<Layout><EmployeeMyTasks /></Layout>} />
                <Route path="/employee/expenses" element={<Layout><EmployeeExpenses /></Layout>} />
                <Route path="/employee/all-expenses" element={<Layout><AdminRequestsHub expensesOnly={true} /></Layout>} />
                <Route path="/employee/leaves" element={<Layout><EmployeeLeaveRequest /></Layout>} />
                <Route path="/employee/complaints" element={<Layout><EmployeeComplaints /></Layout>} />
                <Route path="/employee/payslips" element={<Layout><PayslipHistory /></Layout>} />
                <Route path="/employee/profile" element={<Layout><EmployeeProfilePage /></Layout>} />
                <Route path="/employee/npc-document" element={<Layout><EmployeeNpcDocumentPage /></Layout>} />
                <Route path="/employee/memories" element={<Layout><MemoryGalleryPage /></Layout>} />
                <Route path="/employee/welders" element={<Layout><WeldersAttendancePage /></Layout>} />
              </Route>

              {/* Default Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Router>
      </CompanyProvider>
    </AuthProvider>
  </ErrorBoundary>
);
}

export default App;
