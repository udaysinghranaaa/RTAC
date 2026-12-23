import crypto from 'crypto';
import prisma from '../utils/prisma.js';
import {
  SUPPORTED_LANGUAGES,
  getStarterCode,
  isSupportedLanguage,
} from '../utils/starterCode.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;

const generateRandomCode = () => {
  const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
  }
  return code;
};

const generateUniqueRoomId = async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generateRandomCode();
    const existing = await prisma.room.findUnique({
      where: { roomId: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
  }
  throw new Error('Failed to generate a unique room code. Please try again.');
};

/**
 * POST /api/rooms
 * Create a new collaborative interview room.
 */
export const createRoom = async (req, res, next) => {
  try {
    const { title, language } = req.body ?? {};

    const roomTitle =
      typeof title === 'string' && title.trim() !== ''
        ? title.trim()
        : 'Untitled Interview Room';

    const selectedLanguage =
      typeof language === 'string' && language.trim() !== ''
        ? language.trim().toLowerCase()
        : 'javascript';

    if (!isSupportedLanguage(selectedLanguage)) {
      return res.status(400).json({
        success: false,
        message: `Unsupported language. Allowed languages: ${SUPPORTED_LANGUAGES.join(', ')}.`,
      });
    }

    const roomId = await generateUniqueRoomId();
    const initialCode = getStarterCode(selectedLanguage);

    const room = await prisma.room.create({
      data: {
        roomId,
        title: roomTitle,
        language: selectedLanguage,
        code: initialCode,
        hostId: req.user.id,
        isActive: true,
      },
      include: {
        host: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Interview room created.',
      room,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/rooms
 * List rooms created by the logged-in user (newest first).
 */
export const getMyRooms = async (req, res, next) => {
  try {
    const rooms = await prisma.room.findMany({
      where: { hostId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        host: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      rooms,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/rooms/:roomId
 * Fetch room details by shareable roomId code.
 */
export const getRoomByCode = async (req, res, next) => {
  try {
    const normalizedRoomId = String(req.params.roomId || '').trim().toUpperCase();

    if (!normalizedRoomId) {
      return res.status(400).json({
        success: false,
        message: 'Room code is required.',
      });
    }

    const room = await prisma.room.findUnique({
      where: { roomId: normalizedRoomId },
      include: {
        host: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: `Room "${normalizedRoomId}" not found.`,
      });
    }

    return res.status(200).json({
      success: true,
      room,
    });
  } catch (error) {
    next(error);
  }
};
