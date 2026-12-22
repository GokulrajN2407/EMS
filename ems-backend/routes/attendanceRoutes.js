import express from 'express';
import multer from 'multer';
import path from 'path';
import { protect, adminOnly, kioskOrAdmin, accountantOrAdmin } from '../middleware/auth.js';
import {
  checkIn,
  checkOut,
  revertCheckOut,
  getTodayAttendance,
  getMyAttendanceHistory,
  getAdminAttendance,
  getAttendancePhoto,
  triggerAutoCheckOut,
  submitRegularizationRequest,
  getMyRegularizationRequests,
  getAdminRegularizationRequests,
  reviewRegularizationRequest,
  kioskVerifyQr,
  kioskCheckInSync,
  getKioskConfig,
  updateKioskConfig
} from '../controllers/attendanceController.js';

const router = express.Router();

// Multer memory storage configuration for file upload (Max 15MB, all image formats supported)
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|heic|heif|avif|bmp|tiff?|gif|jfif|dng|svg)$/i;
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB Max
  fileFilter: (req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const extOk = IMAGE_EXT_REGEX.test(file.originalname || '');
    if (mime.startsWith('image/') || extOk || mime === 'application/octet-stream') {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Please upload an image photo file.'), false);
    }
  }
});

// Employee Routes
router.post('/check-in', protect, upload.single('photo'), checkIn);
router.post('/check-out', protect, checkOut);
router.post('/revert-check-out', protect, revertCheckOut);
router.get('/today', protect, getTodayAttendance);
router.get('/my-history', protect, getMyAttendanceHistory);
router.post('/regularization-request', protect, submitRegularizationRequest);
router.get('/my-regularization-requests', protect, getMyRegularizationRequests);

// Secure Photo Stream
router.get('/photo/:attendanceId', protect, getAttendancePhoto);

// Admin / Accountant Routes
router.get('/admin', protect, accountantOrAdmin, getAdminAttendance);
router.post('/auto-checkout', protect, adminOnly, triggerAutoCheckOut);
router.get('/admin/regularization-requests', protect, accountantOrAdmin, getAdminRegularizationRequests);
router.put('/admin/regularization-requests/:id', protect, adminOnly, reviewRegularizationRequest);

// Smart Kiosk / ESP32-CAM Bridge Routes
router.post('/kiosk/verify-qr', kioskOrAdmin, kioskVerifyQr);
router.post('/kiosk/checkin', kioskOrAdmin, upload.single('photo'), kioskCheckInSync);
router.post('/sync', kioskOrAdmin, upload.single('photo'), kioskCheckInSync);
router.get('/kiosk/config', protect, adminOnly, getKioskConfig);
router.put('/kiosk/config', protect, adminOnly, updateKioskConfig);

export default router;
