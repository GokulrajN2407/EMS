import express from 'express';
import multer from 'multer';
import path from 'path';
import {
  checkDuplicateLead,
  createLead,
  getLeads,
  getLeadStats,
  getLeadById,
  updateLead,
  addLeadInteraction,
  deleteLead,
  getMarketingEmployees,
  bulkAssignLeads,
  bulkForwardLeads,
  checkBulkDuplicatePhones,
  getLeadLocations,
  getTodayCallingNumber,
  setTodayCallingNumber,
  getCallingNumberLogs,
  forwardLead,
  getPendingForwardRequests,
  reviewForwardRequest,
  uploadLeadBill,
  deleteLeadBill,
  uploadLeadPaymentProof,
  deleteLeadPaymentProof,
  LEAD_BILLS_DIR,
  LEAD_PAYMENTS_DIR
} from '../controllers/leadController.js';
import { protect, marketingOrAdmin, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Multer storage for Lead Confirmed Order Bills / Invoices
const billDiskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, LEAD_BILLS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
    const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const unique = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
    cb(null, `BILL_${unique}_${cleanName}${ext}`);
  }
});

const uploadBill = multer({
  storage: billDiskStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.heic', '.doc', '.docx'];
    if (file.mimetype.includes('pdf') || file.mimetype.startsWith('image/') || allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF documents and image files (PNG, JPG, WebP) are allowed.'), false);
    }
  }
}).single('bill');

const handleBillUpload = (req, res, next) => {
  uploadBill(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'File upload error.' });
    }
    next();
  });
};

// Multer storage for Lead Payment Confirmation Proofs (Screenshots, UPI receipts, bank transfers)
const paymentProofDiskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, LEAD_PAYMENTS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const unique = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
    cb(null, `PAYMENT_${unique}_${cleanName}${ext}`);
  }
});

const uploadPaymentProof = multer({
  storage: paymentProofDiskStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.heic'];
    if (file.mimetype.includes('pdf') || file.mimetype.startsWith('image/') || allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (PNG, JPG, WebP) and PDF receipts are allowed for payment proof.'), false);
    }
  }
}).single('paymentProof');

const handlePaymentProofUpload = (req, res, next) => {
  uploadPaymentProof(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'File upload error.' });
    }
    next();
  });
};

// All routes require valid JWT authentication and Marketing/Admin access
router.use(protect);
router.use(marketingOrAdmin);

// Pre-submission duplicate check
router.get('/check-duplicate', checkDuplicateLead);

// Marketing team staff directory for filters & assignment
router.get('/marketing-employees', getMarketingEmployees);

// Dashboard KPIs and conversion stats
router.get('/stats', getLeadStats);

// Unique customer locations for searchable city dropdown
router.get('/locations', getLeadLocations);

// Daily Calling Numbers
router.get('/calling-number/today', getTodayCallingNumber);
router.post('/calling-number/today', setTodayCallingNumber);
router.get('/calling-number/logs', getCallingNumberLogs);

// Pending Forward Requests (Admin / TSMG018 approval queue)
router.get('/forward-requests', getPendingForwardRequests);

// Lead Collection
router.post('/bulk-check-duplicates', checkBulkDuplicatePhones);
router.post('/bulk-assign', bulkAssignLeads);
router.post('/bulk-forward', bulkForwardLeads);
router.route('/')
  .get(getLeads)
  .post(createLead);

// Lead Specific Actions
router.route('/:id')
  .get(getLeadById)
  .put(updateLead)
  .delete(adminOnly, deleteLead);

// Record customer discussion / interaction history
router.post('/:id/interactions', addLeadInteraction);

// Forward lead to another marketing employee (e.g. language transfer)
router.post('/:id/forward', forwardLead);
router.post('/:id/forward/review', reviewForwardRequest);

// Order Confirmed Bill upload and deletion
router.post('/:id/bill', handleBillUpload, uploadLeadBill);
router.delete('/:id/bill', deleteLeadBill);

// Order Payment Proof upload and deletion
router.post('/:id/payment-proof', handlePaymentProofUpload, uploadLeadPaymentProof);
router.delete('/:id/payment-proof', deleteLeadPaymentProof);

export default router;

