import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Firestore,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  confirmPlayerSwap,
  createInitialGameState,
  dealNewMatch,
  eatPile,
  playCards,
  swapPlayerCards,
} from '../../shared/gameEngine.ts';
import type {
  GamePhase,
  GameState,
  OpenRoomSummary,
  PlayerState,
} from '../../shared/types.ts';
import { chooseBotAction, chooseBotSwapPair } from './bot.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

function requireDb(): Firestore {
  if (!db) {
    throw new Error('Faltan variables de entorno VITE_FIREBASE_* para conectar con Firestore.');
  }
  return db;
}

const ROOMS_COLLECTION = 'rooms';
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_STORED_LOGS = 40;

export interface FirestoreRoomDoc {
  roomCode: string;
  isPrivate: boolean;
  hostId: string;
  hostName: string;
  maxPlayers: 2 | 3 | 4;
  phase: GamePhase;
  playerIds: string[];
  playerCount: number;
  state: GameState;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RoomActionResult {
  ok: boolean;
  error?: string;
  roomCode?: string;
}

function sanitizeName(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\s+/g, ' ');
  return trimmed.slice(0, 18) || 'Jugador';
}

function sanitizeRoomCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return code;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (val === null || typeof val !== 'object') return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively strips `undefined` properties from plain objects so Firestore never rejects writes.
 * Preserves FieldValue sentinels (e.g. serverTimestamp()) and Timestamp instances untouched.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function trimLogs(state: GameState): GameState {
  if (state.logs.length > MAX_STORED_LOGS) {
    state.logs = state.logs.slice(-MAX_STORED_LOGS);
  }
  return state;
}

function createSeatedPlayer(uid: string, name: string, seat: number): PlayerState {
  return {
    id: uid,
    name: sanitizeName(name),
    seat,
    connected: true,
    autoPlay: false,
    hand: [],
    faceUp: [],
    faceDown: [],
    swapConfirmed: false,
    stats: { turnsPlayed: 0, cardsSentToVoid: 0, pilesEaten: 0 },
  };
}

function findAvailableSeat(room: GameState): number | null {
  const taken = new Set(room.players.map((p) => p.seat));
  for (let s = 0; s < room.maxPlayers; s++) {
    if (!taken.has(s)) return s;
  }
  return null;
}

