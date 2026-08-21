import { io } from 'socket.io-client';
import { getAccessToken } from './storage.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

let socket;

function applyAuth(sock) {
  const token = getAccessToken();
  sock.auth = { token };
}

export function getSocket() {
  const token = getAccessToken();
  if (!token) return null;
  if (socket) {
    applyAuth(socket);
    if (!socket.connected) socket.connect();
    return socket;
  }
  socket = io(API, {
    auth: { token },
    autoConnect: true,
    reconnection: true,
    transports: ['websocket', 'polling'],
  });
  socket.on('reconnect_attempt', () => applyAuth(socket));
  socket.io.on('reconnect_attempt', () => applyAuth(socket));
  return socket;
}

export function isSocketReady() {
  return Boolean(socket?.connected);
}

export function resetSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}
