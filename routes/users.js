import express from 'express';
import { getAllUsers, getUserById } from '../controllers/userController.js';
import protect from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getAllUsers);
router.get('/:id', getUserById);

export default router;