export function subscribeToOpenRooms(
  onRooms: (rooms: OpenRoomSummary[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!db) {
    onRooms([]);
    return () => {};
  }
  const path = ROOMS_COLLECTION;
  const q = query(
    collection(db, path),
    where('isPrivate', '==', false),
    where('phase', '==', 'WAITING'),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: OpenRoomSummary[] = [];
      snap.forEach((d) => {
        const data = d.data() as Partial<FirestoreRoomDoc>;
        if (
          data.roomCode &&
          data.maxPlayers &&
          typeof data.playerCount === 'number' &&
          data.playerCount < data.maxPlayers
        ) {
          list.push({
            roomCode: data.roomCode,
            maxPlayers: data.maxPlayers,
            playerCount: data.playerCount,
            hostName: data.hostName || 'Anfitrión',
          });
        }
      });
      onRooms(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToRoom(
  roomCode: string,
  onState: (state: GameState) => void,
  onMissing: () => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!db) {
    onMissing();
    return () => {};
  }
  const code = sanitizeRoomCode(roomCode);
  const path = `${ROOMS_COLLECTION}/${code}`;
  return onSnapshot(
    doc(db, ROOMS_COLLECTION, code),
    (snap) => {
      if (!snap.exists()) {
        onMissing();
        return;
      }
      const data = snap.data() as FirestoreRoomDoc;
      if (data?.state) {
        onState(data.state);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function findActiveRoomForUser(uid: string): Promise<string | null> {
  if (!db) return null;
  const path = ROOMS_COLLECTION;
  try {
    const q = query(
      collection(db, path),
      where('playerIds', 'array-contains', uid),
      limit(5)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data() as Partial<FirestoreRoomDoc>;
      if (data.roomCode) {
        return data.roomCode;
      }
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createRoomInFirestore(
  uid: string,
  rawName: string,
  maxPlayers: 2 | 3 | 4,
  isPrivate: boolean
): Promise<RoomActionResult> {
  const name = sanitizeName(rawName);
  const firestore = requireDb();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateRoomCode();
    const roomRef = doc(firestore, ROOMS_COLLECTION, code);
    const path = `${ROOMS_COLLECTION}/${code}`;
    try {
      const created = await runTransaction(firestore, async (tx) => {
        const existing = await tx.get(roomRef);
        if (existing.exists()) return false;

        const state = createInitialGameState(code, uid, maxPlayers, isPrivate);
        state.players.push(createSeatedPlayer(uid, name, 0));

        tx.set(roomRef, {
          roomCode: code,
          isPrivate,
          hostId: uid,
          hostName: name,
          maxPlayers,
          phase: 'WAITING',
          playerIds: [uid],
          playerCount: 1,
          state: stripUndefined(trimLogs(state)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      });
      if (created) {
        return { ok: true, roomCode: code };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return { ok: false, error: 'No se pudo generar un código de sala libre. Intenta de nuevo.' };
}

export async function joinRoomInFirestore(
  uid: string,
  rawName: string,
  rawCode: string
): Promise<RoomActionResult> {
  const code = sanitizeRoomCode(rawCode);
  if (code.length < 4) {
    return { ok: false, error: 'Código de sala inválido.' };
  }
  const name = sanitizeName(rawName);
  const firestore = requireDb();
  const roomRef = doc(firestore, ROOMS_COLLECTION, code);
  const path = `${ROOMS_COLLECTION}/${code}`;

  try {
    return await runTransaction(firestore, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        return { ok: false, error: `No existe una sala con el código ${code}.` };
      }
      const data = snap.data() as FirestoreRoomDoc;
      if (data.playerIds.includes(uid)) {
        return { ok: true, roomCode: code };
      }
      if (data.phase !== 'WAITING') {
        return { ok: false, error: 'La partida en esta sala ya está en curso.' };
      }
      const state = structuredClone(data.state);
      const seat = findAvailableSeat(state);
      if (seat === null || data.playerIds.length >= data.maxPlayers) {
        return { ok: false, error: 'La sala está llena.' };
      }

      state.players.push(createSeatedPlayer(uid, name, seat));
      const nextIds = [...data.playerIds, uid];

      tx.update(roomRef, {
        playerIds: nextIds,
        playerCount: nextIds.length,
        state: stripUndefined(trimLogs(state)),
        updatedAt: serverTimestamp(),
      });
      return { ok: true, roomCode: code };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function quickMatchInFirestore(
  uid: string,
  rawName: string,
  preferredMax: 0 | 2 | 3 | 4
): Promise<RoomActionResult> {
  const path = ROOMS_COLLECTION;
  const firestore = requireDb();
  try {
    const q = query(
      collection(firestore, path),
      where('isPrivate', '==', false),
      where('phase', '==', 'WAITING'),
      limit(25)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data() as FirestoreRoomDoc;
      if (
        data.playerIds.includes(uid) ||
        (data.playerCount < data.maxPlayers &&
          (preferredMax === 0 || data.maxPlayers === preferredMax))
      ) {
        const joined = await joinRoomInFirestore(uid, rawName, data.roomCode);
        if (joined.ok) return joined;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const size: 2 | 3 | 4 =
    preferredMax === 2 || preferredMax === 3 || preferredMax === 4 ? preferredMax : 4;
  return createRoomInFirestore(uid, rawName, size, false);
}

export async function leaveRoomInFirestore(
  uid: string,
  rawCode: string
): Promise<RoomActionResult> {
  const code = sanitizeRoomCode(rawCode);
  if (!code) return { ok: true };
  const firestore = requireDb();
  const roomRef = doc(firestore, ROOMS_COLLECTION, code);
  const path = `${ROOMS_COLLECTION}/${code}`;

  try {
    const shouldDelete = await runTransaction(firestore, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return false;
      const data = snap.data() as FirestoreRoomDoc;
      if (!data.playerIds.includes(uid)) return false;

      const remainingIds = data.playerIds.filter((id) => id !== uid);
      if (remainingIds.length === 0) {
        return true;
      }

      const state = structuredClone(data.state);
      state.players = state.players.filter((p) => p.id !== uid);

      let nextHostId = data.hostId;
      let nextHostName = data.hostName;
      if (data.hostId === uid || !remainingIds.includes(data.hostId)) {
        const nextHost = state.players[0];
        nextHostId = nextHost.id;
        nextHostName = sanitizeName(nextHost.name);
        state.hostId = nextHostId;
      }

      if (state.phase !== 'WAITING' && state.players.length < 2) {
        state.phase = 'WAITING';
        state.deck = [];
        state.pile = [];
        state.voidPile = [];
        state.ghostCard = null;
        state.effectiveState = { mode: 'FREE' };
        state.winnerSeat = null;
        state.turnDeadline = null;
        state.turnStartedAt = null;
        state.logs.push({
          id: `sys_${Date.now()}`,
          text: 'Otro jugador salió de la mesa. Esperando nuevos jugadores.',
          tone: 'neutral',
          timestamp: Date.now(),
        });
        for (const p of state.players) {
          p.hand = [];
          p.faceUp = [];
          p.faceDown = [];
          p.swapConfirmed = false;
        }
      }

      tx.update(roomRef, {
        playerIds: remainingIds,
        playerCount: remainingIds.length,
        hostId: nextHostId,
        hostName: nextHostName,
        phase: state.phase,
        state: stripUndefined(trimLogs(state)),
        updatedAt: serverTimestamp(),
      });
      return false;
    });

    if (shouldDelete) {
      await deleteDoc(roomRef);
    }
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function mutateRoomState(
  roomCode: string,
  mutator: (state: GameState, data: FirestoreRoomDoc) => { ok: boolean; error?: string }
): Promise<RoomActionResult> {
  const code = sanitizeRoomCode(roomCode);
  const firestore = requireDb();
  const roomRef = doc(firestore, ROOMS_COLLECTION, code);
  const path = `${ROOMS_COLLECTION}/${code}`;

  try {
    return await runTransaction(firestore, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        return { ok: false, error: 'La sala ya no existe.' };
      }
      const data = snap.data() as FirestoreRoomDoc;
      const state = structuredClone(data.state);
      const res = mutator(state, data);
      if (!res.ok) return res;

      tx.update(roomRef, {
        phase: state.phase,
        state: stripUndefined(trimLogs(state)),
        updatedAt: serverTimestamp(),
      });
      return { ok: true, roomCode: code };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startGameInFirestore(
  uid: string,
  roomCode: string
): Promise<RoomActionResult> {
  return mutateRoomState(roomCode, (state, data) => {
    if (data.hostId !== uid) {
      return { ok: false, error: 'Solo el anfitrión puede iniciar la partida.' };
    }
    if (state.players.length < 2) {
      return { ok: false, error: 'Se necesitan al menos 2 jugadores en la mesa.' };
    }
    if (state.phase !== 'WAITING') {
      return { ok: false, error: 'La partida ya comenzó.' };
    }
    dealNewMatch(state);
    return { ok: true };
  });
}

export async function swapCardsInFirestore(
  uid: string,
  roomCode: string,
  handCardId: string,
  faceUpCardId: string
): Promise<RoomActionResult> {
  return mutateRoomState(roomCode, (state) => swapPlayerCards(state, uid, handCardId, faceUpCardId));
}

export async function confirmSwapInFirestore(
  uid: string,
  roomCode: string
): Promise<RoomActionResult> {
  return mutateRoomState(roomCode, (state) => confirmPlayerSwap(state, uid));
}

export async function playCardsInFirestore(
  uid: string,
  roomCode: string,
  cardIds: string[]
): Promise<RoomActionResult> {
  return mutateRoomState(roomCode, (state) => playCards(state, uid, cardIds));
}

export async function eatPileInFirestore(
  uid: string,
  roomCode: string
): Promise<RoomActionResult> {
  return mutateRoomState(roomCode, (state) => eatPile(state, uid));
}

export async function setAutoPlayInFirestore(
  uid: string,
  roomCode: string,
  enabled: boolean
): Promise<RoomActionResult> {
  return mutateRoomState(roomCode, (state) => {
    const player = state.players.find((p) => p.id === uid);
    if (!player) return { ok: false, error: 'Jugador no encontrado.' };
    player.autoPlay = enabled;
    state.logs.push({
      id: `auto_${Date.now()}_${player.seat}`,
      text: enabled
        ? `${player.name} activó el modo automático.`
        : `${player.name} retomó el control manual.`,
      tone: 'neutral',
      timestamp: Date.now(),
    });
    return { ok: true };
  });
}

export async function playAgainInFirestore(
  roomCode: string
): Promise<RoomActionResult> {
  return mutateRoomState(roomCode, (state) => {
    if (state.phase !== 'GAME_OVER') return { ok: false };
    if (state.players.length < 2) {
      state.phase = 'WAITING';
      return { ok: true };
    }
    dealNewMatch(state);
    return { ok: true };
  });
}

export async function executeAutoTurnInFirestore(
  roomCode: string,
  expectedActionId: number,
  markAfk: boolean
): Promise<void> {
  if (!db) return;
  const code = sanitizeRoomCode(roomCode);
  const roomRef = doc(db, ROOMS_COLLECTION, code);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreRoomDoc;
      const state = structuredClone(data.state);
      if (state.phase !== 'SWAP' && state.phase !== 'PLAYING') return;
      if (state.lastActionId !== expectedActionId) return;

      const activeSeat = state.phase === 'SWAP' ? state.swapTurnSeat : state.currentTurnSeat;
      const activePlayer = state.players.find((p) => p.seat === activeSeat);
      if (!activePlayer) return;

      if (markAfk && !activePlayer.autoPlay) {
        activePlayer.autoPlay = true;
        state.logs.push({
          id: `afk_${Date.now()}_${activePlayer.seat}`,
          text: `${activePlayer.name} agotó el tiempo: modo automático activado.`,
          tone: 'rule',
          timestamp: Date.now(),
        });
      }

      if (!activePlayer.autoPlay) return;

      if (state.phase === 'SWAP') {
        const swapPair = chooseBotSwapPair(activePlayer);
        if (swapPair) {
          swapPlayerCards(state, activePlayer.id, swapPair.handCardId, swapPair.faceUpCardId);
        } else {
          confirmPlayerSwap(state, activePlayer.id);
        }
      } else {
        const decision = chooseBotAction(state, activePlayer);
        if (decision.action === 'play') {
          playCards(state, activePlayer.id, decision.cardIds);
        } else {
          eatPile(state, activePlayer.id);
        }
      }

      tx.update(roomRef, {
        phase: state.phase,
        state: stripUndefined(trimLogs(state)),
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Ignore contention races when multiple tabs attempt the same timeout tick simultaneously
  }
}
