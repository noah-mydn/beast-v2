import express from 'express';
import { register, login, updatePublicKey } from '../controllers/authController.js';
import protect from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.patch('/public-key', protect, updatePublicKey);

export default router;
