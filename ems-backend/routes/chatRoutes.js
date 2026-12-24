import express from 'express';
import {
  getContacts,
  getSummary,
  markRoomRead,
  getMessages,
  sendMessage,
  deleteMessage
} from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.get('/contacts', getContacts);
router.get('/summary', getSummary);
router.patch('/read', markRoomRead);

router.route('/')
  .get(getMessages)
  .post(sendMessage);

router.delete('/:id', deleteMessage);

export default router;
