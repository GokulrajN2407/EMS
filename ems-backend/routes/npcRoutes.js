import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { protect, adminOnly } from '../middleware/auth.js';
import {
  uploadNpcDocument,
  getMyNpcDocument,
  getAllNpcDocuments,
  getNpcStats,
  updateNpcStatus,
  serveNpcFile,
  deleteNpcDocument,
  NPC_UPLOAD_DIR
} from '../controllers/npcController.js';

const router = express.Router();

// Multer disk storage configuration for NPC Documents
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, NPC_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
    const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const empId = req.user?.employeeId || 'STAFF';
    const uniqueSuffix = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
    cb(null, `NPC_${empId}_${uniqueSuffix}_${cleanBase}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB Max for high-res certificates & scanned PDFs
  fileFilter: (req, file, cb) => {
    const mimetype = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.heic', '.bmp'];
    
    if (mimetype === 'application/pdf' || mimetype.startsWith('image/') || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF documents and image files (PNG, JPG, WEBP) are allowed.'), false);
    }
  }
});

// Safe Multer upload wrapper
const handleNpcUpload = (req, res, next) => {
  upload.single('document')(req, res, (err) => {
    if (err) {
      console.warn('NPC Multer error:', err.message);
      return res.status(400).json({ message: err.message || 'File upload failed.' });
    }
    next();
  });
};

// 1. Employee / Admin Upload
router.post('/upload', protect, handleNpcUpload, uploadNpcDocument);

// 2. Employee: Get My Document
router.get('/my', protect, getMyNpcDocument);

// 3. Admin: Get Stats
router.get('/stats', protect, adminOnly, getNpcStats);

// 4. Admin: Get All Documents / Roster Status
router.get('/', protect, adminOnly, getAllNpcDocuments);

// 5. Admin: Update Status (Approve / Reject)
router.patch('/:id/status', protect, adminOnly, updateNpcStatus);

// 6. Delete Document
router.delete('/:id', protect, deleteNpcDocument);

// 7. Stream Document File (inline preview / download)
router.get('/file/:filename', protect, serveNpcFile);

export default router;
