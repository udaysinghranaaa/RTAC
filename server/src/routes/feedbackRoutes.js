import { Router } from 'express';
import {
  generateAiSummary,
  getFeedback,
  upsertFeedback,
} from '../controllers/feedbackController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/:roomId', getFeedback);
router.put('/:roomId', upsertFeedback);
router.post('/:roomId/ai-summary', generateAiSummary);

export default router;
