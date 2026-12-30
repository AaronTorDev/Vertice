import { useCallback, useEffect, useRef, useState } from 'react';
import {
  confirmPlayerSwap,
  createInitialGameState,
  dealNewMatch,
  eatPile,
  playCards,
  swapPlayerCards,
  toPublicSnapshot,
} from '../shared/gameEngine.ts';
import type {
  ClientMessage,
  GameState,
  OpenRoomSummary,
  PublicGameSnapshot,
  ServerMessage,
} from '../shared/types.ts';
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

const CLIENT_ID_KEY = 'vertice_client_id';
const PLAYER_NAME_KEY = 'vertice_player_name';

function getOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const created = `usr_${Math.random().toString(36).slice(2, 11)}_${Date.now().toString(36)}`;
    sessionStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return `usr_${Math.random().toString(36).slice(2, 11)}`;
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

const BOT_NAMES = ['Sora', 'Nadir', 'Tala'];

export default function App() {
  const clientIdRef = useRef<string>(getOrCreateClientId());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const lastSoundActionRef = useRef<number>(-1);
  const botTimerRef = useRef<number | null>(null);

  const [playerName, setPlayerName] = useState<string>(getInitialName());
  const [connected, setConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [snapshot, setSnapshot] = useState<PublicGameSnapshot | null>(null);
  const [practiceState, setPracticeState] = useState<GameState | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [toast, setToast] = useState<string | null>(null);
  const [initialRoomCode] = useState<string>(getInitialRoomFromUrl());

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3400);
  }, []);

  const handleNameChange = useCallback((name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const sendWs = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  // Real-time WebSocket connection with auto-reconnect
  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'register',
            clientId: clientIdRef.current,
            name: getInitialName() || 'Jugador',
          } satisfies ClientMessage)
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as ServerMessage;
          if (msg.type === 'rooms_list') {
            setOpenRooms(msg.rooms);
            setOnlineCount(msg.onlineCount);
          } else if (msg.type === 'state') {
            setPracticeState(null);
            setSnapshot(msg.snapshot);
          } else if (msg.type === 'left_room') {
            setSnapshot(null);
            sendWs({ type: 'list_rooms' });
          } else if (msg.type === 'error') {
            showToast(msg.message);
          }
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 1800);
      };

      ws.onerror = () => {
        // Close triggers reconnect
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [sendWs, showToast]);

  // Play tactile Web Audio sound cues when state updates
  const activeSnapshot = practiceState
    ? toPublicSnapshot(practiceState, clientIdRef.current)
    : snapshot;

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
      if (snapshot && !practiceState) {
        url.searchParams.set('room', snapshot.roomCode);
      } else {
        url.searchParams.delete('room');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors
    }
  }, [snapshot?.roomCode, practiceState]);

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
      } else if (practiceState.turnDeadline) {
        const remaining = Math.max(0, practiceState.turnDeadline - Date.now());
        botTimerRef.current = window.setTimeout(() => {
          setPracticeState((prev) => {
            if (!prev || (prev.phase !== 'SWAP' && prev.phase !== 'PLAYING')) return prev;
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

  const effectiveName = playerName.trim() || 'Jugador';

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
  };

  // Online room actions
  const handleCreateRoom = (maxPlayers: 2 | 3 | 4, isPrivate: boolean) => {
    setPracticeState(null);
    sendWs({ type: 'create_room', maxPlayers, isPrivate, name: effectiveName });
  };

  const handleJoinRoom = (roomCode: string) => {
    setPracticeState(null);
    sendWs({ type: 'join_room', roomCode, name: effectiveName });
  };

  const handleQuickMatch = (maxPlayers: 0 | 2 | 3 | 4) => {
    setPracticeState(null);
    sendWs({ type: 'quick_match', maxPlayers, name: effectiveName });
  };

  const handleStartPractice = (botCount: 1 | 2 | 3) => {
    const total = (botCount + 1) as 2 | 3 | 4;
    const state = createInitialGameState('LOCAL', clientIdRef.current, total, true);
    state.players.push({
      id: clientIdRef.current,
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
    setSnapshot(null);
    setPracticeState(state);
  };

  const handleLeave = () => {
    if (practiceState) {
      setPracticeState(null);
      return;
    }
    sendWs({ type: 'leave_room' });
  };

  const handleSetAutoPlay = (enabled: boolean) => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const me = next.players.find((p) => p.id === clientIdRef.current);
        if (me) me.autoPlay = enabled;
        return next;
      });
      return;
    }
    sendWs({ type: 'set_auto', enabled });
  };

  const handleSwapCards = (handCardId: string, faceUpCardId: string) => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = swapPlayerCards(next, clientIdRef.current, handCardId, faceUpCardId);
        if (!res.ok) {
          showToast(res.error || 'No se pudo intercambiar.');
          return prev;
        }
        return next;
      });
      return;
    }
    sendWs({ type: 'swap_cards', handCardId, faceUpCardId });
  };

  const handleConfirmSwap = () => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = confirmPlayerSwap(next, clientIdRef.current);
        if (!res.ok) {
          showToast(res.error || 'No se pudo confirmar.');
          return prev;
        }
        return next;
      });
      return;
    }
    sendWs({ type: 'confirm_swap' });
  };

  const handlePlayCards = (cardIds: string[]) => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = playCards(next, clientIdRef.current, cardIds);
        if (!res.ok) {
          showToast(res.error || 'Jugada inválida.');
          return prev;
        }
        return next;
      });
      return;
    }
    sendWs({ type: 'play_cards', cardIds });
  };

  const handleEatPile = () => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        const res = eatPile(next, clientIdRef.current);
        if (!res.ok) {
          showToast(res.error || 'No puedes recoger el pozo ahora.');
          return prev;
        }
        return next;
      });
      return;
    }
    sendWs({ type: 'eat_pile' });
  };

  const handlePlayAgain = () => {
    if (practiceState) {
      setPracticeState((prev) => {
        if (!prev) return prev;
        const next = structuredClone(prev);
        dealNewMatch(next);
        return next;
      });
      return;
    }
    sendWs({ type: 'play_again' });
  };

  return (
    <>
      {!activeSnapshot && (
        <LobbyView
          playerName={playerName}
          onPlayerNameChange={handleNameChange}
          connected={connected}
          onlineCount={onlineCount}
          openRooms={openRooms}
          initialRoomCode={initialRoomCode}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onQuickMatch={handleQuickMatch}
          onStartPractice={handleStartPractice}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {activeSnapshot && activeSnapshot.phase === 'WAITING' && (
        <WaitingRoom
          snapshot={activeSnapshot}
          myClientId={clientIdRef.current}
          onStartGame={() => sendWs({ type: 'start_game' })}
          onLeave={handleLeave}
        />
      )}

      {activeSnapshot && activeSnapshot.phase !== 'WAITING' && (
        <GameTable
          snapshot={activeSnapshot}
          myClientId={clientIdRef.current}
          isPracticeMode={Boolean(practiceState)}
          soundOn={soundOn}
          onToggleSound={handleToggleSound}
          onOpenRules={() => setRulesOpen(true)}
          onLeave={handleLeave}
          onSwapCards={handleSwapCards}
          onConfirmSwap={handleConfirmSwap}
          onPlayCards={handlePlayCards}
          onEatPile={handleEatPile}
          onSetAutoPlay={handleSetAutoPlay}
          onPlayAgain={handlePlayAgain}
        />
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-lg bg-[#1C1412] border border-[#C0352B]/65 text-xs font-medium text-[#F7F4EC] shadow-2xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </>
  );
}
