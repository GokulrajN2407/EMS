import express from 'express';
import multer from 'multer';
import path from 'path';
import { protect, adminOnly } from '../middleware/auth.js';
import {
  getAllStoves,
  getStoveById,
  uploadStoveImages,
  uploadStoveVideos,
  deleteStoveImage,
  deleteStoveVideo,
  updateStoveDetails,
  getStoveImageMedia,
  getStoveVideoMedia,
  uploadMasterCatalogue,
  getMasterCatalogue,
  downloadMasterCatalogue,
  viewMasterCatalogue,
  deleteMasterCatalogue,
  STOVE_VIDEOS_DIR,
  STOVE_CATALOGUE_DIR
} from '../controllers/stoveProductController.js';

const router = express.Router();

// Memory storage for images so Sharp can optimize them into WebP directly
const imageMemoryStorage = multer.memoryStorage();
const uploadImagesMiddleware = multer({
  storage: imageMemoryStorage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB max per photo before compression
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.jfif', '.heic', '.bmp', '.tiff'];
    if (file.mimetype.startsWith('image/') || allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (JPG, PNG, WebP) are allowed.'), false);
    }
  }
}).array('images', 10);

// Disk storage for videos to avoid keeping huge video buffers in memory
const videoDiskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, STOVE_VIDEOS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
    const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const unique = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
    cb(null, `stove_video_${cleanName}_${unique}${ext}`);
  }
});

const uploadVideosMiddleware = multer({
  storage: videoDiskStorage,
  limits: { fileSize: 150 * 1024 * 1024 }, // 150MB max per video
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v'];
    if (file.mimetype.startsWith('video/') || allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only video files (MP4, WebM, MOV) are allowed.'), false);
    }
  }
}).array('videos', 5);

// Direct media streaming endpoints (public with CORS so images & videos always load everywhere)
router.get('/media/image/:filename', getStoveImageMedia);
router.get('/media/video/:filename', getStoveVideoMedia);

// Master Catalogue Endpoints (Public read/stream, Admin upload/delete)
router.get('/catalogue', getMasterCatalogue);
router.get('/catalogue/file', viewMasterCatalogue);
router.get('/catalogue/download', downloadMasterCatalogue);

// Disk storage for Master Catalogue (PDF)
const catalogueDiskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, STOVE_CATALOGUE_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
    const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `master_catalogue_${Date.now()}${ext}`);
  }
});

const uploadCatalogueMiddleware = multer({
  storage: catalogueDiskStorage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB max catalogue PDF
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.pdf', '.doc', '.docx', '.ppt', '.pptx'];
    if (file.mimetype.includes('pdf') || file.mimetype.includes('document') || allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Please upload a valid PDF or document catalogue.'), false);
    }
  }
}).single('catalogue');

router.post('/catalogue', protect, adminOnly, (req, res, next) => {
  uploadCatalogueMiddleware(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Catalogue upload error.' });
    }
    next();
  });
}, uploadMasterCatalogue);

router.delete('/catalogue', protect, adminOnly, deleteMasterCatalogue);

// Public/Employee accessible routes (authenticated)
router.get('/', protect, getAllStoves);
router.get('/:id', protect, getStoveById);

// Admin-only management routes
router.put('/:id', protect, adminOnly, updateStoveDetails);

// Image upload and delete routes
router.post('/:id/images', protect, adminOnly, (req, res, next) => {
  uploadImagesMiddleware(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Image upload error' });
    }
    next();
  });
}, uploadStoveImages);

router.delete('/:id/images/:imageId', protect, adminOnly, deleteStoveImage);

// Video upload and delete routes
router.post('/:id/videos', protect, adminOnly, (req, res, next) => {
  uploadVideosMiddleware(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Video upload error' });
    }
    next();
  });
}, uploadStoveVideos);

router.delete('/:id/videos/:videoId', protect, adminOnly, deleteStoveVideo);

export default router;

