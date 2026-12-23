import { io } from 'socket.io-client';

const getSocketBaseUrl = () => {
  const rawUrl =
    import.meta.env.VITE_SOCKET_URL ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000';

  const cleaned = String(rawUrl)
    .replace(/[\r\n\t]+/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();

  if (!cleaned) {
    return 'http://localhost:5000';
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.origin && parsed.origin !== 'null') {
      return parsed.origin;
    }
  } catch {
    // Fallback if a relative or non-standard URL string is provided
  }

  return cleaned.replace(/\/api\/?$/i, '').replace(/\/+$/, '') || 'http://localhost:5000';
};

/**
 * Create an authenticated Socket.io client bound to the user's JWT token.
 */
export const createSocket = (token) =>
  io(getSocketBaseUrl(), {
    auth: { token },
    autoConnect: false,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
  });
