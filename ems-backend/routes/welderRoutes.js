import express from 'express';
import path from 'path';
import multer from 'multer';
import {
  WELDERS_UPLOAD_DIR,
  getWeekSettings,
  updateWeekSettings,
  getWelders,
  createWelder,
  updateWelder,
  getDailyAttendance,
  saveDailyAttendance,
  getAdvances,
  createAdvance,
  updateAdvanceStatus,
  deleteAdvance,
  getWeeklySummary,
  markWeekPaid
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

const router = express.Router();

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
router.patch('/advances/:id/status', updateAdvanceStatus);
router.delete('/advances/:id', deleteAdvance);

// Weekly Saturday Settlement
router.get('/weekly-summary', getWeeklySummary);
router.post('/weekly-summary/mark-paid', markWeekPaid);

// Welder Roster CRUD
router.route('/')
  .get(getWelders)
  .post(createWelder);

router.route('/:id')
  .put(updateWelder);

export default router;
