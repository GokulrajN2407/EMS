import express from 'express';
import { getMessages, sendMessage, deleteMessage } from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.route('/')
  .get(getMessages)
  .post(sendMessage);

router.delete('/:id', deleteMessage);

export default router;
