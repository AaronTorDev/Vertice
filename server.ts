import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  confirmPlayerSwap,
  createInitialGameState,
  dealNewMatch,
  eatPile,
  playCards,
  swapPlayerCards,
  toPublicSnapshot,
} from './shared/gameEngine.ts';
import { chooseBotAction, chooseBotSwapPair } from './shared/bot.ts';
import type {
  ClientMessage,
  GameState,
  OpenRoomSummary,
  PlayerState,
  ServerMessage,
} from './shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface ConnectedClient {
  socket: WebSocket;
  clientId: string;
  name: string;
  roomCode: string | null;
}

const clients = new Map<WebSocket, ConnectedClient>();
const clientIdToSocket = new Map<string, WebSocket>();
const rooms = new Map<string, GameState>();

function generateRoomCode(): string {
  let code = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    code = '';
    for (let i = 0; i < 5; i++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `V${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function sanitizeName(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\s+/g, ' ');
  return trimmed.slice(0, 18) || 'Jugador';
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

function broadcastRoom(room: GameState): void {
  for (const player of room.players) {
    const sock = clientIdToSocket.get(player.id);
    if (sock && sock.readyState === WebSocket.OPEN) {
      send(sock, {
        type: 'state',
        snapshot: toPublicSnapshot(room, player.id),
      });
    }
  }
}

function getOpenRooms(): OpenRoomSummary[] {
  const list: OpenRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.isPrivate && room.phase === 'WAITING' && room.players.length < room.maxPlayers) {
      const host = room.players.find((p) => p.id === room.hostId) ?? room.players[0];
      list.push({
        roomCode: room.roomCode,
        maxPlayers: room.maxPlayers,
        playerCount: room.players.length,
        hostName: host?.name ?? 'Anfitrión',
      });
    }
  }
  return list;
}

function broadcastLobbyStats(): void {
  const summary: ServerMessage = {
    type: 'rooms_list',
    rooms: getOpenRooms(),
    onlineCount: clients.size,
  };
  for (const client of clients.values()) {
    if (!client.roomCode) {
      send(client.socket, summary);
    }
  }
}

function findAvailableSeat(room: GameState): number | null {
  const taken = new Set(room.players.map((p) => p.seat));
  for (let s = 0; s < room.maxPlayers; s++) {
    if (!taken.has(s)) return s;
  }
  return null;
}

function detachClientFromRoom(client: ConnectedClient, deleteIfWaiting: boolean): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  const oldCode = client.roomCode;
  client.roomCode = null;
  if (!room) return;

  const player = room.players.find((p) => p.id === client.clientId);
  if (!player) return;

  if (room.phase === 'WAITING' && deleteIfWaiting) {
    room.players = room.players.filter((p) => p.id !== client.clientId);
    if (room.players.length === 0) {
      rooms.delete(oldCode);
    } else {
      if (room.hostId === client.clientId) {
        room.hostId = room.players[0].id;
      }
      broadcastRoom(room);
    }
  } else {
    // Keep seat during active game so reconnect restores player cleanly
    player.connected = false;
    broadcastRoom(room);
    const anyConnected = room.players.some((p) => p.connected);
    if (!anyConnected) {
      // Schedule cleanup only if everyone stays gone
      setTimeout(() => {
        const current = rooms.get(oldCode);
        if (current && current.players.every((p) => !p.connected)) {
          rooms.delete(oldCode);
          broadcastLobbyStats();
        }
      }, 10 * 60 * 1000);
    }
  }

  broadcastLobbyStats();
}

function leaveRoomExplicitly(client: ConnectedClient): void {
  if (!client.roomCode) {
    send(client.socket, { type: 'left_room' });
    return;
  }
  const room = rooms.get(client.roomCode);
  const oldCode = client.roomCode;
  client.roomCode = null;

  if (room) {
    room.players = room.players.filter((p) => p.id !== client.clientId);
    if (room.players.length === 0) {
      rooms.delete(oldCode);
    } else {
      if (room.hostId === client.clientId) {
        room.hostId = room.players[0].id;
      }
      if (room.phase !== 'WAITING' && room.players.length < 2) {
        // Return remaining player cleanly to WAITING
        room.phase = 'WAITING';
        room.deck = [];
        room.pile = [];
        room.voidPile = [];
        room.ghostCard = null;
        room.effectiveState = { mode: 'FREE' };
        room.winnerSeat = null;
        room.logs.push({
          id: `sys_${Date.now()}`,
          text: 'Otro jugador salió de la mesa. Esperando nuevos jugadores.',
          tone: 'neutral',
          timestamp: Date.now(),
        });
        for (const p of room.players) {
          p.hand = [];
          p.faceUp = [];
          p.faceDown = [];
          p.swapConfirmed = false;
        }
      }
      broadcastRoom(room);
    }
  }

  send(client.socket, { type: 'left_room' });
  broadcastLobbyStats();
}

function joinExistingRoom(client: ConnectedClient, room: GameState, displayName: string): void {
  const existing = room.players.find((p) => p.id === client.clientId);
  if (existing) {
    existing.connected = true;
    existing.name = displayName;
    client.roomCode = room.roomCode;
    broadcastRoom(room);
    broadcastLobbyStats();
    return;
  }

  if (room.phase !== 'WAITING') {
    send(client.socket, { type: 'error', message: 'La partida en esta sala ya está en curso.' });
    return;
  }

  const seat = findAvailableSeat(room);
  if (seat === null) {
    send(client.socket, { type: 'error', message: 'La sala está llena.' });
    return;
  }

  room.players.push({
    id: client.clientId,
    name: displayName,
    seat,
    connected: true,
    autoPlay: false,
    hand: [],
    faceUp: [],
    faceDown: [],
    swapConfirmed: false,
    stats: { turnsPlayed: 0, cardsSentToVoid: 0, pilesEaten: 0 },
  });
  client.roomCode = room.roomCode;

  broadcastRoom(room);
  broadcastLobbyStats();
}

function handleMessage(socket: WebSocket, raw: string): void {
  const client = clients.get(socket);
  if (!client) return;

  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    send(socket, { type: 'error', message: 'Mensaje inválido.' });
    return;
  }

  switch (msg.type) {
    case 'register': {
      const id = String(msg.clientId || '').trim().slice(0, 64) || `usr_${Math.random().toString(36).slice(2, 12)}`;
      client.clientId = id;
      client.name = sanitizeName(msg.name);
      clientIdToSocket.set(id, socket);

      // Check if client still belongs to an active room for seamless reconnect
      let activeRoomCode: string | null = null;
      for (const room of rooms.values()) {
        const player = room.players.find((p) => p.id === id);
        if (player) {
          player.connected = true;
          if (msg.name) player.name = client.name;
          client.roomCode = room.roomCode;
          activeRoomCode = room.roomCode;
          broadcastRoom(room);
          break;
        }
      }

      send(socket, { type: 'registered', clientId: id, activeRoomCode });
      send(socket, { type: 'rooms_list', rooms: getOpenRooms(), onlineCount: clients.size });
      broadcastLobbyStats();
      break;
    }

    case 'list_rooms': {
      send(socket, { type: 'rooms_list', rooms: getOpenRooms(), onlineCount: clients.size });
      break;
    }

    case 'create_room': {
      const maxPlayers: 2 | 3 | 4 =
        msg.maxPlayers === 2 || msg.maxPlayers === 3 || msg.maxPlayers === 4 ? msg.maxPlayers : 4;
      client.name = sanitizeName(msg.name || client.name);
      if (client.roomCode) {
        leaveRoomExplicitly(client);
      }

      const code = generateRoomCode();
      const room = createInitialGameState(code, client.clientId, maxPlayers, Boolean(msg.isPrivate));
      room.players.push({
        id: client.clientId,
        name: client.name,
        seat: 0,
        connected: true,
        autoPlay: false,
        hand: [],
        faceUp: [],
        faceDown: [],
        swapConfirmed: false,
        stats: { turnsPlayed: 0, cardsSentToVoid: 0, pilesEaten: 0 },
      });
      rooms.set(code, room);
      client.roomCode = code;
      broadcastRoom(room);
      broadcastLobbyStats();
      break;
    }

    case 'join_room': {
      const code = String(msg.roomCode || '').trim().toUpperCase();
      client.name = sanitizeName(msg.name || client.name);
      const room = rooms.get(code);
      if (!room) {
        send(socket, { type: 'error', message: `No existe una sala con el código ${code}.` });
        return;
      }
      if (client.roomCode && client.roomCode !== code) {
        leaveRoomExplicitly(client);
      }
      joinExistingRoom(client, room, client.name);
      break;
    }

    case 'quick_match': {
      client.name = sanitizeName(msg.name || client.name);
      if (client.roomCode) {
        leaveRoomExplicitly(client);
      }
      const preferred = msg.maxPlayers;
      let match: GameState | undefined;
      for (const room of rooms.values()) {
        if (
          !room.isPrivate &&
          room.phase === 'WAITING' &&
          room.players.length < room.maxPlayers &&
          (preferred === 0 || room.maxPlayers === preferred)
        ) {
          match = room;
          break;
        }
      }
      if (match) {
        joinExistingRoom(client, match, client.name);
      } else {
        const size: 2 | 3 | 4 = preferred === 2 || preferred === 3 || preferred === 4 ? preferred : 4;
        const code = generateRoomCode();
        const room = createInitialGameState(code, client.clientId, size, false);
        room.players.push({
          id: client.clientId,
          name: client.name,
          seat: 0,
          connected: true,
          autoPlay: false,
          hand: [],
          faceUp: [],
          faceDown: [],
          swapConfirmed: false,
          stats: { turnsPlayed: 0, cardsSentToVoid: 0, pilesEaten: 0 },
        });
        rooms.set(code, room);
        client.roomCode = code;
        broadcastRoom(room);
        broadcastLobbyStats();
      }
      break;
    }

    case 'leave_room': {
      leaveRoomExplicitly(client);
      break;
    }

    case 'start_game': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.hostId !== client.clientId) {
        send(socket, { type: 'error', message: 'Solo el anfitrión puede iniciar la partida.' });
        return;
      }
      if (room.players.length < 2) {
        send(socket, { type: 'error', message: 'Se necesitan al menos 2 jugadores en la mesa.' });
        return;
      }
      if (room.phase !== 'WAITING') return;
      dealNewMatch(room);
      broadcastRoom(room);
      broadcastLobbyStats();
      break;
    }

    case 'swap_cards': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const res = swapPlayerCards(room, client.clientId, msg.handCardId, msg.faceUpCardId);
      if (!res.ok) {
        send(socket, { type: 'error', message: res.error || 'No se pudo intercambiar.' });
        return;
      }
      broadcastRoom(room);
      break;
    }

    case 'confirm_swap': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const res = confirmPlayerSwap(room, client.clientId);
      if (!res.ok) {
        send(socket, { type: 'error', message: res.error || 'No se pudo confirmar.' });
        return;
      }
      broadcastRoom(room);
      break;
    }

    case 'play_cards': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const res = playCards(room, client.clientId, msg.cardIds);
      if (!res.ok) {
        send(socket, { type: 'error', message: res.error || 'Jugada inválida.' });
        return;
      }
      broadcastRoom(room);
      break;
    }

    case 'eat_pile': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const res = eatPile(room, client.clientId);
      if (!res.ok) {
        send(socket, { type: 'error', message: res.error || 'No puedes recoger el pozo ahora.' });
        return;
      }
      broadcastRoom(room);
      break;
    }

    case 'set_auto': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const player = room.players.find((p) => p.id === client.clientId);
      if (!player) return;
      player.autoPlay = Boolean(msg.enabled);
      room.logs.push({
        id: `auto_${Date.now()}_${player.seat}`,
        text: player.autoPlay
          ? `${player.name} activó el modo automático.`
          : `${player.name} retomó el control manual.`,
        tone: 'neutral',
        timestamp: Date.now(),
      });
      broadcastRoom(room);
      break;
    }

    case 'play_again': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.phase !== 'GAME_OVER') return;
      if (room.players.length < 2) {
        room.phase = 'WAITING';
        broadcastRoom(room);
        return;
      }
      dealNewMatch(room);
      broadcastRoom(room);
      break;
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, online: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getOpenRooms(), onlineCount: clients.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket: WebSocket) => {
    const tempClient: ConnectedClient = {
      socket,
      clientId: '',
      name: 'Jugador',
      roomCode: null,
    };
    clients.set(socket, tempClient);

    socket.on('message', (data) => {
      handleMessage(socket, data.toString());
    });

    socket.on('close', () => {
      const client = clients.get(socket);
      if (client) {
        if (client.clientId && clientIdToSocket.get(client.clientId) === socket) {
          clientIdToSocket.delete(client.clientId);
        }
        detachClientFromRoom(client, true);
        clients.delete(socket);
        broadcastLobbyStats();
      }
    });

    socket.on('error', () => {
      // Ignore socket errors gracefully
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Authoritative 25s turn timer + AFK auto-play loop
  const runAutoMove = (room: GameState, player: PlayerState): void => {
    if (room.phase === 'SWAP') {
      const swapPair = chooseBotSwapPair(player);
      if (swapPair) {
        swapPlayerCards(room, player.id, swapPair.handCardId, swapPair.faceUpCardId);
      } else {
        confirmPlayerSwap(room, player.id);
      }
      broadcastRoom(room);
      return;
    }
    if (room.phase === 'PLAYING') {
      const decision = chooseBotAction(room, player);
      if (decision.action === 'play') {
        playCards(room, player.id, decision.cardIds);
      } else {
        eatPile(room, player.id);
      }
      broadcastRoom(room);
    }
  };

  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.phase !== 'SWAP' && room.phase !== 'PLAYING') continue;
      const activeSeat = room.phase === 'SWAP' ? room.swapTurnSeat : room.currentTurnSeat;
      const activePlayer = room.players.find((p) => p.seat === activeSeat);
      if (!activePlayer) continue;

      if (activePlayer.autoPlay) {
        const elapsed = now - (room.turnStartedAt ?? now);
        if (elapsed >= 1350) {
          runAutoMove(room, activePlayer);
        }
        continue;
      }

      if (room.turnDeadline && now >= room.turnDeadline) {
        activePlayer.autoPlay = true;
        room.logs.push({
          id: `afk_${now}_${activePlayer.seat}`,
          text: `${activePlayer.name} agotó el tiempo: modo automático activado.`,
          tone: 'rule',
          timestamp: now,
        });
        runAutoMove(room, activePlayer);
      }
    }
  }, 500);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Vértice server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
