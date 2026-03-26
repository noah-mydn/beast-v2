import express from 'express';
import {
  createGroup,
  getMyGroups,
  getGroupById,
  getGroupMessages,
  sendGroupMessage,
  addMembers,
  leaveGroup,
  deleteGroup,
  clearGroupMessages,
  addGroupReaction,
} from '../controllers/groupController.js';
import protect from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getMyGroups);
router.post('/', createGroup);
router.get('/:id', getGroupById);
router.get('/:id/messages', getGroupMessages);
router.post('/message', sendGroupMessage);
router.patch('/:id/members', addMembers);
router.post('/:id/leave', leaveGroup);
router.delete('/:id', deleteGroup);
router.delete('/:id/messages', clearGroupMessages);
router.patch('/messages/:messageId/reaction', addGroupReaction);

export default router;
