import express from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import {
  getHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday
} from '../controllers/holidayController.js';

const router = express.Router();

router.route('/')
  .get(protect, getHolidays)
  .post(protect, adminOnly, createHoliday);

router.route('/:id')
  .put(protect, adminOnly, updateHoliday)
  .delete(protect, adminOnly, deleteHoliday);

export default router;
