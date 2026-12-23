import { Router } from 'express';
import { createRoom, getMyRooms, getRoomByCode } from '../controllers/roomController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.post('/', createRoom);
router.get('/', getMyRooms);
router.get('/:roomId', getRoomByCode);

export default router;
