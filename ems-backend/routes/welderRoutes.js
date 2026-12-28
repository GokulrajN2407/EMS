import express from 'express';
import path from 'path';
import multer from 'multer';
import {
  WELDERS_UPLOAD_DIR,
  protectWelder,
  welderLogin,
  getWelderToday,
  welderCheckIn,
  welderCheckOut,
  welderUploadStovePhoto,
  setWelderLogin,
  getWeekSettings,
  updateWeekSettings,
  getWelders,
  createWelder,
  updateWelder,
  getDailyAttendance,
  saveDailyAttendance,
  getAdvances,
  createAdvance,
  updateAdvance,
  updateAdvanceStatus,
  deleteAdvance,
  getWeeklySummary,
  markWeekPaid,
  downloadWelderReportPDF
} from '../controllers/welderController.js';
import { protect, deepakOrAdmin } from '../middleware/auth.js';

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, WELDERS_UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    cb(null, `welder_${Date.now()}_${Math.round(Math.random() * 1e6)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const extOk = /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif|jfif)$/i.test(file.originalname || '');
    if (mime.startsWith('image/') || extOk) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for welder attendance photo.'), false);
    }
  }
});

const handlePhotoUpload = (req, res, next) => {
  upload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'photo2', maxCount: 1 }
  ])(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Photo upload error.' });
    }
    next();
  });
};

const proofUpload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const extOk = /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif|jfif|pdf)$/i.test(file.originalname || '');
    if (mime.startsWith('image/') || mime === 'application/pdf' || extOk) {
      cb(null, true);
    } else {
      cb(new Error('Only image or PDF files are allowed for payment proof.'), false);
    }
  }
});

const handleProofUpload = (req, res, next) => {
  proofUpload.single('proof')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Proof upload error.' });
    }
    next();
  });
};

const router = express.Router();

// --- Public Welder Self-Service Auth ---
router.post('/auth/login', welderLogin);

// --- Welder Self Check-In / Check-Out Portal ---
router.get('/self/today', protectWelder, getWelderToday);
router.post('/self/check-in', protectWelder, handlePhotoUpload, welderCheckIn);
router.post('/self/check-out', protectWelder, handlePhotoUpload, welderCheckOut);
router.post('/self/stove-photo', protectWelder, handlePhotoUpload, welderUploadStovePhoto);

// --- Admin / Deepak Protected Management Routes ---
router.use(protect);
router.use(deepakOrAdmin);

// Week Cycle Settings (Mon-Sat / Sun-Sat)
router.get('/settings', getWeekSettings);
router.put('/settings', updateWeekSettings);

// Daily Attendance
router.get('/attendance', getDailyAttendance);
router.post('/attendance', handlePhotoUpload, saveDailyAttendance);

// Advance Ledger
router.get('/advances', getAdvances);
router.post('/advances', createAdvance);
router.put('/advances/:id', updateAdvance);
router.patch('/advances/:id/status', updateAdvanceStatus);
router.delete('/advances/:id', deleteAdvance);

// Weekly Saturday Settlement & PDF Reports
router.get('/weekly-summary', getWeeklySummary);
router.post('/weekly-summary/mark-paid', handleProofUpload, markWeekPaid);
router.get('/report/pdf', downloadWelderReportPDF);

// Welder Roster CRUD
router.route('/')
  .get(getWelders)
  .post(createWelder);

router.patch('/:id/login', setWelderLogin);

router.route('/:id')
  .put(updateWelder);

export default router;
