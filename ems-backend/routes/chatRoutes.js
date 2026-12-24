import express from 'express';
import { getContacts, getMessages, sendMessage, deleteMessage } from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.get('/contacts', getContacts);

router.route('/')
  .get(getMessages)
  .post(sendMessage);

router.delete('/:id', deleteMessage);

export default router;
