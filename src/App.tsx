import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  confirmPlayerSwap,
  createInitialGameState,
  dealNewMatch,
  eatPile,
  playCards,
  setPlayerAutoPlay,
  swapPlayerCards,
  toPublicSnapshot,
} from '../shared/gameEngine.ts';
import { TURN_DURATION_MS, type GameState, type OpenRoomSummary } from '../shared/types.ts';
import { GameTable } from './components/GameTable.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { RulesModal } from './components/RulesModal.tsx';
import { WaitingRoom } from './components/WaitingRoom.tsx';
import {
  isSoundEnabled,
  playSoundCue,
  setSoundEnabled,
} from './lib/audio.ts';
import { chooseBotAction, chooseBotSwapPair } from './lib/bot.ts';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase.ts';
import {
  confirmSwapInFirestore,
  createRoomInFirestore,
  eatPileInFirestore,
  executeAutoTurnInFirestore,
  findActiveRoomForUser,
  joinRoomInFirestore,
  leaveRoomInFirestore,
  playAgainInFirestore,
  playCardsInFirestore,
  quickMatchInFirestore,
  setAutoPlayInFirestore,
  startGameInFirestore,
  subscribeToOpenRooms,
  subscribeToRoom,
  swapCardsInFirestore,
} from './lib/firestoreRooms.ts';

const LOCAL_ID_KEY = 'vertice_client_id';
const PLAYER_NAME_KEY = 'vertice_player_name';

function getOrCreateLocalId(): string {
  try {
    const existing = sessionStorage.getItem(LOCAL_ID_KEY);
    if (existing) return existing;
    const created = `local_${Math.random().toString(36).slice(2, 11)}_${Date.now().toString(36)}`;
    sessionStorage.setItem(LOCAL_ID_KEY, created);
    return created;
  } catch {
    return `local_${Math.random().toString(36).slice(2, 11)}`;
  }
}

function getInitialName(): string {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY) || '';
  } catch {
    return '';
  }
}

function getInitialRoomFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

function extractFriendlyError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed?.error) {
        if (parsed.error.includes('Missing or insufficient permissions')) {
          return 'Permiso denegado por las reglas de la sala.';
        }
        return parsed.error;
      }
    } catch {
      if (err.message.includes('api-key-not-valid')) {
        return 'La clave FIREBASE_API_KEY no es válida. Revisa en Vercel que no tenga comillas ni espacios, que coincida con Firebase Console y haz Redeploy.';
      }
      if (err.message.includes('popup-closed-by-user')) {
        return 'Inicio de sesión cancelado.';
      }
      if (err.message.includes('unauthorized-domain')) {
        return 'Agrega este dominio en Firebase Console > Authentication > Authorized domains.';
      }
      if (err.message.includes('popup-blocked')) {
        return 'El navegador bloqueó la ventana emergente de Google.';
      }
      return err.message;
    }
  }
  return fallback;
}

const BOT_NAMES = ['Sora', 'Nadir', 'Tala'];
const PEER_AFK_BACKUP_GRACE_MS = 6000;

