import io from 'socket.io-client/dist/socket.io.js';
import type { Socket } from 'socket.io-client';
import baseUrl from '@/services/api';

/**
 * Singleton Socket.IO client for chat features.
 * - Uses the same auth token as API
 * - Reconnects automatically
 * - Re-initializes when token changes (user switch / login / logout)
 */

const SOCKET_PATH = '/socket.io';

type SocketState = {
  socket: Socket | null;
  token: string | null;
};

const state: SocketState = {
  socket: null,
  token: null,
};

function getSocketEndpoint() {
  const fromAxios = baseUrl.defaults?.baseURL?.replace(/\/$/, '');
  return fromAxios || 'https://api.e-monline.online';
}

export function getSocket(): Socket | null {
  return state.socket;
}

export function connectSocket(token: string): Socket {
  const cleanToken = token.trim().replace(/^["']|["']$/g, '');
  const endpoint = getSocketEndpoint();

  // If already connected with same token, reuse
  if (state.socket && state.token === cleanToken) {
    return state.socket;
  }

  // If token changed, tear down old socket
  if (state.socket) {
    try {
      state.socket.removeAllListeners();
      state.socket.disconnect();
    } catch {
      // ignore
    }
    state.socket = null;
  }

  const socket = io(endpoint, {
    path: SOCKET_PATH,
    transports: ['websocket'],
    auth: { token: cleanToken },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 600,
    timeout: 20000,
  });

  state.socket = socket;
  state.token = cleanToken;
  return socket;
}

export function disconnectSocket() {
  if (!state.socket) return;
  try {
    state.socket.removeAllListeners();
    state.socket.disconnect();
  } finally {
    state.socket = null;
    state.token = null;
  }
}









