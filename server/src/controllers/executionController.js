import prisma from '../utils/prisma.js';
import { SUPPORTED_LANGUAGES, isSupportedLanguage } from '../utils/starterCode.js';
import { executeCode } from '../services/codeRunner.js';

/**
 * POST /api/execute
 * Execute code in a sandbox, persist Submission, and broadcast result to the room.
 */
export const runCode = async (req, res, next) => {
  try {
    const { roomId, language, code, stdin } = req.body ?? {};

    const normalizedRoomId = String(roomId || '').trim().toUpperCase();
    const normalizedLanguage = String(language || '').trim().toLowerCase();
    const sourceCode = typeof code === 'string' ? code : '';
    const stdinText = typeof stdin === 'string' ? stdin : '';

    if (!normalizedRoomId) {
      return res.status(400).json({
        success: false,
        message: 'Room ID is required.',
      });
    }

    if (!isSupportedLanguage(normalizedLanguage)) {
      return res.status(400).json({
        success: false,
        message: `Unsupported language. Allowed languages: ${SUPPORTED_LANGUAGES.join(', ')}.`,
      });
    }

    if (sourceCode.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Code cannot be empty.',
      });
    }

    const room = await prisma.room.findUnique({
      where: { roomId: normalizedRoomId },
      select: { id: true, roomId: true },
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: `Room "${normalizedRoomId}" not found.`,
      });
    }

    const result = await executeCode({
      language: normalizedLanguage,
      code: sourceCode,
      stdin: stdinText,
    });

    const submission = await prisma.submission.create({
      data: {
        roomId: room.id,
        userId: req.user.id,
        language: normalizedLanguage,
        code: sourceCode,
        stdin: stdinText,
        output: result.output,
        status: result.status,
        execTimeMs: result.execTimeMs,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    const io = req.app.get('io');
    if (io) {
      io.to(normalizedRoomId).emit('execution:result', {
        roomId: normalizedRoomId,
        submission,
      });
    }

    return res.status(200).json({
      success: true,
      submission,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/execute/submissions/:roomId
 * Fetch the latest 20 submissions for a room (newest first).
 */
export const getRoomSubmissions = async (req, res, next) => {
  try {
    const normalizedRoomId = String(req.params.roomId || '').trim().toUpperCase();

    if (!normalizedRoomId) {
      return res.status(400).json({
        success: false,
        message: 'Room ID is required.',
      });
    }

    const room = await prisma.room.findUnique({
      where: { roomId: normalizedRoomId },
      select: { id: true },
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: `Room "${normalizedRoomId}" not found.`,
      });
    }

    const submissions = await prisma.submission.findMany({
      where: { roomId: room.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      submissions,
    });
  } catch (error) {
    next(error);
  }
};
