import express from 'express';
import {
  getDMMessages,
  sendDMMessage,
  addReaction,
} from '../controllers/messageController.js';
import protect from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/dm/:userId', getDMMessages);
router.post('/dm', sendDMMessage);
router.patch('/:messageId/reaction', addReaction);

export default router;
