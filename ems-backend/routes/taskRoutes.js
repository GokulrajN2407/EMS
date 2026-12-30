import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  updateTaskStatus,
  remarkTaskAttachment,
  deleteTaskAttachment,
  deleteTask,
  bulkUpdateTaskLabels,
  getMyTasks
} from '../controllers/taskController.js';
import { protect, adminOnly } from '../middleware/auth.js';
import Department from '../models/Department.js';

const DEFAULT_HEAD_NAMES = new Set([
  'sankarganesh rathinavel',
  'p.ganga',
  's raja',
  'gokulnath r d'
]);

const COI_LEADER_EMP_IDS = new Set(['TSMG016', 'TSMG031']);

const adminOrTeamHead = async (req, res, next) => {
  try {
    if (req.user?.role === 'admin' || req.user?.role === 'superadmin') return next();
    const empId = String(req.user?.employeeId || req.user?.staffId || '').trim().toUpperCase();
    const userName = String(req.user?.name || '').trim().toLowerCase();
    if (empId === 'TSMG018' || userName.includes('deepak')) return next();
    if (COI_LEADER_EMP_IDS.has(empId) || userName.includes('srimathi') || userName.includes('gayathri')) return next();
    if (userName && DEFAULT_HEAD_NAMES.has(userName)) return next();
    if (userName) {
      const escaped = req.user.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const dept = await Department.findOne({
        head: new RegExp(`(^|[,&/]|\\band\\b)\\s*${escaped}\\s*($|[,&/]|\\band\\b)`, 'i')
      }).lean();
      if (dept) return next();
    }
    return res.status(403).json({ message: 'Admin or Team Head access required' });
  } catch (err) {
    return res.status(500).json({ message: 'Authorization check failed' });
  }
};

const router = express.Router();

const taskUploadDir = path.join(process.cwd(), 'uploads', 'tasks');
if (!fs.existsSync(taskUploadDir)) {
  fs.mkdirSync(taskUploadDir, { recursive: true });
}
const taskUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, taskUploadDir),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`)
  }),
  limits: { fileSize: 20 * 1024 * 1024 }
});

// Routes for employee's own tasks
router.get('/employee', protect, getMyTasks);

// Common task status update (Admin or Employee)
router.patch('/:id/status', protect, taskUpload.array('attachments', 10), updateTaskStatus);
router.patch('/:id/attachment-remark', protect, adminOnly, remarkTaskAttachment);
router.delete('/:id/attachment/:index', protect, adminOnly, deleteTaskAttachment);

// Admin or Team Head routes
router.patch('/bulk-labels', protect, adminOrTeamHead, bulkUpdateTaskLabels);

router.route('/')
  .get(protect, adminOrTeamHead, getTasks)
  .post(protect, adminOrTeamHead, taskUpload.array('attachments', 10), createTask);

router.route('/:id')
  .get(protect, getTaskById)
  .put(protect, adminOnly, updateTask)
  .delete(protect, adminOnly, deleteTask);

export default router;
