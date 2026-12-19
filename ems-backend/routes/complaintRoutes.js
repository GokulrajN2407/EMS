import express from 'express';
import {
  getMyComplaints,
  createComplaint,
  getAllComplaints,
  updateComplaintStatus
} from '../controllers/complaintController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Employee routes
router.get('/my', protect, getMyComplaints);
router.post('/', protect, createComplaint);

// Admin routes
router.get('/', protect, adminOnly, getAllComplaints);
router.put('/:id/status', protect, adminOnly, updateComplaintStatus);

export default router;
