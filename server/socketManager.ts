import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { ChatMessage, MultiplayerPlayer } from '../src/types/domain.ts';
import { InMemoryRateLimiter } from './providers/storageAndRedis.ts';
import { storeState } from './storeState.ts';

export function attachSocketServer(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: { origin: false },
    path: '/socket.io',
  });

  const players = new Map<string, MultiplayerPlayer>();
  const blockedBySocket = new Map<string, Set<string>>();
  const limiter = new InMemoryRateLimiter();

  function broadcastPresence(roomId: string) {
    const roomPlayers = Array.from(players.values()).filter(
      (p) => p.roomId === roomId && !p.hideOnlineStatus,
    );
    io.to(roomId).emit('presence:state', {
      roomId,
      onlineCount: roomPlayers.length,
      players: roomPlayers,
    });
  }

  io.on('connection', (socket) => {
    blockedBySocket.set(socket.id, new Set());

    socket.on('player:join', (payload: {
      uid?: string;
      displayName?: string;
      avatarId?: string;
      roomId?: string;
      hideOnlineStatus?: boolean;
      equippedProductIds?: string[];
    }) => {
      const roomId = (payload.roomId || 'boutique-main').slice(0, 64);
      const prev = players.get(socket.id);
      if (prev && prev.roomId !== roomId) {
        socket.leave(prev.roomId);
        broadcastPresence(prev.roomId);
      }

      socket.join(roomId);
      const scene = storeState.getPublishedScene();
      const sanitizedOutfit = Array.isArray(payload.equippedProductIds)
        ? payload.equippedProductIds
            .filter((id): id is string => typeof id === 'string')
            .slice(0, 6)
            .map((id) => id.slice(0, 64))
        : [];
      const player: MultiplayerPlayer = {
        socketId: socket.id,
        uid: (payload.uid || `guest-${socket.id.slice(0, 6)}`).slice(0, 64),
        displayName: (payload.displayName || 'مهمان آتلیه').slice(0, 40),
        avatarId: (payload.avatarId || 'avatar-m-1').slice(0, 32),
        x: scene.entryPoint.x + (Math.random() - 0.5) * 1.4,
        y: 0,
        z: scene.entryPoint.z + (Math.random() - 0.5) * 0.8,
        rotationY: scene.entryPoint.yaw,
        animState: 'idle',
        roomId,
        hideOnlineStatus: Boolean(payload.hideOnlineStatus),
        equippedProductIds: sanitizedOutfit,
      };
      players.set(socket.id, player);

      // Send recent chat history for this room
      const history = storeState.chatMessages.filter((m) => m.roomId === roomId).slice(-40);
      socket.emit('chat:history', history);
      broadcastPresence(roomId);
    });

    socket.on('player:move', (payload: {
      x: number;
      y?: number;
      z: number;
      rotationY: number;
      animState?: 'idle' | 'walk' | 'run' | 'inspect';
      highlightedProductId?: string;
    }) => {
      const player = players.get(socket.id);
      if (!player) return;

      // Server-side bounds validation
      const bounds = storeState.getPublishedScene().bounds;
      const clampedX = Math.max(bounds.minX, Math.min(bounds.maxX, Number(payload.x) || 0));
      const clampedY = Math.max(0, Math.min(6, Number(payload.y) || 0));
      const clampedZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, Number(payload.z) || 0));

      player.x = clampedX;
      player.y = clampedY;
      player.z = clampedZ;
      player.rotationY = Number(payload.rotationY) || 0;
      player.animState = payload.animState || 'idle';
      player.highlightedProductId = payload.highlightedProductId;

      if (!player.hideOnlineStatus) {
        socket.to(player.roomId).emit('player:moved', player);
      }
    });

    socket.on('player:updateProfile', (payload: {
      displayName?: string;
      avatarId?: string;
      hideOnlineStatus?: boolean;
      equippedProductIds?: string[];
    }) => {
      const player = players.get(socket.id);
      if (!player) return;
      if (payload.displayName) player.displayName = payload.displayName.slice(0, 40);
      if (payload.avatarId) player.avatarId = payload.avatarId.slice(0, 32);
      if (typeof payload.hideOnlineStatus === 'boolean') {
        player.hideOnlineStatus = payload.hideOnlineStatus;
      }
      if (Array.isArray(payload.equippedProductIds)) {
        player.equippedProductIds = payload.equippedProductIds
          .filter((id): id is string => typeof id === 'string')
          .slice(0, 6)
          .map((id) => id.slice(0, 64));
      }
      broadcastPresence(player.roomId);
    });

    socket.on('chat:send', (payload: { roomId?: string; text: string }) => {
      const player = players.get(socket.id);
      if (!player) return;
      if (!limiter.allow(`chat:${socket.id}`, 8, 10_000)) {
        socket.emit('chat:error', { error: 'ارسال پیام سریع‌تر از حد مجاز است. چند لحظه صبر کنید.' });
        return;
      }
      const cleanText = String(payload.text || '').trim().slice(0, 400);
      if (!cleanText) return;

      const roomId = (payload.roomId || player.roomId).slice(0, 64);
      const msg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        senderId: player.uid,
        senderName: player.displayName,
        text: cleanText,
        createdAt: new Date().toISOString(),
      };
      storeState.chatMessages.push(msg);
      if (storeState.chatMessages.length > 300) {
        storeState.chatMessages.shift();
      }
      io.to(roomId).emit('chat:message', msg);
    });

    socket.on('product:recommend', (payload: { productId: string; productNameFa: string }) => {
      const player = players.get(socket.id);
      if (!player) return;
      const msg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId: player.roomId,
        senderId: player.uid,
        senderName: player.displayName,
        text: `👕 پیشنهاد محصول: «${String(payload.productNameFa).slice(0, 100)}»`,
        createdAt: new Date().toISOString(),
      };
      storeState.chatMessages.push(msg);
      io.to(player.roomId).emit('chat:message', msg);
      io.to(player.roomId).emit('product:highlighted', {
        by: player.displayName,
        productId: payload.productId,
      });
    });

    socket.on('group:sync', (sessionId: string) => {
      const session = storeState.groupSessions.find((s) => s.id === sessionId);
      if (session) {
        io.to(`group-${sessionId}`).emit('group:updated', session);
      }
    });

    socket.on('disconnect', () => {
      const player = players.get(socket.id);
      if (player) {
        players.delete(socket.id);
        broadcastPresence(player.roomId);
      }
      blockedBySocket.delete(socket.id);
    });
  });

  return {
    io,
    getOnlineCount: () => players.size,
  };
}
