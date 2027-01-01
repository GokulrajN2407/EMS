import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  getPlacementLeadStats,
  getPlacementLeads,
  getPlacementLeadById,
  createPlacementLead,
  updatePlacementLead,
  addPlacementInteraction,
  deletePlacementDocument,
  deletePlacementLead
} from '../controllers/placementLeadController.js';
import { protect, coiOrAdmin } from '../middleware/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'placement-leads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const base = path.basename(file.originalname || 'document', ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
    cb(null, `pl-${Date.now()}-${Math.round(Math.random() * 1e6)}-${base}${ext}`);
  }
});

const allowedExts = new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.ppt', '.pptx', '.png', '.jpg', '.jpeg', '.webp', '.txt']);

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ext || allowedExts.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: PDF, Word, Excel, PPT, CSV, TXT, PNG, JPG, WEBP.'));
    }
  }
});

const router = express.Router();

router.use(protect);
router.use(coiOrAdmin);

router.get('/stats', getPlacementLeadStats);

router.route('/')
  .get(getPlacementLeads)
  .post(upload.array('documents', 5), createPlacementLead);

router.route('/:id')
  .get(getPlacementLeadById)
  .put(upload.array('documents', 5), updatePlacementLead)
  .delete(deletePlacementLead);

router.post('/:id/interactions', upload.array('documents', 5), addPlacementInteraction);
router.delete('/:id/documents/:docId', deletePlacementDocument);

export default router;
