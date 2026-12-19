import express from 'express';
import {
  getPayslips,
  getMyPayslips,
  getPayslipById,
  generatePayslip,
  deletePayslip
} from '../controllers/payslipController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

// Employee personal payslip view
router.get('/my-payslips', getMyPayslips);
router.get('/history', getMyPayslips);

// Admin payslip management
router.get('/', adminOnly, getPayslips);
router.post('/generate', adminOnly, generatePayslip);
router.get('/:id', getPayslipById);
router.delete('/:id', adminOnly, deletePayslip);

export default router;
