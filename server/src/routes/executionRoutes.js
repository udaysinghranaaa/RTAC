import { Router } from 'express';
import { getRoomSubmissions, runCode } from '../controllers/executionController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.post('/', runCode);
router.get('/submissions/:roomId', getRoomSubmissions);

export default router;
