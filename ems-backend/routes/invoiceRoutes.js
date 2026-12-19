import express from 'express';
import {
  getInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  getNextInvoiceNumber
} from '../controllers/invoiceController.js';
import { protect, salesOrAdmin, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Allow authenticated users with sales/admin rights to access invoices
router.use(protect);

router.get('/next-number', salesOrAdmin, getNextInvoiceNumber);

router.route('/')
  .get(salesOrAdmin, getInvoices)
  .post(salesOrAdmin, createInvoice);

router.route('/:id')
  .get(salesOrAdmin, getInvoiceById)
  .put(salesOrAdmin, updateInvoice)
  .delete(adminOnly, deleteInvoice);

export default router;
