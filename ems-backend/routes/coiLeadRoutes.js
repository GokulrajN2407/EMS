import express from 'express';
import {
  getCoiLeads,
  getCoiLeadStats,
  getCoiLeadById,
  createCoiLead,
  updateCoiLead,
  addCoiInteraction,
  deleteCoiLead,
  getCoiEmployees
} from '../controllers/coiLeadController.js';
import { protect, coiOrAdmin } from '../middleware/auth.js';

const router = express.Router();

// All COI leads routes are protected
router.use(protect);
router.use(coiOrAdmin);

// Stats & Employee dropdown helper
router.get('/stats', getCoiLeadStats);
router.get('/employees', getCoiEmployees);

// CRUD operations on COI Leads
router.route('/')
  .get(getCoiLeads)
  .post(createCoiLead);

router.route('/:id')
  .get(getCoiLeadById)
  .put(updateCoiLead)
  .delete(deleteCoiLead);

// Follow-up interaction log route
router.post('/:id/interactions', addCoiInteraction);

export default router;
