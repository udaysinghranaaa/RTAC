import { io } from 'socket.io-client';

const getSocketBaseUrl = () => {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return apiUrl.replace(/\/api\/?$/, '');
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
