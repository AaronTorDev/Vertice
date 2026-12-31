import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Info,
  Layers,
  LogOut,
  RotateCcw,
  ScrollText,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { isCardPlayable } from '../../shared/gameEngine.ts';
import {
  getCardDetails,
  TURN_DURATION_MS,
  type ActionEvent,
  type Card,
  type EffectiveState,
  type PublicGameSnapshot,
  type PublicPlayerSnapshot,
} from '../../shared/types.ts';
import { CardVisual } from './CardVisual.tsx';

interface GameTableProps {
  snapshot: PublicGameSnapshot;
  myClientId: string;
  isPracticeMode: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
  onOpenRules: () => void;
  onLeave: () => void;
  onSwapCards: (handCardId: string, faceUpCardId: string) => void;
  onConfirmSwap: () => void;
  onPlayCards: (cardIds: string[]) => void;
  onEatPile: () => void;
  onSetAutoPlay: (enabled: boolean) => void;
  onPlayAgain: () => void;
}

function formatRequirementTerse(effective: EffectiveState): string {
  switch (effective.mode) {
    case 'FREE':
      return 'Mesa libre';
    case 'VALUE':
      return `≥ ${effective.minValue ?? 1}`;
    case 'HIGH_ONLY':
      return '9 o 10';
    case 'LOW_ONLY':
      return '1 o 2';
    case 'COLAPSO':
      return '¡Colapso!';
  }
}

function getClockwiseOpponents(
  players: PublicPlayerSnapshot[],
  mySeat: number
): { left?: PublicPlayerSnapshot; top?: PublicPlayerSnapshot; right?: PublicPlayerSnapshot } {
  const sorted = [...players].sort((a, b) => a.seat - b.seat);
  const myIdx = sorted.findIndex((p) => p.seat === mySeat);
  if (myIdx === -1) return {};

  const rotated: PublicPlayerSnapshot[] = [];
  for (let i = 1; i < sorted.length; i++) {
    rotated.push(sorted[(myIdx + i) % sorted.length]);
  }

  if (rotated.length === 1) return { top: rotated[0] };
  if (rotated.length === 2) return { left: rotated[0], right: rotated[1] };
  return { left: rotated[0], top: rotated[1], right: rotated[2] };
}

function getSeatDirection(
  actorSeat: number,
  mySeat: number,
  opponents: { left?: PublicPlayerSnapshot; top?: PublicPlayerSnapshot; right?: PublicPlayerSnapshot }
): 'bottom' | 'top' | 'left' | 'right' {
  if (actorSeat === mySeat) return 'bottom';
  if (opponents.left?.seat === actorSeat) return 'left';
  if (opponents.top?.seat === actorSeat) return 'top';
  if (opponents.right?.seat === actorSeat) return 'right';
  return 'top';
}

