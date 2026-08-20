import { io } from 'socket.io-client';
import { getAccessToken } from './storage.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

let socket;

export function getSocket() {
  const token = getAccessToken();
  if (!token) return null;
  if (socket) return socket;
  socket = io(API, { auth: { token } });
  return socket;
}

export function resetSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