export default function App() {
  const localIdRef = useRef<string>(getOrCreateLocalId());
  const lastSoundActionRef = useRef<number>(-1);
  const botTimerRef = useRef<number | null>(null);
  const onlineTimerRef = useRef<number | null>(null);
  const turnObservedRef = useRef<{ key: string; observedAt: number } | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [playerName, setPlayerName] = useState<string>(getInitialName());
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineState, setOnlineState] = useState<GameState | null>(null);
  const [practiceState, setPracticeState] = useState<GameState | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [toast, setToast] = useState<string | null>(null);
  const [initialRoomCode] = useState<string>(getInitialRoomFromUrl());

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 4200);
  }, []);

  const handleNameChange = useCallback((name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Firebase Auth readiness gate
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user && !getInitialName() && user.displayName) {
        const shortName = user.displayName.split(' ')[0].slice(0, 18);
        setPlayerName(shortName);
        try {
          localStorage.setItem(PLAYER_NAME_KEY, shortName);
        } catch {
          // Ignore storage errors
        }
      }
      if (!user) {
        setOpenRooms([]);
        setActiveRoomCode(null);
        setOnlineState(null);
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to open public rooms while signed in and in lobby
  const uid = authUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || activeRoomCode || practiceState) return;
    const unsubscribe = subscribeToOpenRooms(
      (rooms) => setOpenRooms(rooms),
      (err) => showToast(extractFriendlyError(err, 'No se pudieron cargar las mesas abiertas.'))
    );
    return unsubscribe;
  }, [authReady, uid, activeRoomCode, practiceState, showToast]);

  // Restore active room if user reloads while already seated in one
  useEffect(() => {
    if (!authReady || !uid || activeRoomCode || practiceState) return;
    let cancelled = false;
    findActiveRoomForUser(uid)
      .then((foundCode) => {
        if (!cancelled && foundCode) {
          setActiveRoomCode(foundCode);
        }
      })
      .catch(() => {
        // Ignore silent restore errors
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, activeRoomCode, practiceState]);

  // Live subscription to active Firestore room
  useEffect(() => {
    if (!authReady || !uid || !activeRoomCode) return;
    const unsubscribe = subscribeToRoom(
      activeRoomCode,
      (state) => {
        setPracticeState(null);
        setOnlineState(state);
      },
      () => {
        setOnlineState(null);
        setActiveRoomCode(null);
        showToast('La sala se cerró.');
      },
      (err) => {
        showToast(extractFriendlyError(err, 'Error de conexión con la sala.'));
      }
    );
    return unsubscribe;
  }, [authReady, uid, activeRoomCode, showToast]);

  const myClientId = practiceState ? localIdRef.current : (uid ?? localIdRef.current);
  const activeSnapshot = practiceState
    ? toPublicSnapshot(practiceState, localIdRef.current)
    : onlineState && uid
      ? toPublicSnapshot(onlineState, uid)
      : null;

  // Play tactile Web Audio sound cues when state updates
  useEffect(() => {
    if (!activeSnapshot) {
      lastSoundActionRef.current = -1;
      return;
    }
    if (
      activeSnapshot.lastActionId !== lastSoundActionRef.current &&
      lastSoundActionRef.current !== -1
    ) {
      playSoundCue(activeSnapshot.lastSoundCue);
    }
    lastSoundActionRef.current = activeSnapshot.lastActionId;
  }, [activeSnapshot?.lastActionId, activeSnapshot?.lastSoundCue]);

  // Sync URL query param when entering/leaving an online room
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (activeRoomCode && !practiceState) {
        url.searchParams.set('room', activeRoomCode);
      } else {
        url.searchParams.delete('room');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors
    }
  }, [activeRoomCode, practiceState]);

  // Online 25s AFK turn timer + auto-play execution (strictly local monotonic elapsed time to prevent clock-skew hijacking)
  useEffect(() => {
    if (!onlineState || !uid || !activeRoomCode || practiceState) return;
    if (onlineTimerRef.current) {
      window.clearTimeout(onlineTimerRef.current);
      onlineTimerRef.current = null;
    }
    if (onlineState.phase !== 'SWAP' && onlineState.phase !== 'PLAYING') return;
    if (onlineState.autoPlayEnabled === false) return;

    const activeSeat =
      onlineState.phase === 'SWAP' ? onlineState.swapTurnSeat : onlineState.currentTurnSeat;
    const activePlayer = onlineState.players.find((p) => p.seat === activeSeat);
    if (!activePlayer) return;

    const isMeActive = activePlayer.id === uid;
    const expectedActionId = onlineState.lastActionId;
    const turnKey = `${expectedActionId}_${activeSeat}_${onlineState.phase}_${activePlayer.autoPlay ? 'a' : 'm'}`;
    const now = Date.now();
    if (!turnObservedRef.current || turnObservedRef.current.key !== turnKey) {
      turnObservedRef.current = { key: turnKey, observedAt: now };
    }
    const elapsedLocal = Math.max(0, now - turnObservedRef.current.observedAt);

    if (activePlayer.autoPlay) {
      // Own client executes first after readable delay; peers act as backup only if owner disconnected
      const delayMs = isMeActive ? 1350 : 3200;
      const waitMs = Math.max(0, delayMs - elapsedLocal);
      onlineTimerRef.current = window.setTimeout(() => {
        void executeAutoTurnInFirestore(activeRoomCode, expectedActionId, activeSeat, false);
      }, waitMs);
      return () => {
        if (onlineTimerRef.current) window.clearTimeout(onlineTimerRef.current);
      };
    }

    // Never compare another device's Date.now() deadline against this device's clock
    const targetMs = isMeActive ? TURN_DURATION_MS : TURN_DURATION_MS + PEER_AFK_BACKUP_GRACE_MS;
    const waitMs = Math.max(0, targetMs - elapsedLocal);
    onlineTimerRef.current = window.setTimeout(() => {
      void executeAutoTurnInFirestore(activeRoomCode, expectedActionId, activeSeat, true);
    }, waitMs);

    return () => {
      if (onlineTimerRef.current) window.clearTimeout(onlineTimerRef.current);
    };
  }, [onlineState, uid, activeRoomCode, practiceState]);

  // Local practice bot turn loop + 25s AFK auto-play timer
  useEffect(() => {
    if (!practiceState) return;
    if (botTimerRef.current) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }

    const activeSeat =
      practiceState.phase === 'SWAP' ? practiceState.swapTurnSeat : practiceState.currentTurnSeat;
    const activePlayer = practiceState.players.find((p) => p.seat === activeSeat);
    if (!activePlayer) return;

    const executeAutoTurn = (prev: GameState): GameState => {
      const next = structuredClone(prev);
      const actor = next.players.find(
        (p) => p.seat === (next.phase === 'SWAP' ? next.swapTurnSeat : next.currentTurnSeat)
      );
      if (!actor) return prev;
      if (next.phase === 'SWAP') {
        const swapPair = chooseBotSwapPair(actor);
        if (swapPair) {
          swapPlayerCards(next, actor.id, swapPair.handCardId, swapPair.faceUpCardId);
        } else {
          confirmPlayerSwap(next, actor.id);
        }
      } else if (next.phase === 'PLAYING') {
        const decision = chooseBotAction(next, actor);
        if (decision.action === 'play') {
          playCards(next, actor.id, decision.cardIds);
        } else {
          eatPile(next, actor.id);
        }
      }
      return next;
    };

    if (practiceState.phase === 'SWAP' || practiceState.phase === 'PLAYING') {
      if (activePlayer.isBot || activePlayer.autoPlay) {
        const isBigEvent =
          practiceState.lastEvent?.type === 'colapso' ||
          practiceState.lastEvent?.type === 'purga' ||
          practiceState.lastEvent?.type === 'four_void' ||
          practiceState.lastEvent?.type === 'eat';
        const delayMs =
          practiceState.phase === 'SWAP' ? 1050 : isBigEvent ? 1900 : 1550;

        botTimerRef.current = window.setTimeout(() => {
          setPracticeState((prev) => {
            if (!prev || (prev.phase !== 'SWAP' && prev.phase !== 'PLAYING')) return prev;
            return executeAutoTurn(prev);
          });
        }, delayMs);
      } else if (practiceState.autoPlayEnabled !== false && practiceState.turnDeadline) {
        const remaining = Math.max(0, practiceState.turnDeadline - Date.now());
        botTimerRef.current = window.setTimeout(() => {
          setPracticeState((prev) => {
            if (!prev || (prev.phase !== 'SWAP' && prev.phase !== 'PLAYING')) return prev;
            if (prev.autoPlayEnabled === false) return prev;
            const seat = prev.phase === 'SWAP' ? prev.swapTurnSeat : prev.currentTurnSeat;
            const curr = prev.players.find((p) => p.seat === seat);
            if (!curr || curr.isBot || curr.autoPlay) return prev;
            const next = structuredClone(prev);
            const target = next.players.find((p) => p.seat === seat);
            if (target) target.autoPlay = true;
            showToast('Tiempo agotado: modo automático activado.');
            return executeAutoTurn(next);
          });
        }, remaining);
      }
    }

    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    };
  }, [practiceState, showToast]);

  const effectiveName = playerName.trim() || authUser?.displayName?.split(' ')[0] || 'Jugador';

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
  };

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      showToast(extractFriendlyError(err, 'No se pudo iniciar sesión con Google.'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      if (activeRoomCode && uid) {
        await leaveRoomInFirestore(uid, activeRoomCode);
      }
      await signOutUser();
    } catch (err) {
      showToast(extractFriendlyError(err, 'No se pudo cerrar sesión.'));
    }
  };

  // Online room actions (Firestore)
  const handleCreateRoom = async (
    maxPlayers: 2 | 3 | 4,
    isPrivate: boolean,
    autoPlayEnabled: boolean
  ) => {
    if (!uid) {
      showToast('Inicia sesión con Google para crear una sala.');
      return;
    }
    setBusyAction(true);
    try {
      setPracticeState(null);
      if (activeRoomCode) {
        await leaveRoomInFirestore(uid, activeRoomCode);
      }
      const res = await createRoomInFirestore(
        uid,
        effectiveName,
        maxPlayers,
        isPrivate,
        autoPlayEnabled
      );
      if (!res.ok || !res.roomCode) {
        showToast(res.error || 'No se pudo crear la sala.');
        return;
      }
      setActiveRoomCode(res.roomCode);
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al crear la sala.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleJoinRoom = async (roomCode: string) => {
    if (!uid) {
      showToast('Inicia sesión con Google para entrar a una sala.');
      return;
    }
    setBusyAction(true);
    try {
      setPracticeState(null);
      if (activeRoomCode && activeRoomCode !== roomCode.toUpperCase()) {
        await leaveRoomInFirestore(uid, activeRoomCode);
      }
      const res = await joinRoomInFirestore(uid, effectiveName, roomCode);
      if (!res.ok || !res.roomCode) {
        showToast(res.error || 'No se pudo entrar a la sala.');
        return;
      }
      setActiveRoomCode(res.roomCode);
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al entrar a la sala.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleQuickMatch = async (maxPlayers: 0 | 2 | 3 | 4) => {
    if (!uid) {
      showToast('Inicia sesión con Google para buscar una mesa.');
      return;
    }
    setBusyAction(true);
    try {
      setPracticeState(null);
      if (activeRoomCode) {
        await leaveRoomInFirestore(uid, activeRoomCode);
      }
      const res = await quickMatchInFirestore(uid, effectiveName, maxPlayers);
      if (!res.ok || !res.roomCode) {
        showToast(res.error || 'No se pudo encontrar mesa.');
        return;
      }
      setActiveRoomCode(res.roomCode);
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al buscar mesa.'));
    } finally {
      setBusyAction(false);
    }
  };

  const handleStartPractice = (botCount: 1 | 2 | 3, autoPlayEnabled: boolean) => {
    const total = (botCount + 1) as 2 | 3 | 4;
    const state = createInitialGameState(
      'LOCAL',
      localIdRef.current,
      total,
      true,
      autoPlayEnabled
    );
    state.players.push({
      id: localIdRef.current,
      name: effectiveName,
      seat: 0,
      connected: true,
      autoPlay: false,
      hand: [],
      faceUp: [],
      faceDown: [],
      swapConfirmed: false,
      stats: { turnsPlayed: 0, cardsSentToVoid: 0, pilesEaten: 0 },
    });
    for (let i = 0; i < botCount; i++) {
      state.players.push({
        id: `bot_${i + 1}`,
        name: `${BOT_NAMES[i]} (CPU)`,
        seat: i + 1,
        connected: true,
        isBot: true,
        autoPlay: false,
        hand: [],
        faceUp: [],
        faceDown: [],
        swapConfirmed: false,
        stats: { turnsPlayed: 0, cardsSentToVoid: 0, pilesEaten: 0 },
      });
    }
    dealNewMatch(state);
    setPracticeState(state);
  };

  const handleLeave = async () => {
    if (practiceState) {
      setPracticeState(null);
      return;
    }
    const code = activeRoomCode;
    setActiveRoomCode(null);
    setOnlineState(null);
    if (code && uid) {
      try {
        await leaveRoomInFirestore(uid, code);
      } catch (err) {
        showToast(extractFriendlyError(err, 'Error al salir de la sala.'));
      }
    }
  };

  const handleStartGame = async () => {
    if (!uid || !activeRoomCode) return;
    try {
      const res = await startGameInFirestore(uid, activeRoomCode);
      if (!res.ok) showToast(res.error || 'No se pudo iniciar la partida.');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al iniciar la partida.'));
    }
  };

  const handleSetAutoPlay = async (enabled: boolean) => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = setPlayerAutoPlay(next, localIdRef.current, enabled);
        if (!res.ok) {
          showToast(res.error || 'No se pudo cambiar el modo automático.');
          return prev;
        }
        return next;
      });
      return;
    }
    if (!uid || !activeRoomCode) return;
    try {
      const res = await setAutoPlayInFirestore(uid, activeRoomCode, enabled);
      if (!res.ok) showToast(res.error || 'No se pudo cambiar el modo automático.');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al cambiar el modo automático.'));
    }
  };

  const handleSwapCards = async (handCardId: string, faceUpCardId: string) => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = swapPlayerCards(next, localIdRef.current, handCardId, faceUpCardId);
        if (!res.ok) {
          showToast(res.error || 'No se pudo intercambiar.');
          return prev;
        }
        return next;
      });
      return;
    }
    if (!uid || !activeRoomCode) return;
    try {
      const res = await swapCardsInFirestore(uid, activeRoomCode, handCardId, faceUpCardId);
      if (!res.ok) showToast(res.error || 'No se pudo intercambiar.');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al intercambiar cartas.'));
    }
  };

  const handleConfirmSwap = async () => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = confirmPlayerSwap(next, localIdRef.current);
        if (!res.ok) {
          showToast(res.error || 'No se pudo confirmar.');
          return prev;
        }
        return next;
      });
      return;
    }
    if (!uid || !activeRoomCode) return;
    try {
      const res = await confirmSwapInFirestore(uid, activeRoomCode);
      if (!res.ok) showToast(res.error || 'No se pudo confirmar.');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al confirmar el intercambio.'));
    }
  };

  const handlePlayCards = async (cardIds: string[]) => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = playCards(next, localIdRef.current, cardIds);
        if (!res.ok) {
          showToast(res.error || 'Jugada inválida.');
          return prev;
        }
        return next;
      });
      return;
    }
    if (!uid || !activeRoomCode) return;
    try {
      const res = await playCardsInFirestore(uid, activeRoomCode, cardIds);
      if (!res.ok) showToast(res.error || 'Jugada inválida.');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al jugar cartas.'));
    }
  };

  const handleEatPile = async () => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = eatPile(next, localIdRef.current);
        if (!res.ok) {
          showToast(res.error || 'No puedes recoger el pozo ahora.');
          return prev;
        }
        return next;
      });
      return;
    }
    if (!uid || !activeRoomCode) return;
    try {
      const res = await eatPileInFirestore(uid, activeRoomCode);
      if (!res.ok) showToast(res.error || 'No puedes recoger el pozo ahora.');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al recoger el pozo.'));
    }
  };

  const handlePlayAgain = async () => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        dealNewMatch(next);
        return next;
      });
      return;
    }
    if (!activeRoomCode) return;
    try {
      const res = await playAgainInFirestore(activeRoomCode);
      if (!res.ok) showToast(res.error || 'No se pudo reiniciar la partida.');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Error al reiniciar la partida.'));
    }
  };

  return (
    <>
      {!activeSnapshot && (
        <LobbyView
          playerName={playerName}
          onPlayerNameChange={handleNameChange}
          authUser={authUser ? { uid: authUser.uid, displayName: authUser.displayName } : null}
          authReady={authReady}
          authLoading={authLoading}
          busyAction={busyAction}
          openRooms={openRooms}
          initialRoomCode={initialRoomCode}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onCreateRoom={(max, priv, auto) => void handleCreateRoom(max, priv, auto)}
          onJoinRoom={(code) => void handleJoinRoom(code)}
          onQuickMatch={(pref) => void handleQuickMatch(pref)}
          onStartPractice={(bots, auto) => handleStartPractice(bots, auto)}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {activeSnapshot && activeSnapshot.phase === 'WAITING' && (
        <WaitingRoom
          snapshot={activeSnapshot}
          myClientId={myClientId}
          onStartGame={() => void handleStartGame()}
          onLeave={() => void handleLeave()}
        />
      )}

      {activeSnapshot && activeSnapshot.phase !== 'WAITING' && (
        <GameTable
          snapshot={activeSnapshot}
          myClientId={myClientId}
          isPracticeMode={Boolean(practiceState)}
          soundOn={soundOn}
          onToggleSound={handleToggleSound}
          onOpenRules={() => setRulesOpen(true)}
          onLeave={() => void handleLeave()}
          onSwapCards={(h, f) => void handleSwapCards(h, f)}
          onConfirmSwap={() => void handleConfirmSwap()}
          onPlayCards={(ids) => void handlePlayCards(ids)}
          onEatPile={() => void handleEatPile()}
          onSetAutoPlay={(en) => void handleSetAutoPlay(en)}
          onPlayAgain={() => void handlePlayAgain()}
        />
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-lg bg-[#1C1412] border border-[#C0352B]/65 text-xs font-medium text-[#F7F4EC] shadow-2xl max-w-[92vw] text-center"
        >
          {toast}
        </div>
      )}
    </>
  );
}