function TimerBar({ secondsLeft }: { secondsLeft: number }) {
  const pct = Math.max(0, Math.min(100, (secondsLeft / (TURN_DURATION_MS / 1000)) * 100));
  const urgent = secondsLeft <= 6;
  return (
    <div className="flex items-center gap-1.5 w-full">
      <div className="flex-1 h-1 rounded-full bg-black/35 overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ease-linear ${
            urgent ? 'bg-[#E86A5F]' : 'bg-[#DEC07D]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        className={`font-mono text-[10px] font-semibold tabular-nums leading-none ${
          urgent ? 'text-[#E86A5F]' : 'text-[#DEC07D]'
        }`}
      >
        {secondsLeft}s
      </span>
    </div>
  );
}

function OpponentSeat({
  player,
  isActive,
  isSwapPhase,
  secondsLeft,
  side = false,
  onInspectChange,
}: {
  player: PublicPlayerSnapshot;
  isActive: boolean;
  isSwapPhase: boolean;
  secondsLeft: number | null;
  side?: boolean;
  onInspectChange: (card: Card | null) => void;
}) {
  const miniBacks = Math.min(player.handCount, 6);

  return (
    <div
      className={`flex flex-col items-center gap-1 select-none min-w-0 rounded-2xl px-2.5 py-2 transition-all duration-200 ${
        isActive
          ? 'bg-[#DEC07D]/[0.10] animate-turn-glow'
          : 'bg-transparent'
      }`}
    >
      {/* Nameplate */}
      <div className="flex items-center gap-1.5 leading-none max-w-full">
        <span
          className={`font-display text-xs sm:text-sm font-semibold truncate max-w-[110px] ${
            isActive ? 'text-[#F5DFA4]' : 'text-[#F7F4EC]/90'
          }`}
        >
          {player.name}
        </span>
        <span className="font-mono text-[10px] text-[#F7F4EC]/60 tabular-nums shrink-0">
          · {player.handCount}
        </span>
        {player.autoPlay && !player.isBot && (
          <span
            title="Modo automático (AFK)"
            className="inline-flex items-center gap-0.5 text-[9px] font-mono text-[#DEC07D]"
          >
            <Bot className="w-3 h-3" />
          </span>
        )}
        {!isActive && isSwapPhase && player.swapConfirmed && (
          <Check className="w-3 h-3 text-[#DEC07D] shrink-0" />
        )}
      </div>

      {/* Turn timer bar when active */}
      {isActive && !player.isBot && !player.autoPlay && secondsLeft !== null && (
        <div className="w-full max-w-[140px]">
          <TimerBar secondsLeft={secondsLeft} />
        </div>
      )}

      {/* Cards directly on the felt */}
      <div className={`flex items-center justify-center ${side ? 'flex-col gap-1.5' : 'gap-2.5'}`}>
        <div className="flex items-center gap-1">
          {[0, 1, 2].map((slotIdx) => {
            const upCard = player.faceUp[slotIdx];
            const hasDown = slotIdx < player.faceDownCount;
            if (!upCard && !hasDown) {
              return (
                <div
                  key={slotIdx}
                  className="card-fit-opp border border-dashed border-[#F7F4EC]/15 shrink-0"
                />
              );
            }
            return (
              <div key={slotIdx} className="relative card-fit-opp shrink-0">
                {hasDown && (
                  <CardVisual
                    faceDown
                    size="fit-opp"
                    className={upCard ? 'translate-y-[3px] opacity-95' : ''}
                  />
                )}
                {upCard && (
                  <div className="absolute inset-0">
                    <CardVisual
                      card={upCard}
                      size="fit-opp"
                      onInspectChange={onInspectChange}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Compact hand fan */}
        {player.handCount > 0 && (
          <div className="hidden md:flex items-center -space-x-4 shrink-0">
            {Array.from({ length: miniBacks }).map((_, i) => (
              <div
                key={i}
                className="w-5 h-7 rounded-[3px] border border-[#C69C4E]/55 bg-[#142E28] shadow shrink-0"
                style={{
                  transform: `rotate(${(i - (miniBacks - 1) / 2) * 4}deg)`,
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CardDescriptionBox({ card }: { card: Card | null }) {
  const details = card ? getCardDetails(card) : null;

  return (
    <div
      className={`w-full min-h-[82px] sm:min-h-[108px] max-h-[150px] overflow-y-auto card-scroll rounded-xl border px-3.5 py-2.5 flex items-start gap-3 transition-colors ${
        details
          ? details.isColapso
            ? 'bg-[#211210]/94 border-[#C0352B]/70'
            : 'bg-[#0C221D]/94 border-[#C69C4E]/50'
          : 'bg-[#0A1D18]/65 border-[#F7F4EC]/12'
      }`}
    >
      {card && details ? (
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-xs sm:text-sm font-semibold text-[#F7F4EC]">
              {details.title}
            </span>
            <span className="text-[10px] font-mono text-[#DEC07D] whitespace-nowrap shrink-0">
              {details.tag}
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-[#F7F4EC]/92 leading-snug">
            {details.summary}
          </p>
          <p className="text-[10.5px] sm:text-[11px] text-[#DEC07D]/85 leading-snug">
            {details.ruleNote}
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 text-[#F7F4EC]/50 my-auto">
          <Info className="w-4 h-4 text-[#DEC07D]/70 shrink-0" />
          <span className="text-xs leading-snug">
            Pasa el cursor o muévete con las flechas sobre una carta para leer su efecto completo.
          </span>
        </div>
      )}
    </div>
  );
}

export function GameTable({
  snapshot,
  myClientId,
  isPracticeMode,
  soundOn,
  onToggleSound,
  onOpenRules,
  onLeave,
  onSwapCards,
  onConfirmSwap,
  onPlayCards,
  onEatPile,
  onSetAutoPlay,
  onPlayAgain,
}: GameTableProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [swapHandId, setSwapHandId] = useState<string | null>(null);
  const [swapFaceUpId, setSwapFaceUpId] = useState<string | null>(null);
  const [inspectedCard, setInspectedCard] = useState<Card | null>(null);
  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  // Keyboard navigation cursor state
  const [focusZone, setFocusZone] = useState<'hand' | 'faceUp' | 'faceDown'>('hand');
  const [focusIndex, setFocusIndex] = useState<number>(0);

  // Live 25s turn countdown clock
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [turnObserved, setTurnObserved] = useState<{ key: string; at: number }>({
    key: '',
    at: Date.now(),
  });
  // Animated recent event overlay
  const [visibleEvent, setVisibleEvent] = useState<ActionEvent | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!snapshot.lastEvent) return;
    const ev = snapshot.lastEvent;
    setVisibleEvent(ev);
    const t = window.setTimeout(() => {
      setVisibleEvent((curr) => (curr?.id === ev.id ? null : curr));
    }, 1250);
    return () => window.clearTimeout(t);
  }, [snapshot.lastEvent?.id]);

  const me = snapshot.players.find((p) => p.id === myClientId);
  const mySeat = me?.seat ?? 0;

  const isSwapPhase = snapshot.phase === 'SWAP';
  const isPlaying = snapshot.phase === 'PLAYING';
  const isGameOver = snapshot.phase === 'GAME_OVER';
  const isMyTurn = isPlaying && snapshot.currentTurnSeat === mySeat;
  const isMySwapTurn = isSwapPhase && snapshot.swapTurnSeat === mySeat;
  const myActiveTurn = (isMyTurn || isMySwapTurn) && !me?.autoPlay;

  const currentActiveSeat = isSwapPhase ? snapshot.swapTurnSeat : snapshot.currentTurnSeat;
  const turnKey = `${snapshot.lastActionId}_${currentActiveSeat}_${snapshot.phase}`;

  useEffect(() => {
    setTurnObserved((prev) => (prev.key === turnKey ? prev : { key: turnKey, at: Date.now() }));
  }, [turnKey]);

  const secondsLeft =
    snapshot.autoPlayEnabled && (isSwapPhase || isPlaying)
      ? Math.max(
          0,
          Math.ceil((TURN_DURATION_MS - Math.max(0, nowMs - turnObserved.at)) / 1000)
        )
      : null;

  const activeZone: 'hand' | 'faceUp' | 'faceDown' | 'empty' = useMemo(() => {
    if (!me) return 'empty';
    if (me.hand.length > 0) return 'hand';
    if (me.faceUp.length > 0) return 'faceUp';
    if (me.faceDownCount > 0) return 'faceDown';
    return 'empty';
  }, [me]);

  // Keep keyboard focusZone synced to valid zone
  useEffect(() => {
    if (isSwapPhase) {
      if (focusZone !== 'hand' && focusZone !== 'faceUp') {
        setFocusZone('hand');
        setFocusIndex(0);
      }
    } else if (activeZone !== 'empty') {
      setFocusZone(activeZone);
    }
  }, [isSwapPhase, activeZone]);

  useEffect(() => {
    setSelectedIds([]);
  }, [snapshot.lastActionId, snapshot.currentTurnSeat, snapshot.phase]);

  useEffect(() => {
    if (!isMySwapTurn) {
      setSwapHandId(null);
      setSwapFaceUpId(null);
    }
  }, [isMySwapTurn]);

  useEffect(() => {
    if (swapHandId && swapFaceUpId && isMySwapTurn) {
      onSwapCards(swapHandId, swapFaceUpId);
      setSwapHandId(null);
      setSwapFaceUpId(null);
    }
  }, [swapHandId, swapFaceUpId, isMySwapTurn, onSwapCards]);

  const opponents = useMemo(
    () => getClockwiseOpponents(snapshot.players, mySeat),
    [snapshot.players, mySeat]
  );

  const activeCards: Card[] = useMemo(() => {
    if (!me) return [];
    if (activeZone === 'hand') return me.hand;
    if (activeZone === 'faceUp') return me.faceUp;
    return [];
  }, [me, activeZone]);

  const hasValidMove = useMemo(() => {
    if (!me) return false;
    if (activeZone === 'faceDown') return true;
    return activeCards.some((c) => isCardPlayable(c, snapshot.effectiveState));
  }, [me, activeZone, activeCards, snapshot.effectiveState]);

  const valueCountsInHand = useMemo(() => {
    const map = new Map<number, Card[]>();
    if (!me) return map;
    for (const c of me.hand) {
      if (c.kind === 'value' && typeof c.value === 'number') {
        const list = map.get(c.value) ?? [];
        list.push(c);
        map.set(c.value, list);
      }
    }
    return map;
  }, [me]);

  const fourOfAKindGroup = useMemo(() => {
    if (activeZone !== 'hand') return null;
    for (const [val, group] of valueCountsInHand.entries()) {
      if (group.length === 4 && isCardPlayable(group[0], snapshot.effectiveState)) {
        return { value: val, cards: group };
      }
    }
    return null;
  }, [activeZone, valueCountsInHand, snapshot.effectiveState]);

  const activeTurnPlayer = snapshot.players.find(
    (p) => p.seat === (isSwapPhase ? snapshot.swapTurnSeat : snapshot.currentTurnSeat)
  );

  const handleCardSelect = (card: Card, zone: 'hand' | 'faceUp') => {
    if (me?.autoPlay) return;
    if (isSwapPhase && isMySwapTurn) {
      if (zone === 'hand') {
        setSwapHandId((prev) => (prev === card.id ? null : card.id));
      } else {
        setSwapFaceUpId((prev) => (prev === card.id ? null : card.id));
      }
      return;
    }

    if (!isMyTurn || activeZone !== zone) return;
    if (!isCardPlayable(card, snapshot.effectiveState)) return;

    setSelectedIds((prev) => {
      if (prev.includes(card.id)) return prev.filter((id) => id !== card.id);
      if (prev.length === 0) return [card.id];
      const firstSelected = activeCards.find((c) => c.id === prev[0]);
      if (
        firstSelected &&
        firstSelected.kind === 'value' &&
        card.kind === 'value' &&
        firstSelected.value === card.value
      ) {
        return [...prev, card.id];
      }
      return [card.id];
    });
  };

  const handleFaceDownSelect = (slotId: string) => {
    if (me?.autoPlay || !isMyTurn || activeZone !== 'faceDown') return;
    setSelectedIds((prev) => (prev.includes(slotId) ? [] : [slotId]));
  };

  const handlePlaySelected = () => {
    if (!isMyTurn || selectedIds.length === 0 || me?.autoPlay) return;
    onPlayCards(selectedIds);
    setSelectedIds([]);
  };

  const handlePlayFourToVoid = () => {
    if (!isMyTurn || !fourOfAKindGroup || me?.autoPlay) return;
    onPlayCards(fourOfAKindGroup.cards.map((c) => c.id));
    setSelectedIds([]);
  };

  const isColapsoActive = snapshot.effectiveState.mode === 'COLAPSO';

  // Clamp focusIndex to available items in focusZone
  const focusedListLength = !me
    ? 0
    : focusZone === 'hand'
      ? me.hand.length
      : focusZone === 'faceUp'
        ? me.faceUp.length
        : me.faceDownIds.length;

  useEffect(() => {
    if (focusedListLength > 0 && focusIndex >= focusedListLength) {
      setFocusIndex(focusedListLength - 1);
    }
  }, [focusedListLength, focusIndex]);

  // PC Keyboard Navigation: Arrow keys to move, Space to select/deselect, Enter to play/confirm
  useEffect(() => {
    if (!myActiveTurn || voidModalOpen || isGameOver) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (!me) return;

      const listLen =
        focusZone === 'hand'
          ? me.hand.length
          : focusZone === 'faceUp'
            ? me.faceUp.length
            : me.faceDownIds.length;

      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        if (listLen === 0) return;
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = (focusIndex + delta + listLen) % listLen;
        setFocusIndex(nextIdx);
        if (focusZone === 'hand') setInspectedCard(me.hand[nextIdx] ?? null);
        else if (focusZone === 'faceUp') setInspectedCard(me.faceUp[nextIdx] ?? null);
        return;
      }

      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && isSwapPhase) {
        e.preventDefault();
        const nextZone = focusZone === 'hand' ? 'faceUp' : 'hand';
        const nextLen = nextZone === 'hand' ? me.hand.length : me.faceUp.length;
        if (nextLen === 0) return;
        const clamped = Math.min(focusIndex, nextLen - 1);
        setFocusZone(nextZone);
        setFocusIndex(clamped);
        setInspectedCard(nextZone === 'hand' ? me.hand[clamped] : me.faceUp[clamped]);
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        if (focusZone === 'hand' && me.hand[focusIndex]) {
          const c = me.hand[focusIndex];
          setInspectedCard(c);
          handleCardSelect(c, 'hand');
        } else if (focusZone === 'faceUp' && me.faceUp[focusIndex]) {
          const c = me.faceUp[focusIndex];
          setInspectedCard(c);
          handleCardSelect(c, 'faceUp');
        } else if (focusZone === 'faceDown' && me.faceDownIds[focusIndex]) {
          handleFaceDownSelect(me.faceDownIds[focusIndex]);
        }
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        if (isSwapPhase && isMySwapTurn) {
          onConfirmSwap();
        } else if (isPlaying && isMyTurn) {
          if (selectedIds.length > 0) {
            onPlayCards(selectedIds);
            setSelectedIds([]);
          } else if (isColapsoActive || !hasValidMove) {
            onEatPile();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    myActiveTurn,
    voidModalOpen,
    isGameOver,
    me,
    focusZone,
    focusIndex,
    isSwapPhase,
    isMySwapTurn,
    isPlaying,
    isMyTurn,
    selectedIds,
    isColapsoActive,
    hasValidMove,
  ]);

  const selectedFourValue =
    selectedIds.length === 4 &&
    activeZone === 'hand' &&
    activeCards.find((c) => c.id === selectedIds[0])?.kind === 'value';

  const winner = snapshot.players.find((p) => p.seat === snapshot.winnerSeat);
  const canHostRestart =
    isPracticeMode || snapshot.hostId === myClientId || snapshot.players.length >= 2;
  const terseReq = formatRequirementTerse(snapshot.effectiveState);

  const eventDir = visibleEvent
    ? getSeatDirection(visibleEvent.actorSeat, mySeat, opponents)
    : 'top';
  const flyAnimClass =
    eventDir === 'bottom'
      ? 'animate-fly-bottom'
      : eventDir === 'left'
        ? 'animate-fly-left'
        : eventDir === 'right'
          ? 'animate-fly-right'
          : 'animate-fly-top';

  return (
    <div className="h-[100dvh] w-screen overflow-hidden felt-surface grid grid-rows-[auto_minmax(0,1fr)_auto] text-[#F7F4EC] relative">
      {/* Row 1: Compact Single-Line HUD */}
      <header className="h-10 sm:h-11 px-3 sm:px-5 flex items-center justify-between gap-3 border-b border-[#F7F4EC]/10 bg-[#0A1C18]/80 backdrop-blur-xs z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-display text-base font-bold tracking-tight text-[#F7F4EC] whitespace-nowrap">
            Vértice
          </span>
          <span className="text-[#F7F4EC]/25" aria-hidden="true">·</span>
          <span className="text-[11px] font-mono text-[#DEC07D] whitespace-nowrap tabular-nums">
            {isPracticeMode ? `CPU · ${snapshot.players.length}j` : snapshot.roomCode}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setLogOpen((v) => !v)}
            title="Registro"
            aria-label="Registro"
            className="p-1.5 rounded-lg text-[#F7F4EC]/80 hover:text-[#F7F4EC] hover:bg-[#F7F4EC]/10 transition-colors cursor-pointer"
          >
            <ScrollText className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            title="Reglas"
            aria-label="Reglas"
            className="p-1.5 rounded-lg text-[#F7F4EC]/80 hover:text-[#F7F4EC] hover:bg-[#F7F4EC]/10 transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundOn ? 'Silenciar' : 'Activar sonido'}
            className="p-1.5 rounded-lg text-[#F7F4EC]/80 hover:text-[#F7F4EC] hover:bg-[#F7F4EC]/10 transition-colors cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onLeave}
            aria-label="Salir"
            className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-[#F7F4EC]/85 bg-[#F7F4EC]/8 hover:bg-[#F7F4EC]/15 border border-[#F7F4EC]/12 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Slide-Over Activity Log */}
      {logOpen && (
        <aside className="absolute right-3 top-12 z-30 w-72 max-h-[65dvh] rounded-xl bg-[#0C211C]/96 border border-[#C69C4E]/35 shadow-2xl flex flex-col overflow-hidden backdrop-blur-xs">
          <div className="px-4 py-2 border-b border-[#F7F4EC]/10 flex items-center justify-between">
            <span className="text-xs font-display font-semibold text-[#DEC07D]">Registro</span>
            <button
              type="button"
              onClick={() => setLogOpen(false)}
              className="p-1 text-[#F7F4EC]/60 hover:text-[#F7F4EC] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <ul className="overflow-y-auto card-scroll p-3 space-y-2 text-xs">
            {snapshot.logs
              .slice()
              .reverse()
              .map((entry) => (
                <li
                  key={entry.id}
                  className={`leading-snug pb-1.5 border-b border-[#F7F4EC]/6 last:border-0 last:pb-0 ${
                    entry.tone === 'colapso'
                      ? 'text-[#E86A5F]'
                      : entry.tone === 'void'
                        ? 'text-[#DEC07D]'
                        : entry.tone === 'eat'
                          ? 'text-[#F3B078]'
                          : entry.tone === 'win'
                            ? 'text-[#7BE0B8] font-semibold'
                            : 'text-[#F7F4EC]/80'
                  }`}
                >
                  {entry.text}
                </li>
              ))}
          </ul>
        </aside>
      )}

      {/* Row 2: Main Felt Arena */}
      <main className="min-h-0 w-full max-w-7xl mx-auto px-2 sm:px-5 py-1.5 grid grid-rows-[auto_minmax(0,1fr)_auto] gap-1.5 relative">
        {/* Top Opponent Seat */}
        <div className="flex justify-center items-center min-h-[4px]">
          {opponents.top && (
            <OpponentSeat
              player={opponents.top}
              isActive={
                isSwapPhase
                  ? snapshot.swapTurnSeat === opponents.top.seat
                  : isPlaying && snapshot.currentTurnSeat === opponents.top.seat
              }
              isSwapPhase={isSwapPhase}
              secondsLeft={secondsLeft}
              onInspectChange={setInspectedCard}
            />
          )}
        </div>

        {/* Center Band: Left Seat — Center Piles — Right Seat */}
        <div className="min-h-0 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:gap-4 relative">
          {/* Left Seat */}
          <div className="flex items-center justify-center">
            {opponents.left && (
              <OpponentSeat
                player={opponents.left}
                isActive={
                  isSwapPhase
                    ? snapshot.swapTurnSeat === opponents.left.seat
                    : isPlaying && snapshot.currentTurnSeat === opponents.left.seat
                }
                isSwapPhase={isSwapPhase}
                secondsLeft={secondsLeft}
                side
                onInspectChange={setInspectedCard}
              />
            )}
          </div>

          {/* Center Piles + Action Animation Layer */}
          <div className="min-h-0 flex flex-col items-center justify-center gap-1.5 relative">
            {/* Requirement badge */}
            <div
              className={`px-3 py-0.5 rounded-md font-mono text-[11px] sm:text-xs font-semibold leading-snug whitespace-nowrap ${
                isSwapPhase
                  ? 'bg-[#0C211C]/75 border border-[#C69C4E]/35 text-[#DEC07D]'
                  : isColapsoActive
                    ? 'bg-[#3C1412]/90 border border-[#C0352B] text-[#F7F4EC] animate-slam-pulse'
                    : 'bg-[#0C211C]/70 border border-[#F7F4EC]/12 text-[#F7F4EC]/90'
              }`}
            >
              {isSwapPhase
                ? isMySwapTurn
                  ? 'Intercambio'
                  : `Ordena ${activeTurnPlayer?.name ?? ''}`
                : isPlaying
                  ? terseReq
                  : 'Fin'}
            </div>

            {/* Mazo · Pozo · Vacío */}
            <div className="flex items-center justify-center gap-4 sm:gap-8 lg:gap-11 relative">
              {/* Mazo */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="relative card-fit-center">
                  {snapshot.deckCount > 0 ? (
                    <>
                      {snapshot.deckCount > 4 && (
                        <div className="absolute inset-0 rounded-[inherit] bg-[#0D211C] border border-[#C69C4E]/35 translate-x-1 translate-y-1" />
                      )}
                      <CardVisual faceDown size="fit-center" />
                    </>
                  ) : (
                    <div className="w-full h-full rounded-[inherit] border border-dashed border-[#F7F4EC]/20 flex items-center justify-center">
                      <span className="text-[10px] font-mono text-[#F7F4EC]/40">0</span>
                    </div>
                  )}
                </div>
                <span className="text-[10px] sm:text-[11px] font-mono text-[#F7F4EC]/70 leading-none tabular-nums">
                  Mazo {snapshot.deckCount}
                </span>
              </div>

              {/* El Pozo */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="relative card-fit-center flex items-center justify-center">
                  {snapshot.pileTopCards.length === 0 && !snapshot.ghostCard ? (
                    <div className="w-full h-full rounded-[inherit] border border-dashed border-[#C69C4E]/35 flex items-center justify-center">
                      <Layers className="w-4 h-4 text-[#C69C4E]/45" />
                    </div>
                  ) : (
                    <>
                      {snapshot.pileTopCards.map((card, idx) => {
                        const isTop = idx === snapshot.pileTopCards.length - 1;
                        const angle = isTop ? 0 : (idx % 2 === 0 ? -1 : 1) * (3 + (idx % 3) * 1.5);
                        return (
                          <div
                            key={card.id}
                            className={`absolute inset-0 flex items-center justify-center ${
                              isTop && !snapshot.ghostCard ? 'animate-card-enter' : ''
                            }`}
                            style={{
                              transform: `rotate(${angle}deg)`,
                              zIndex: idx + 1,
                            }}
                          >
                            <CardVisual
                              card={card}
                              size="fit-center"
                              onInspectChange={isTop ? setInspectedCard : undefined}
                              className={snapshot.ghostCard && isTop ? 'opacity-65' : ''}
                            />
                          </div>
                        );
                      })}

                      {snapshot.ghostCard && (
                        <div
                          className="absolute inset-0 flex items-center justify-center z-20"
                          style={{ transform: 'translate(6px, -6px) rotate(3deg)' }}
                        >
                          <CardVisual
                            card={{
                              id: 'ghost_overlay',
                              kind: 'value',
                              value: snapshot.ghostCard.value,
                              name: snapshot.ghostCard.name,
                            }}
                            size="fit-center"
                            isGhost
                            onInspectChange={setInspectedCard}
                          />
                        </div>
                      )}
                    </>
                  )}

                  {/* Directional Flying Card Animation Overlay */}
                  {visibleEvent && visibleEvent.cards.length > 0 && (
                    <div
                      key={visibleEvent.id}
                      className={`absolute inset-0 flex items-center justify-center pointer-events-none z-30 ${flyAnimClass}`}
                    >
                      <CardVisual card={visibleEvent.cards[0]} size="fit-center" />
                    </div>
                  )}
                </div>
                <span className="text-[10px] sm:text-[11px] font-mono text-[#DEC07D] leading-none tabular-nums">
                  Pozo {snapshot.pileCount}
                  {snapshot.ghostCard ? ` · F:${snapshot.ghostCard.value}` : ''}
                </span>
              </div>

              {/* El Vacío */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setVoidModalOpen(true)}
                  title="Ver El Vacío"
                  className="relative card-fit-center border border-[#7A2E4D]/65 bg-[#170F14]/70 hover:border-[#C69C4E] transition-colors flex items-center justify-center cursor-pointer overflow-hidden"
                >
                  {snapshot.voidCards.length > 0 ? (
                    <div className="opacity-55 scale-95 pointer-events-none">
                      <CardVisual
                        card={snapshot.voidCards[snapshot.voidCards.length - 1]}
                        size="fit-center"
                      />
                    </div>
                  ) : (
                    <div className="w-6 h-6 rounded-full border border-[#F7F4EC]/20 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#7A2E4D]/70" />
                    </div>
                  )}
                </button>
                <span className="text-[10px] sm:text-[11px] font-mono text-[#F7F4EC]/70 leading-none tabular-nums">
                  Vacío {snapshot.voidCount}
                </span>
              </div>
            </div>

            {/* Brief Floating Action Callout so humans instantly follow what happened */}
            {visibleEvent && (
              <div
                key={`lbl_${visibleEvent.id}`}
                className={`pointer-events-none absolute -top-2 left-1/2 z-40 px-3 py-1 rounded-lg font-display text-xs sm:text-sm font-semibold shadow-xl whitespace-nowrap border animate-event-banner ${
                  visibleEvent.type === 'colapso'
                    ? 'bg-[#3C1412]/95 border-[#C0352B] text-[#F7F4EC]'
                    : visibleEvent.type === 'purga' || visibleEvent.type === 'four_void'
                      ? 'bg-[#2C1420]/95 border-[#DEC07D]/70 text-[#F5DFA4]'
                      : visibleEvent.type === 'eat' || visibleEvent.type === 'blind_fail'
                        ? 'bg-[#331B12]/95 border-[#E39A62] text-[#F7F4EC]'
                        : 'bg-[#0C211C]/95 border-[#DEC07D]/60 text-[#F7F4EC]'
                }`}
              >
                {visibleEvent.label}
              </div>
            )}
          </div>

          {/* Right Seat */}
          <div className="flex items-center justify-center">
            {opponents.right && (
              <OpponentSeat
                player={opponents.right}
                isActive={
                  isSwapPhase
                    ? snapshot.swapTurnSeat === opponents.right.seat
                    : isPlaying && snapshot.currentTurnSeat === opponents.right.seat
                }
                isSwapPhase={isSwapPhase}
                secondsLeft={secondsLeft}
                side
                onInspectChange={setInspectedCard}
              />
            )}
          </div>
        </div>

        {/* Bottom Felt Row: My 3 Table Cards (with turn glow!) + Roomy Hover Description Box */}
        {me && (
          <div className="grid grid-cols-1 md:grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,0.45fr)_auto_minmax(0,1fr)] items-end gap-2.5 sm:gap-4 px-1 pb-0.5">
            <div className="hidden lg:block" />

            {/* My 3 Table Slots on the Felt */}
            <div
              className={`flex items-center justify-center gap-2 sm:gap-3 shrink-0 rounded-2xl px-2.5 py-1.5 justify-self-center transition-all duration-200 ${
                (isMyTurn && activeZone !== 'hand') || isMySwapTurn
                  ? 'bg-[#DEC07D]/[0.10] animate-turn-glow'
                  : 'bg-transparent'
              }`}
            >
              {[0, 1, 2].map((slotIdx) => {
                const upCard = me.faceUp[slotIdx];
                const downId = me.faceDownIds[slotIdx];
                const hasDown = Boolean(downId);

                if (!upCard && !hasDown) {
                  return (
                    <div
                      key={slotIdx}
                      className="card-fit-table border border-dashed border-[#F7F4EC]/18 shrink-0"
                    />
                  );
                }

                const upSelected = upCard
                  ? swapFaceUpId === upCard.id || selectedIds.includes(upCard.id)
                  : false;
                const downSelected = downId ? selectedIds.includes(downId) : false;

                const isUpFocused =
                  myActiveTurn && focusZone === 'faceUp' && focusIndex === slotIdx && Boolean(upCard);
                const isDownFocused =
                  myActiveTurn && focusZone === 'faceDown' && focusIndex === slotIdx && !upCard && hasDown;

                const upPlayable = upCard
                  ? (isSwapPhase && isMySwapTurn) ||
                    (isMyTurn &&
                      activeZone === 'faceUp' &&
                      isCardPlayable(upCard, snapshot.effectiveState))
                  : false;
                const upDimmed =
                  Boolean(upCard) &&
                  isMyTurn &&
                  activeZone === 'faceUp' &&
                  !isCardPlayable(upCard!, snapshot.effectiveState);

                return (
                  <div
                    key={slotIdx}
                    className={`relative card-fit-table shrink-0 rounded-[8px] ${
                      isUpFocused || isDownFocused
                        ? 'ring-2 ring-offset-2 ring-offset-[#13312A] ring-[#F5DFA4]'
                        : ''
                    }`}
                  >
                    {hasDown && (
                      <CardVisual
                        faceDown
                        size="fit-table"
                        selected={downSelected}
                        disabled={!(isMyTurn && activeZone === 'faceDown' && !me.autoPlay)}
                        onClick={
                          isMyTurn && activeZone === 'faceDown' && !me.autoPlay
                            ? () => handleFaceDownSelect(downId)
                            : undefined
                        }
                        className={upCard ? 'translate-y-[5px] opacity-95' : ''}
                      />
                    )}
                    {upCard && (
                      <div className="absolute inset-0">
                        <CardVisual
                          card={upCard}
                          size="fit-table"
                          selected={upSelected}
                          playable={upPlayable}
                          dimmed={upDimmed}
                          onInspectChange={setInspectedCard}
                          disabled={!(isMySwapTurn || (isMyTurn && activeZone === 'faceUp')) || me.autoPlay}
                          onClick={
                            (isMySwapTurn || (isMyTurn && activeZone === 'faceUp')) && !me.autoPlay
                              ? () => handleCardSelect(upCard, 'faceUp')
                              : undefined
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Roomy Readable Card Description Box */}
            <div className="min-w-0 w-full md:max-w-[440px] md:justify-self-end">
              <CardDescriptionBox card={inspectedCard} />
            </div>
          </div>
        )}
      </main>

      {/* Row 3: Player Hand Panel with Turn Glow + 25s Timer + Auto Mode */}
      {me && (
        <section
          className={`w-full border-t px-3 sm:px-5 pt-1.5 pb-2 transition-all duration-200 ${
            isMyTurn || isMySwapTurn
              ? 'bg-[#123229]/96 border-[#DEC07D] shadow-[0_-6px_28px_rgba(222,192,125,0.28)]'
              : 'bg-[#0A1D18]/92 border-[#F7F4EC]/12'
          }`}
        >
          <div className="max-w-7xl mx-auto">
            {/* Action Row */}
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="font-display text-xs sm:text-sm font-semibold text-[#F7F4EC] truncate">
                  {me.name}
                </span>
                <span
                  className={`text-[10px] font-mono font-semibold px-1.5 py-[2px] rounded whitespace-nowrap ${
                    isMyTurn || isMySwapTurn
                      ? 'bg-[#DEC07D] text-[#0F2621]'
                      : 'text-[#F7F4EC]/50'
                  }`}
                >
                  {me.autoPlay
                    ? 'Auto (AFK)'
                    : isSwapPhase
                      ? isMySwapTurn
                        ? 'Ordena'
                        : me.swapConfirmed
                          ? 'Listo'
                          : 'Espera'
                      : isMyTurn
                        ? 'Tu turno'
                        : activeTurnPlayer?.name ?? '...'}
                </span>

                {/* Live 25s countdown bar when it's my turn */}
                {(isMyTurn || isMySwapTurn) && !me.autoPlay && secondsLeft !== null && (
                  <div className="w-24 sm:w-32 shrink-0">
                    <TimerBar secondsLeft={secondsLeft} />
                  </div>
                )}

                <span className="hidden lg:inline text-[10px] font-mono text-[#F7F4EC]/38 whitespace-nowrap ml-1">
                  ← → · Espacio · Enter
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {me.autoPlay && (
                  <button
                    type="button"
                    onClick={() => onSetAutoPlay(false)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#DEC07D] text-[#0F2621] text-[11px] sm:text-xs font-semibold hover:bg-[#F5DFA4] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    Retomar control
                  </button>
                )}

                {!me.autoPlay && isSwapPhase && isMySwapTurn && (
                  <button
                    type="button"
                    onClick={onConfirmSwap}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#C69C4E] text-[#0F2621] text-[11px] sm:text-xs font-semibold hover:bg-[#DEC07D] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Confirmar
                  </button>
                )}

                {!me.autoPlay && isPlaying && isMyTurn && (
                  <>
                    {fourOfAKindGroup && (
                      <button
                        type="button"
                        onClick={handlePlayFourToVoid}
                        className="px-2.5 py-1 rounded-md bg-[#7A2E4D] hover:bg-[#93395E] text-[#F7F4EC] text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        4× {fourOfAKindGroup.value} Vacío
                      </button>
                    )}

                    {(snapshot.pileCount > 0 ||
                      isColapsoActive ||
                      snapshot.ghostCard !== null ||
                      !hasValidMove) && (
                      <button
                        type="button"
                        onClick={onEatPile}
                        title={
                          !hasValidMove || isColapsoActive
                            ? 'Recoger el pozo e iniciar turno libre'
                            : 'Opcional: recoger el pozo para guardar tus cartas e iniciar turno libre'
                        }
                        className={`px-3 py-1 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          !hasValidMove || isColapsoActive
                            ? 'bg-[#C0352B] hover:bg-[#D64338] text-[#F7F4EC]'
                            : 'bg-[#F7F4EC]/10 hover:bg-[#C0352B]/85 border border-[#F7F4EC]/20 text-[#F7F4EC]'
                        }`}
                      >
                        Recoger ({snapshot.pileCount})
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={handlePlaySelected}
                      className={`px-3 py-1 rounded-md text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                        selectedIds.length > 0
                          ? 'bg-[#C69C4E] text-[#0F2621] hover:bg-[#DEC07D] cursor-pointer'
                          : 'bg-[#F7F4EC]/10 text-[#F7F4EC]/35 cursor-not-allowed'
                      }`}
                    >
                      {activeZone === 'faceDown'
                        ? 'Voltear'
                        : selectedFourValue
                          ? '4 al Vacío'
                          : selectedIds.length > 1
                            ? `Jugar (${selectedIds.length})`
                            : 'Jugar'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Hand Cards Row */}
            <div className="flex items-center justify-center gap-1.5 sm:gap-2 overflow-x-auto card-scroll pt-2 pb-1 px-1">
              {me.hand.length === 0 ? (
                <div className="text-[11px] font-mono text-[#F7F4EC]/40 py-4">
                  {activeZone === 'faceUp'
                    ? 'Juega boca arriba'
                    : activeZone === 'faceDown'
                      ? 'Voltea boca abajo'
                      : '—'}
                </div>
              ) : (
                me.hand.map((card, idx) => {
                  const playable =
                    (isSwapPhase && isMySwapTurn) ||
                    (isMyTurn &&
                      activeZone === 'hand' &&
                      isCardPlayable(card, snapshot.effectiveState));
                  const dimmed =
                    isMyTurn &&
                    activeZone === 'hand' &&
                    !isCardPlayable(card, snapshot.effectiveState);
                  const selected = swapHandId === card.id || selectedIds.includes(card.id);
                  const isFocused = myActiveTurn && focusZone === 'hand' && focusIndex === idx;
                  const countOfSame =
                    card.kind === 'value' && typeof card.value === 'number'
                      ? (valueCountsInHand.get(card.value)?.length ?? 1)
                      : 1;

                  return (
                    <div
                      key={card.id}
                      className={`rounded-[9px] shrink-0 ${
                        isFocused
                          ? 'ring-2 ring-offset-2 ring-offset-[#123229] ring-[#F5DFA4]'
                          : ''
                      }`}
                    >
                      <CardVisual
                        card={card}
                        size="fit-hand"
                        selected={selected}
                        playable={playable}
                        dimmed={dimmed}
                        badgeText={countOfSame === 4 ? '×4' : undefined}
                        onInspectChange={setInspectedCard}
                        disabled={!(isMySwapTurn || (isMyTurn && activeZone === 'hand')) || me.autoPlay}
                        onClick={
                          (isMySwapTurn || (isMyTurn && activeZone === 'hand')) && !me.autoPlay
                            ? () => {
                                setFocusZone('hand');
                                setFocusIndex(idx);
                                handleCardSelect(card, 'hand');
                              }
                            : undefined
                        }
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}

      {/* El Vacío Inspector Modal */}
      {voidModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setVoidModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[80dvh] flex flex-col rounded-xl bg-[#140F13] border border-[#7A2E4D]/60 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-[#F7F4EC]/10 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#F7F4EC]">
                El Vacío · <span className="font-mono text-sm text-[#DEC07D] tabular-nums">{snapshot.voidCount}</span>
              </h2>
              <button
                type="button"
                onClick={() => setVoidModalOpen(false)}
                className="p-1.5 rounded-lg text-[#F7F4EC]/70 hover:text-[#F7F4EC] hover:bg-[#F7F4EC]/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto card-scroll">
              {snapshot.voidCards.length === 0 ? (
                <p className="text-sm text-[#F7F4EC]/55 text-center py-6">Sin cartas fuera.</p>
              ) : (
                <div className="flex flex-wrap gap-2 justify-center">
                  {snapshot.voidCards.map((c) => (
                    <CardVisual key={c.id} card={c} size="sm" onInspectChange={setInspectedCard} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Game Over Victory Modal */}
      {isGameOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#112A24] border border-[#C69C4E]/50 shadow-2xl p-6 text-center">
            <div className="w-11 h-11 mx-auto rounded-full bg-[#C69C4E]/20 border border-[#C69C4E]/50 flex items-center justify-center text-[#DEC07D]">
              <Trophy className="w-5 h-5" />
            </div>
            <h2 className="font-display text-2xl font-semibold mt-3 text-[#F7F4EC]">
              {winner?.id === myClientId ? '¡Ganaste!' : `Ganó ${winner?.name ?? 'un jugador'}`}
            </h2>
            <p className="text-xs font-mono text-[#F7F4EC]/60 mt-1 tabular-nums">
              {snapshot.turnNumber} turnos
            </p>

            <div className="mt-5 rounded-xl border border-[#F7F4EC]/10 bg-[#0B1E1A] overflow-hidden text-left">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#F7F4EC]/10 text-[#F7F4EC]/55 font-mono">
                    <th className="py-2 px-3 font-medium">Jugador</th>
                    <th className="py-2 px-2 font-medium text-right">Restan</th>
                    <th className="py-2 px-2 font-medium text-right">Pozos</th>
                    <th className="py-2 px-3 font-medium text-right">Vacío</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.players
                    .slice()
                    .sort((a, b) => {
                      const remA = a.handCount + a.faceUp.length + a.faceDownCount;
                      const remB = b.handCount + b.faceUp.length + b.faceDownCount;
                      return remA - remB;
                    })
                    .map((p) => {
                      const rem = p.handCount + p.faceUp.length + p.faceDownCount;
                      const isWin = p.seat === snapshot.winnerSeat;
                      return (
                        <tr key={p.id} className="border-b border-[#F7F4EC]/6 last:border-0">
                          <td className="py-2 px-3 font-medium text-[#F7F4EC]">
                            {p.name}
                            {isWin && <span className="ml-1.5 text-[#DEC07D]">· 1.º</span>}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-[#F7F4EC]/80">
                            {rem}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-[#F7F4EC]/70">
                            {p.stats.pilesEaten}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[#DEC07D]">
                            {p.stats.cardsSentToVoid}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex items-center justify-center gap-3">
              {canHostRestart && (
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#C69C4E] text-[#0F2621] text-sm font-semibold hover:bg-[#DEC07D] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Jugar de nuevo
                </button>
              )}
              <button
                type="button"
                onClick={onLeave}
                className="px-5 py-2 rounded-lg border border-[#F7F4EC]/18 text-sm font-medium text-[#F7F4EC]/85 hover:bg-[#F7F4EC]/10 transition-colors cursor-pointer"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
