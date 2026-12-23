import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import prisma from '../utils/prisma.js';
import { isSupportedLanguage } from '../utils/starterCode.js';

const SAVE_DEBOUNCE_MS = 1500;
const MAX_CHAT_MESSAGES = 50;
const MAX_CHAT_TEXT_LENGTH = 500;

// In-memory state per room
const roomUsersMap = new Map(); // Map<roomId, Array<{ socketId, userId, name, role }>>
const roomStateCache = new Map(); // Map<roomId, { code, language, title }>
const roomMessagesMap = new Map(); // Map<roomId, Array<{ id, userId, name, role, text, createdAt }>>
const pendingCodeMap = new Map(); // Map<roomId, string>
const saveTimersMap = new Map(); // Map<roomId, NodeJS.Timeout>

/**
 * Persist any pending debounced code change for a room immediately.
 */
export const flushRoomSave = async (roomId) => {
  const existingTimer = saveTimersMap.get(roomId);
  if (existingTimer) {
    clearTimeout(existingTimer);
    saveTimersMap.delete(roomId);
  }

  if (!pendingCodeMap.has(roomId)) {
    return;
  }

  const codeToSave = pendingCodeMap.get(roomId);
  pendingCodeMap.delete(roomId);

  try {
    await prisma.room.update({
      where: { roomId },
      data: { code: codeToSave },
    });
  } catch (error) {
    console.error(`[Socket] Failed to persist code for room ${roomId}:`, error.message);
  }
};

/**
 * Flush all pending room saves (used during graceful server shutdown).
 */
export const flushAllPendingSaves = async () => {
  const roomIds = Array.from(pendingCodeMap.keys());
  await Promise.all(roomIds.map((roomId) => flushRoomSave(roomId)));
};

const removeSocketFromRoom = async (io, socket, roomId) => {
  if (!roomId) return;

  socket.to(roomId).emit('webrtc:peer-left', { socketId: socket.id });
  await socket.leave(roomId);

  const currentUsers = roomUsersMap.get(roomId) || [];
  const updatedUsers = currentUsers.filter((participant) => participant.socketId !== socket.id);

  if (updatedUsers.length === 0) {
    roomUsersMap.delete(roomId);
    await flushRoomSave(roomId);
    roomStateCache.delete(roomId);
  } else {
    roomUsersMap.set(roomId, updatedUsers);
    io.to(roomId).emit('room:users', updatedUsers);
  }
};

/**
 * Attach JWT authentication and room collaboration handlers to Socket.io.
 */
