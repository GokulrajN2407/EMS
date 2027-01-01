import express from 'express';
import {
  getExpensePolicy,
  getMyExpenses,
  createExpense,
  deleteExpense,
  getAllExpenses,
  updateExpenseStatus
} from '../controllers/expenseController.js';
import { protect, accountantOrAdmin } from '../middleware/auth.js';

const router = express.Router();

// Employee routes
router.get('/policy', protect, getExpensePolicy);
router.get('/my', protect, getMyExpenses);
router.post('/', protect, createExpense);
router.delete('/:id', protect, deleteExpense);

// Admin & Accounts routes
router.get('/', protect, accountantOrAdmin, getAllExpenses);
router.put('/:id/status', protect, accountantOrAdmin, updateExpenseStatus);

export default router;
