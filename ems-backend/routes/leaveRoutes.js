import express from 'express';
import {
  getMyLeaves,
  createLeave,
  deleteLeave,
  getAllLeaves,
  updateLeaveStatus,
  updateLeavePayAllocation
} from '../controllers/leaveController.js';
import { protect, adminOnly, accountantOrAdmin } from '../middleware/auth.js';

const router = express.Router();

// Employee routes
router.get('/my', protect, getMyLeaves);
router.post('/', protect, createLeave);
router.delete('/:id', protect, deleteLeave);

// Admin / Accountant Routes
router.get('/', protect, accountantOrAdmin, getAllLeaves);
router.put('/:id/status', protect, adminOnly, updateLeaveStatus);
router.put('/:id/pay-allocation', protect, adminOnly, updateLeavePayAllocation);

export default router;