export const initRoomSocket = (io) => {
  // Authenticate every socket handshake via JWT
  io.use(async (socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.split(' ')[1]
          : null);

      if (!authToken) {
        return next(new Error('Authentication error: No token provided.'));
      }

      if (!process.env.JWT_SECRET) {
        return next(new Error('Server configuration error: JWT_SECRET missing.'));
      }

      const decoded = jwt.verify(authToken, process.env.JWT_SECRET);

      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      });

      if (!user) {
        return next(new Error('Authentication error: User not found.'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Authentication error: Invalid or expired token.'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('room:join', async ({ roomId } = {}) => {
      try {
        const normalizedRoomId = String(roomId || '').trim().toUpperCase();
        if (!normalizedRoomId) {
          socket.emit('room:error', { message: 'Room code is required.' });
          return;
        }

        const room = await prisma.room.findUnique({
          where: { roomId: normalizedRoomId },
        });

        if (!room) {
          socket.emit('room:error', { message: `Room "${normalizedRoomId}" not found.` });
          return;
        }

        // Leave previous room if this socket switches rooms
        if (socket.data.currentRoomId && socket.data.currentRoomId !== normalizedRoomId) {
          await removeSocketFromRoom(io, socket, socket.data.currentRoomId);
        }

        await socket.join(normalizedRoomId);
        socket.data.currentRoomId = normalizedRoomId;

        const existingUsers = roomUsersMap.get(normalizedRoomId) || [];
        const filteredUsers = existingUsers.filter((u) => u.socketId !== socket.id);
        const updatedUsers = [
          ...filteredUsers,
          {
            socketId: socket.id,
            userId: socket.user.id,
            name: socket.user.name,
            role: socket.user.role,
          },
        ];
        roomUsersMap.set(normalizedRoomId, updatedUsers);

        // Initialize memory cache from DB if not already active in memory
        if (!roomStateCache.has(normalizedRoomId)) {
          roomStateCache.set(normalizedRoomId, {
            code: room.code,
            language: room.language,
            title: room.title,
          });
        }

        const cachedState = roomStateCache.get(normalizedRoomId);

        // Send latest code, language, and chat history to the joining socket
        socket.emit('room:sync', {
          roomId: normalizedRoomId,
          title: cachedState.title,
          code: cachedState.code,
          language: cachedState.language,
        });
        socket.emit('chat:history', roomMessagesMap.get(normalizedRoomId) || []);

        // Notify all participants in the room of the updated user list
        io.to(normalizedRoomId).emit('room:users', updatedUsers);
      } catch (error) {
        console.error('[Socket] room:join error:', error);
        socket.emit('room:error', { message: 'Failed to join room.' });
      }
    });

    socket.on('code:change', ({ roomId, code } = {}) => {
      const normalizedRoomId = String(roomId || socket.data.currentRoomId || '')
        .trim()
        .toUpperCase();

      if (!normalizedRoomId || typeof code !== 'string') {
        return;
      }

      const cached = roomStateCache.get(normalizedRoomId) || {
        code: '',
        language: 'javascript',
        title: 'Untitled Interview Room',
      };
      cached.code = code;
      roomStateCache.set(normalizedRoomId, cached);

      // Broadcast to other participants in the room
      socket.to(normalizedRoomId).emit('code:update', {
        code,
        senderId: socket.user.id,
      });

      // Debounce MongoDB persistence (1.5s)
      pendingCodeMap.set(normalizedRoomId, code);
      const existingTimer = saveTimersMap.get(normalizedRoomId);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }

      const timer = setTimeout(() => {
        flushRoomSave(normalizedRoomId);
      }, SAVE_DEBOUNCE_MS);

      saveTimersMap.set(normalizedRoomId, timer);
    });

    socket.on('language:change', async ({ roomId, language } = {}) => {
      try {
        const normalizedRoomId = String(roomId || socket.data.currentRoomId || '')
          .trim()
          .toUpperCase();
        const normalizedLang = String(language || '').trim().toLowerCase();

        if (!normalizedRoomId || !isSupportedLanguage(normalizedLang)) {
          return;
        }

        const cached = roomStateCache.get(normalizedRoomId);
        if (cached) {
          cached.language = normalizedLang;
          roomStateCache.set(normalizedRoomId, cached);
        }

        await prisma.room.update({
          where: { roomId: normalizedRoomId },
          data: { language: normalizedLang },
        });

        socket.to(normalizedRoomId).emit('language:update', {
          language: normalizedLang,
          senderId: socket.user.id,
        });
      } catch (error) {
        console.error('[Socket] language:change error:', error);
        socket.emit('room:error', { message: 'Failed to update language.' });
      }
    });

    socket.on('chat:send', ({ roomId, text } = {}) => {
      const normalizedRoomId = String(roomId || socket.data.currentRoomId || '')
        .trim()
        .toUpperCase();

      if (!normalizedRoomId || typeof text !== 'string') {
        return;
      }

      const trimmedText = text.trim();
      if (!trimmedText) {
        return;
      }

      if (trimmedText.length > MAX_CHAT_TEXT_LENGTH) {
        socket.emit('room:error', {
          message: `Chat messages cannot exceed ${MAX_CHAT_TEXT_LENGTH} characters.`,
        });
        return;
      }

      const message = {
        id: crypto.randomUUID(),
        userId: socket.user.id,
        name: socket.user.name,
        role: socket.user.role,
        text: trimmedText,
        createdAt: new Date().toISOString(),
      };

      const existingMessages = roomMessagesMap.get(normalizedRoomId) || [];
      const updatedMessages = [...existingMessages, message].slice(-MAX_CHAT_MESSAGES);
      roomMessagesMap.set(normalizedRoomId, updatedMessages);

      io.to(normalizedRoomId).emit('chat:message', message);
    });

    socket.on('room:leave', async ({ roomId } = {}) => {
      const targetRoomId = String(roomId || socket.data.currentRoomId || '')
        .trim()
        .toUpperCase();
      if (!targetRoomId) return;

      await removeSocketFromRoom(io, socket, targetRoomId);
      if (socket.data.currentRoomId === targetRoomId) {
        socket.data.currentRoomId = null;
      }
    });

    // WebRTC 1-on-1 Call Signaling
    socket.on('webrtc:ready', ({ roomId } = {}) => {
      const normalizedRoomId = String(roomId || socket.data.currentRoomId || '')
        .trim()
        .toUpperCase();
      if (!normalizedRoomId) return;

      socket.to(normalizedRoomId).emit('webrtc:ready', {
        socketId: socket.id,
        userId: socket.user.id,
        name: socket.user.name,
        role: socket.user.role,
      });
    });

    socket.on('webrtc:offer', ({ to, offer } = {}) => {
      if (!to || !offer) return;
      io.to(to).emit('webrtc:offer', {
        from: socket.id,
        user: socket.user,
        offer,
      });
    });

    socket.on('webrtc:answer', ({ to, answer } = {}) => {
      if (!to || !answer) return;
      io.to(to).emit('webrtc:answer', {
        from: socket.id,
        user: socket.user,
        answer,
      });
    });

    socket.on('webrtc:ice-candidate', ({ to, candidate } = {}) => {
      if (!to || !candidate) return;
      io.to(to).emit('webrtc:ice-candidate', {
        from: socket.id,
        candidate,
      });
    });

    socket.on('webrtc:hangup', ({ roomId } = {}) => {
      const normalizedRoomId = String(roomId || socket.data.currentRoomId || '')
        .trim()
        .toUpperCase();
      if (!normalizedRoomId) return;

      socket.to(normalizedRoomId).emit('webrtc:peer-left', { socketId: socket.id });
    });

    socket.on('disconnect', async () => {
      const activeRoomId = socket.data.currentRoomId;
      if (activeRoomId) {
        await removeSocketFromRoom(io, socket, activeRoomId);
        socket.data.currentRoomId = null;
      }
    });
  });
};
