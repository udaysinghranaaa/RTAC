import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import prisma from './utils/prisma.js';
import authRoutes from './routes/authRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import executionRoutes from './routes/executionRoutes.js';
import feedbackRoutes from './routes/feedbackRoutes.js';
import { flushAllPendingSaves, initRoomSocket } from './socket/roomSocket.js';

const app = express();
const server = http.createServer(app);

const sanitizeOrigin = (rawOrigin) => {
  if (typeof rawOrigin !== 'string') return '';

  const cleaned = rawOrigin
    .replace(/[\r\n\t]+/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim()
    .replace(/[^\x21-\x7E]/g, '');

  if (!cleaned) return '';

  try {
    const parsed = new URL(cleaned);
    if (parsed.origin && parsed.origin !== 'null') {
      return parsed.origin;
    }
  } catch {
    // Fallback if a bare host or malformed URL was provided
  }

  return cleaned.replace(/\/+$/, '');
};

const parseAllowedOrigins = (rawEnv) => {
  if (typeof rawEnv !== 'string' || !rawEnv.trim()) {
    return ['http://localhost:5173'];
  }

  const origins = rawEnv
    .split(',')
    .map(sanitizeOrigin)
    .filter(Boolean);

  return origins.length > 0 ? Array.from(new Set(origins)) : ['http://localhost:5173'];
};

const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.CLIENT_URL);
const PORT = Number(process.env.PORT) || 5000;

// Socket.io instance initialized on the shared HTTP server
const io = new SocketIOServer(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

app.set('io', io);
initRoomSocket(io);

// Security & request parsing middleware
app.use(helmet());
app.use(
  cors({
    origin: ALLOWED_ORIGINS,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Root route
app.get('/', (_req, res) => {
  return res.status(200).json({
    success: true,
    message: 'CodeSync API is running',
    health: '/api/health',
  });
});

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$runCommandRaw({ ping: 1 });
    return res.status(200).json({
      success: true,
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return res.status(503).json({
      success: false,
      status: 'degraded',
      database: 'disconnected',
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/execute', executionRoutes);
app.use('/api/feedback', feedbackRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler
app.use((err, _req, res, _next) => {
  const statusCode = err.statusCode || err.status || 500;
  const isDev = process.env.NODE_ENV !== 'production';

  if (err.code === 'P2002') {
    return res.status(409).json({
      success: false,
      message: 'A record with that unique value already exists.',
    });
  }

  if (err.code === 'P2023') {
    return res.status(400).json({
      success: false,
      message: 'Malformed identifier format.',
    });
  }

  console.error('[Server Error]:', err);

  return res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal server error.',
    ...(isDev && { stack: err.stack }),
  });
});

// Start HTTP + Socket.io server
server.listen(PORT, () => {
  console.log(
    `Server running on http://localhost:${PORT} (CORS allowed: ${ALLOWED_ORIGINS.join(', ')})`
  );
});

// Graceful shutdown
const shutdown = async (signal) => {
  console.log(`\n${signal} received. Shutting down gracefully...`);
  await flushAllPendingSaves();
  io.close();
  server.close(async () => {
    await prisma.$disconnect();
    console.log('HTTP server and Prisma disconnected.');
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
