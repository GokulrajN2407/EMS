import express from 'express';
import {
  getNextEstimationNumber,
  createEstimation,
  getEstimations,
  getEstimationById,
  updateEstimation,
  deleteEstimation,
  downloadEstimationPdf,
  teamHeadAction,
  accountsAction
} from '../controllers/estimationController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Accessible to all authenticated users
router.use(protect);

router.get('/next-number', getNextEstimationNumber);
router.route('/')
  .get(getEstimations)
  .post(createEstimation);

router.patch('/:id/team-head-action', teamHeadAction);
router.patch('/:id/accounts-action', accountsAction);
router.get('/:id/pdf', downloadEstimationPdf);

router.route('/:id')
  .get(getEstimationById)
  .put(updateEstimation)
  .delete(deleteEstimation);

export default router;
