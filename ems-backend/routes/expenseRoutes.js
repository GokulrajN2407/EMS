import express from 'express';
import {
  getExpensePolicy,
  getMyExpenses,
  createExpense,
  deleteExpense,
  getAllExpenses,
  updateExpenseStatus
} from '../controllers/expenseController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Employee routes
router.get('/policy', protect, getExpensePolicy);
router.get('/my', protect, getMyExpenses);
router.post('/', protect, createExpense);
router.delete('/:id', protect, deleteExpense);

// Admin routes
router.get('/', protect, adminOnly, getAllExpenses);
router.put('/:id/status', protect, adminOnly, updateExpenseStatus);

export default router;
