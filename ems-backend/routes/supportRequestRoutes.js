import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import {
  createSupportRequest,
  getSupportRequests,
  deptHeadAction,
  supportHeadAction,
  memberUpdateStatus,
  uploadSupportProof,
  requesterVerifyAction,
  adminApproveSupport,
  addDataRemark,
  resolveDataRemark,
  deleteSupportAttachment
} from '../controllers/supportRequestController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

const uploadDir = path.join(process.cwd(), 'uploads', 'support');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  }
});

const allowedExt = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg',
  '.pdf',
  '.xls', '.xlsx', '.csv',
  '.doc', '.docx', '.txt'
]);

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB per file
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExt.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${ext}`));
    }
  }
});

router.use(protect);

router.route('/')
  .get(getSupportRequests)
  .post(upload.array('attachments', 10), createSupportRequest);

router.patch('/:id/dept-head-action', deptHeadAction);
router.patch('/:id/support-head-action', supportHeadAction);
router.patch('/:id/member-status', memberUpdateStatus);
router.patch('/:id/upload-proof', upload.array('proofAttachments', 10), uploadSupportProof);
router.patch('/:id/requester-verify', requesterVerifyAction);
router.patch('/:id/admin-approve', adminApproveSupport);
router.patch('/:id/data-remark', addDataRemark);
router.patch('/:id/resolve-data-remark', upload.array('attachments', 10), resolveDataRemark);
router.delete('/:id/attachment/:index', adminOnly, deleteSupportAttachment);

export default router;
