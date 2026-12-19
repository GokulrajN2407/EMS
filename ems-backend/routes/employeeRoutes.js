import express from 'express';
import {
  getEmployees,
  getMyProfile,
  getEmployeeById,
  getEmployeePhoto,
  verifyEmployee,
  createEmployee,
  updateEmployee,
  updateEmployeeStatus,
  deleteEmployee,
  generateEmployeeQR,
  generateAllEmployeeQRs,
  compressAllEmployeePhotos,
  getEmployeePayslipSso,
  getBillingPortalSso,
  syncSingleEmployeeToBilling,
  syncAllEmployeesToBilling
} from '../controllers/employeeController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Staff list for invoice creators and dropdowns
router.get('/all', protect, getEmployees);

// Public route for QR verification
router.get('/verify/:employeeId', verifyEmployee);

// Public route for employee profile photo
router.get('/photo/:id', getEmployeePhoto);
router.get('/:id/photo', getEmployeePhoto);

// Employee self-profile route (must be before /:id to avoid param conflict)
router.get('/me', protect, getMyProfile);

// 1-Click SSO Portal redirect for logged in user (invoices, quotations, payslips)
router.get('/payslips-sso', protect, getEmployeePayslipSso);
router.get('/billing-payslip-url', protect, getEmployeePayslipSso);
router.get('/billing-portal-url', protect, getBillingPortalSso);
router.get('/billing-portal', protect, getBillingPortalSso);

// Protected Admin routes
router.post('/generate-all-qrs', protect, adminOnly, generateAllEmployeeQRs);
router.post('/compress-photos', protect, adminOnly, compressAllEmployeePhotos);
router.post('/sync-all-billing', protect, adminOnly, syncAllEmployeesToBilling);
router.post('/:id/sync-billing', protect, adminOnly, syncSingleEmployeeToBilling);

router.route('/')
  .get(protect, adminOnly, getEmployees)
  .post(protect, adminOnly, createEmployee);

router.route('/:id')
  .get(protect, adminOnly, getEmployeeById)
  .put(protect, adminOnly, updateEmployee)
  .delete(protect, adminOnly, deleteEmployee);

router.patch('/:id/status', protect, adminOnly, updateEmployeeStatus);
router.post('/:id/generate-qr', protect, adminOnly, generateEmployeeQR);

export default router;
