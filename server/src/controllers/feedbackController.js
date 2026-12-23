import prisma from '../utils/prisma.js';
import { generateCodeReview } from '../services/aiReviewer.js';
import { flushRoomSave } from '../socket/roomSocket.js';

const normalizeRoomCode = (value) => String(value || '').trim().toUpperCase();

/**
 * GET /api/feedback/:roomId
 * Fetch saved feedback for the room by shareable roomId code.
 */
export const getFeedback = async (req, res, next) => {
  try {
    const normalizedRoomId = normalizeRoomCode(req.params.roomId);
    if (!normalizedRoomId) {
      return res.status(400).json({
        success: false,
        message: 'Room ID is required.',
      });
    }

    const room = await prisma.room.findUnique({
      where: { roomId: normalizedRoomId },
      select: { id: true, hostId: true },
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: `Room "${normalizedRoomId}" not found.`,
      });
    }

    const feedback = await prisma.feedback.findUnique({
      where: { roomId: room.id },
    });

    return res.status(200).json({
      success: true,
      feedback: feedback || null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/feedback/:roomId
 * Upsert interviewerNote and rating (1-5). Restricted to INTERVIEWER or room host.
 */
export const upsertFeedback = async (req, res, next) => {
  try {
    const normalizedRoomId = normalizeRoomCode(req.params.roomId);
    if (!normalizedRoomId) {
      return res.status(400).json({
        success: false,
        message: 'Room ID is required.',
      });
    }

    const room = await prisma.room.findUnique({
      where: { roomId: normalizedRoomId },
      select: { id: true, hostId: true },
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: `Room "${normalizedRoomId}" not found.`,
      });
    }

    const canEdit = req.user.role === 'INTERVIEWER' || room.hostId === req.user.id;
    if (!canEdit) {
      return res.status(403).json({
        success: false,
        message: 'Only an interviewer or the room host can save feedback.',
      });
    }

    const { interviewerNote, rating } = req.body ?? {};
    const noteText = typeof interviewerNote === 'string' ? interviewerNote : '';

    let parsedRating = null;
    if (rating !== undefined && rating !== null && rating !== '') {
      const numericRating = Number(rating);
      if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
        return res.status(400).json({
          success: false,
          message: 'Rating must be an integer between 1 and 5.',
        });
      }
      parsedRating = numericRating;
    }

    const feedback = await prisma.feedback.upsert({
      where: { roomId: room.id },
      update: {
        interviewerNote: noteText,
        rating: parsedRating,
      },
      create: {
        roomId: room.id,
        interviewerNote: noteText,
        rating: parsedRating,
      },
    });

    const io = req.app.get('io');
    if (io) {
      io.to(normalizedRoomId).emit('feedback:updated', {
        roomId: normalizedRoomId,
        feedback,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Feedback saved successfully.',
      feedback,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/feedback/:roomId/ai-summary
 * Generate and persist an AI code review summary for the room.
 */
export const generateAiSummary = async (req, res, next) => {
  try {
    const normalizedRoomId = normalizeRoomCode(req.params.roomId);
    if (!normalizedRoomId) {
      return res.status(400).json({
        success: false,
        message: 'Room ID is required.',
      });
    }

    // Flush any pending debounced editor edits before reading code from DB
    await flushRoomSave(normalizedRoomId);

    const room = await prisma.room.findUnique({
      where: { roomId: normalizedRoomId },
      select: { id: true, title: true, language: true, code: true },
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: `Room "${normalizedRoomId}" not found.`,
      });
    }

    const latestSubmission = await prisma.submission.findFirst({
      where: { roomId: room.id },
      orderBy: { createdAt: 'desc' },
    });

    const aiSummary = await generateCodeReview({
      code: room.code,
      language: room.language,
      latestSubmission,
      roomTitle: room.title,
    });

    const feedback = await prisma.feedback.upsert({
      where: { roomId: room.id },
      update: { aiSummary },
      create: {
        roomId: room.id,
        aiSummary,
      },
    });

    const io = req.app.get('io');
    if (io) {
      io.to(normalizedRoomId).emit('feedback:updated', {
        roomId: normalizedRoomId,
        feedback,
      });
    }

    return res.status(200).json({
      success: true,
      feedback,
    });
  } catch (error) {
    next(error);
  }
};
