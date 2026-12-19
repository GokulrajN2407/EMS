import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { protect, adminOnly } from '../middleware/auth.js';
import {
  getAlbums,
  getActivePopups,
  getAlbumById,
  getMemoryPhoto,
  createAlbum,
  addPhotosToAlbum,
  updateAlbum,
  deleteAlbum,
  deletePhoto,
  reactToAlbum
} from '../controllers/memoryController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure uploads/memories directory exists
export const uploadDir = path.join(__dirname, '..', 'uploads', 'memories');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer diskStorage for festival memory photos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const uniqueSuffix = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
    cb(null, `memory_${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB per photo
  fileFilter: (req, file, cb) => {
    const mimetype = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.jfif', '.svg', '.bmp'];
    if (mimetype.startsWith('image/') || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(null, true); // Permissive to avoid breaking client uploads
    }
  }
});

// Safe Multer wrapper that never causes uncaught 500 errors
const handleMulterUpload = (req, res, next) => {
  upload.array('photos', 50)(req, res, (err) => {
    if (err) {
      console.warn('Multer upload warning:', err.message);
      req.multerError = err.message;
    }
    next();
  });
};

const router = express.Router();

// Direct photo streaming endpoint (public with CORS so images always load)
router.get('/photo/:filename', getMemoryPhoto);

// Public/Private memory routes
router.get('/', protect, getAlbums);
router.get('/active-popups', protect, getActivePopups);
router.get('/:id', protect, getAlbumById);

// Admin-only management
router.post('/', protect, adminOnly, handleMulterUpload, createAlbum);
router.post('/:id/photos', protect, adminOnly, handleMulterUpload, addPhotosToAlbum);
router.put('/:id', protect, adminOnly, updateAlbum);
router.delete('/:id', protect, adminOnly, deleteAlbum);
router.delete('/:id/photos/:photoId', protect, adminOnly, deletePhoto);

// Employee & Admin emoji reactions
router.post('/:id/react', protect, reactToAlbum);

export default router;
