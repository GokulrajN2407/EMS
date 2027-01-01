import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  getNextInvoiceNumber,
  markInvoiceAsPaid,
  cancelInvoice,
  approveQuotation,
  rejectQuotation,
  updateApprovalPhoto,
  uploadApprovalPhoto,
  updateRequirementStatus
} from '../controllers/invoiceController.js';
import { protect, salesOrAdmin, adminOnly } from '../middleware/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const INVOICE_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'invoices');
fs.mkdirSync(INVOICE_UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, INVOICE_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `approval-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) return cb(null, true);
    return cb(new Error('Only image files are allowed'), false);
  }
});

const router = express.Router();

// Allow authenticated users with sales/admin rights to access invoices
router.use(protect);

router.get('/next-number', salesOrAdmin, getNextInvoiceNumber);
router.post('/upload-approval-photo', salesOrAdmin, upload.single('photo'), uploadApprovalPhoto);

router.route('/')
  .get(salesOrAdmin, getInvoices)
  .post(salesOrAdmin, createInvoice);

router.patch('/:id/paid', salesOrAdmin, markInvoiceAsPaid);
router.patch('/:id/cancel', salesOrAdmin, cancelInvoice);
router.patch('/:id/approve-quotation', adminOnly, approveQuotation);
router.patch('/:id/reject-quotation', adminOnly, rejectQuotation);
router.patch('/:id/approval-photo', salesOrAdmin, updateApprovalPhoto);
router.patch('/:id/requirement-status', salesOrAdmin, updateRequirementStatus);

router.route('/:id')
  .get(salesOrAdmin, getInvoiceById)
  .put(salesOrAdmin, updateInvoice)
  .delete(adminOnly, deleteInvoice);

export default router;
