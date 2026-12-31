import {
  ActionEvent,
  Card,
  COLAPSO_META,
  EffectiveState,
  GameLogEntry,
  GameState,
  PlayerState,
  PublicGameSnapshot,
  RULE_CARD_META,
  RuleType,
  TURN_DURATION_MS,
  VALUE_CARD_NAMES,
} from './types.ts';

let logCounter = 0;

function nextLogId(): string {
  logCounter += 1;
  return `log_${Date.now()}_${logCounter}`;
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  let seq = 1;

  // 40 Value cards (1..10, 4 copies each)
  for (let value = 1; value <= 10; value++) {
    const name = VALUE_CARD_NAMES[value].name;
    for (let copy = 0; copy < 4; copy++) {
      deck.push({
        id: `val_${value}_${copy}_${seq++}`,
        kind: 'value',
        value,
        name,
      });
    }
  }

  // 20 Rule cards (5 types, 4 copies each)
  const rules: RuleType[] = ['via_libre', 'espejo', 'cumbre', 'base', 'purga'];
  for (const rule of rules) {
    const name = RULE_CARD_META[rule].name;
    for (let copy = 0; copy < 4; copy++) {
      deck.push({
        id: `rul_${rule}_${copy}_${seq++}`,
        kind: 'rule',
        rule,
        name,
      });
    }
  }

  // 8 Colapso cards
  for (let copy = 0; copy < 8; copy++) {
    deck.push({
      id: `col_${copy}_${seq++}`,
      kind: 'colapso',
      name: COLAPSO_META.name,
    });
  }

  return deck;
}

export function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortHand(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    const rank = (c: Card): number => {
      if (c.kind === 'value') return c.value ?? 0;
      if (c.kind === 'rule') {
        const order: Record<RuleType, number> = {
          base: 11,
          via_libre: 12,
          espejo: 13,
          cumbre: 14,
          purga: 15,
        };
        return order[c.rule ?? 'via_libre'];
      }
      return 20;
    };
    return rank(a) - rank(b) || a.id.localeCompare(b.id);
  });
}

export function createInitialGameState(
  roomCode: string,
  hostId: string,
  maxPlayers: 2 | 3 | 4,
  isPrivate: boolean,
  autoPlayEnabled = true
): GameState {
  return {
    roomCode,
    isPrivate,
    hostId,
    maxPlayers,
    autoPlayEnabled,
    phase: 'WAITING',
    players: [],
    deck: [],
    pile: [],
    voidPile: [],
    ghostCard: null,
    effectiveState: { mode: 'FREE' },
    lastPurgeAvailable: false,
    swapTurnSeat: 0,
    currentTurnSeat: 0,
    turnDeadline: null,
    turnStartedAt: null,
    winnerSeat: null,
    turnNumber: 0,
    logs: [],
    lastSoundCue: null,
    lastEvent: null,
    lastActionId: 0,
  };
}

function resetTurnTimer(state: GameState): void {
  const now = Date.now();
  state.turnStartedAt = now;
  state.turnDeadline = state.autoPlayEnabled === false ? null : now + TURN_DURATION_MS;
}

function recordEvent(
  state: GameState,
  type: ActionEvent['type'],
  player: PlayerState,
  cards: Card[],
  count: number,
  label: string
): void {
  state.lastEvent = {
    id: state.lastActionId + 1,
    type,
    actorSeat: player.seat,
    actorName: player.name,
    cards: cards.map((c) => ({ ...c })),
    count,
    label,
    timestamp: Date.now(),
  };
}

function addLog(
  state: GameState,
  text: string,
  tone: GameLogEntry['tone'] = 'neutral'
): void {
  state.logs.push({
    id: nextLogId(),
    text,
    tone,
    timestamp: Date.now(),
  });
  if (state.logs.length > 40) {
    state.logs = state.logs.slice(state.logs.length - 40);
  }
}

export function getPlayerBySeat(state: GameState, seat: number): PlayerState | undefined {
  return state.players.find((p) => p.seat === seat);
}

export function getPlayerById(state: GameState, id: string): PlayerState | undefined {
  return state.players.find((p) => p.id === id);
}

export function getNextSeat(state: GameState, fromSeat: number): number {
  const occupiedSeats = state.players.map((p) => p.seat).sort((a, b) => a - b);
  if (occupiedSeats.length === 0) return 0;
  const idx = occupiedSeats.indexOf(fromSeat);
  if (idx === -1) return occupiedSeats[0];
  return occupiedSeats[(idx + 1) % occupiedSeats.length];
}

export function getActiveSourceZone(player: PlayerState): 'hand' | 'faceUp' | 'faceDown' | 'empty' {
  if (player.hand.length > 0) return 'hand';
  if (player.faceUp.length > 0) return 'faceUp';
  if (player.faceDown.length > 0) return 'faceDown';
  return 'empty';
}

export function isCardPlayable(card: Card, effective: EffectiveState): boolean {
  if (effective.mode === 'COLAPSO') {
    return card.kind === 'colapso';
  }
  if (card.kind === 'colapso' || card.kind === 'rule') {
    return true;
  }
  if (card.kind === 'value' && typeof card.value === 'number') {
    if (effective.mode === 'FREE') return true;
    if (effective.mode === 'VALUE') return card.value >= (effective.minValue ?? 1);
    if (effective.mode === 'HIGH_ONLY') return card.value === 9 || card.value === 10;
    if (effective.mode === 'LOW_ONLY') return card.value === 1 || card.value === 2;
  }
  return false;
}

export function getPlayableCardsInZone(cards: Card[], effective: EffectiveState): Card[] {
  return cards.filter((c) => isCardPlayable(c, effective));
}

export function hasAnyValidPlay(player: PlayerState, effective: EffectiveState): boolean {
  const zone = getActiveSourceZone(player);
  if (zone === 'hand') return getPlayableCardsInZone(player.hand, effective).length > 0;
  if (zone === 'faceUp') return getPlayableCardsInZone(player.faceUp, effective).length > 0;
  if (zone === 'faceDown') return true; // Blind flip is always an attempted action
  return false;
}

export function dealNewMatch(state: GameState): GameState {
  if (state.players.length < 2) {
    throw new Error('Se necesitan al menos 2 jugadores para iniciar.');
  }

  const deck = shuffleCards(createDeck());
  state.players.sort((a, b) => a.seat - b.seat);

  for (const player of state.players) {
    player.faceDown = deck.splice(0, 3);
    player.faceUp = sortHand(deck.splice(0, 3));
    player.hand = sortHand(deck.splice(0, 3));
    player.swapConfirmed = false;
    player.stats = {
      turnsPlayed: 0,
      cardsSentToVoid: 0,
      pilesEaten: 0,
    };
  }

  state.deck = deck;
  state.pile = [];
  state.voidPile = [];
  state.ghostCard = null;
  state.effectiveState = { mode: 'FREE' };
  state.lastPurgeAvailable = false;
  state.winnerSeat = null;
  state.turnNumber = 1;
  state.phase = 'SWAP';

  // Start swap phase from a random occupied seat clockwise
  const firstIdx = Math.floor(Math.random() * state.players.length);
  state.swapTurnSeat = state.players[firstIdx].seat;
  state.currentTurnSeat = state.swapTurnSeat;
  resetTurnTimer(state);
  state.logs = [];
  state.lastSoundCue = 'card';
  state.lastEvent = null;
  state.lastActionId += 1;

  for (const p of state.players) {
    if (!p.isBot) p.autoPlay = false;
  }

  addLog(
    state,
    `Cartas repartidas. Comienza el intercambio con ${state.players[firstIdx].name}.`,
    'neutral'
  );

  return state;
}

export function swapPlayerCards(
  state: GameState,
  playerId: string,
  handCardId: string,
  faceUpCardId: string
): { ok: boolean; error?: string } {
  if (state.phase !== 'SWAP') {
    return { ok: false, error: 'El intercambio ya finalizó.' };
  }
  const player = getPlayerById(state, playerId);
  if (!player) return { ok: false, error: 'Jugador no encontrado.' };
  if (player.seat !== state.swapTurnSeat) {
    return { ok: false, error: 'Aún no es tu turno de intercambio.' };
  }
  if (player.swapConfirmed) {
    return { ok: false, error: 'Ya confirmaste tu mano.' };
  }

  const hIdx = player.hand.findIndex((c) => c.id === handCardId);
  const uIdx = player.faceUp.findIndex((c) => c.id === faceUpCardId);
  if (hIdx === -1 || uIdx === -1) {
    return { ok: false, error: 'Cartas inválidas para intercambiar.' };
  }

  const fromHand = player.hand[hIdx];
  const fromUp = player.faceUp[uIdx];
  player.hand[hIdx] = fromUp;
  player.faceUp[uIdx] = fromHand;
  player.hand = sortHand(player.hand);
  player.faceUp = sortHand(player.faceUp);
  state.lastSoundCue = 'swap';
  state.lastActionId += 1;

  return { ok: true };
}

export function confirmPlayerSwap(
  state: GameState,
  playerId: string
): { ok: boolean; error?: string } {
  if (state.phase !== 'SWAP') {
    return { ok: false, error: 'El intercambio ya finalizó.' };
  }
  const player = getPlayerById(state, playerId);
  if (!player) return { ok: false, error: 'Jugador no encontrado.' };
  if (player.seat !== state.swapTurnSeat) {
    return { ok: false, error: 'Aún no es tu turno de intercambio.' };
  }

  player.swapConfirmed = true;
  recordEvent(state, 'swap_done', player, [], 0, `${player.name} listo`);
  addLog(state, `${player.name} confirmó su preparación.`, 'neutral');

  const allConfirmed = state.players.every((p) => p.swapConfirmed);
  if (allConfirmed) {
    const randomStarter = state.players[Math.floor(Math.random() * state.players.length)];
    state.phase = 'PLAYING';
    state.currentTurnSeat = randomStarter.seat;
    state.effectiveState = { mode: 'FREE' };
    resetTurnTimer(state);
    state.lastSoundCue = 'rule';
    state.lastActionId += 1;
    addLog(
      state,
      `¡Inicia la partida! Sale ${randomStarter.name} (mesa libre).`,
      'rule'
    );
  } else {
    let next = getNextSeat(state, state.swapTurnSeat);
    let safety = 0;
    while (safety < state.players.length) {
      const candidate = getPlayerBySeat(state, next);
      if (candidate && !candidate.swapConfirmed) {
        state.swapTurnSeat = next;
        break;
      }
      next = getNextSeat(state, next);
      safety += 1;
    }
    resetTurnTimer(state);
    state.lastSoundCue = 'card';
    state.lastActionId += 1;
  }

  return { ok: true };
}

function drawUpToThree(state: GameState, player: PlayerState): number {
  let drawn = 0;
  while (state.deck.length > 0 && player.hand.length < 3) {
    const card = state.deck.pop();
    if (card) {
      player.hand.push(card);
      drawn += 1;
    }
  }
  if (drawn > 0) {
    player.hand = sortHand(player.hand);
  }
  return drawn;
}

function checkWinner(state: GameState, player: PlayerState): boolean {
  if (
    player.hand.length === 0 &&
    player.faceUp.length === 0 &&
    player.faceDown.length === 0
  ) {
    state.phase = 'GAME_OVER';
    state.winnerSeat = player.seat;
    state.turnDeadline = null;
    state.turnStartedAt = null;
    state.lastSoundCue = 'win';
    addLog(state, `¡${player.name} se quedó sin cartas y gana la partida!`, 'win');
    return true;
  }
  return false;
}

function describePlayedCards(cards: Card[]): string {
  const first = cards[0];
  if (first.kind === 'value') {
    if (cards.length === 1) return `${first.value} (${first.name})`;
    return `${cards.length}× ${first.value} (${first.name})`;
  }
  return first.name;
}

export function playCards(
  state: GameState,
  playerId: string,
  cardIds: string[]
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING') {
    return { ok: false, error: 'La partida no está activa.' };
  }
  const player = getPlayerById(state, playerId);
  if (!player) return { ok: false, error: 'Jugador no encontrado.' };
  if (player.seat !== state.currentTurnSeat) {
    return { ok: false, error: 'No es tu turno.' };
  }
  if (!Array.isArray(cardIds) || cardIds.length === 0) {
    return { ok: false, error: 'Selecciona al menos una carta.' };
  }

  // Deduplicate IDs safely
  const uniqueIds = Array.from(new Set(cardIds));
  const sourceZone = getActiveSourceZone(player);
  if (sourceZone === 'empty') {
    return { ok: false, error: 'No te quedan cartas.' };
  }

  // Blind face-down play (Rule 14)
  if (sourceZone === 'faceDown') {
    if (uniqueIds.length !== 1) {
      return { ok: false, error: 'Solo puedes revelar una carta boca abajo por turno.' };
    }
    const idx = player.faceDown.findIndex((c) => c.id === uniqueIds[0]);
    if (idx === -1) {
      return { ok: false, error: 'Esa carta boca abajo no existe.' };
    }

    const [flipped] = player.faceDown.splice(idx, 1);
    player.stats.turnsPlayed += 1;

    if (!isCardPlayable(flipped, state.effectiveState)) {
      const eatenCount = state.pile.length + 1;
      player.hand.push(...state.pile, flipped);
      player.hand = sortHand(player.hand);
      state.pile = [];
      state.ghostCard = null;
      state.effectiveState = { mode: 'FREE' };
      state.lastPurgeAvailable = false;
      player.stats.pilesEaten += 1;
      state.lastSoundCue = 'eat';
      recordEvent(
        state,
        'blind_fail',
        player,
        [flipped],
        eatenCount,
        `${player.name} falló · recoge ${eatenCount}`
      );
      resetTurnTimer(state);
      state.lastActionId += 1;
      addLog(
        state,
        `${player.name} volteó ${describePlayedCards([flipped])} y no alcanzó. Recoge ${eatenCount} ${eatenCount === 1 ? 'carta' : 'cartas'} y tira libre.`,
        'eat'
      );
      return { ok: true };
    }

    addLog(
      state,
      `${player.name} volteó ${describePlayedCards([flipped])} boca abajo con éxito.`,
      'neutral'
    );
    return resolveValidatedPlay(state, player, [flipped], true);
  }

  // Hand or faceUp play
  const zoneArray = sourceZone === 'hand' ? player.hand : player.faceUp;
  const selected: Card[] = [];
  for (const id of uniqueIds) {
    const found = zoneArray.find((c) => c.id === id);
    if (!found) {
      return { ok: false, error: 'Debes jugar cartas de tu zona activa.' };
    }
    selected.push(found);
  }

  const first = selected[0];
  if (selected.length > 1) {
    // Only value cards can be played in multiples
    if (first.kind !== 'value') {
      return { ok: false, error: 'Solo las cartas de valor se pueden tirar repetidas.' };
    }
    const allSame = selected.every((c) => c.kind === 'value' && c.value === first.value);
    if (!allSame) {
      return { ok: false, error: 'Todas las cartas tiradas juntas deben tener el mismo número.' };
    }
  }

  if (!isCardPlayable(first, state.effectiveState)) {
    if (state.effectiveState.mode === 'COLAPSO') {
      return { ok: false, error: 'Ante Colapso solo puedes responder con otro Colapso o recoger el pozo.' };
    }
    return { ok: false, error: 'Esa carta no cumple la regla actual.' };
  }

  // Remove selected cards from active source zone
  if (sourceZone === 'hand') {
    player.hand = player.hand.filter((c) => !uniqueIds.includes(c.id));
  } else {
    player.faceUp = player.faceUp.filter((c) => !uniqueIds.includes(c.id));
  }

  player.stats.turnsPlayed += 1;
  return resolveValidatedPlay(state, player, selected, false);
}

function resolveValidatedPlay(
  state: GameState,
  player: PlayerState,
  played: Card[],
  fromBlind: boolean
): { ok: boolean } {
  const first = played[0];
  let keepTurn = false;

  if (first.kind === 'value' && typeof first.value === 'number') {
    if (played.length === 4) {
      // Rule 12: 4-of-a-kind goes straight to El Vacío leaving a ghost card!
      state.voidPile.push(...played);
      player.stats.cardsSentToVoid += 4;
      state.ghostCard = {
        value: first.value,
        name: first.name,
        playedByName: player.name,
      };
      state.effectiveState = { mode: 'VALUE', minValue: first.value };
      state.lastPurgeAvailable = false;
      state.lastSoundCue = 'void';
      recordEvent(
        state,
        'four_void',
        player,
        played,
        4,
        `${player.name} · 4× ${first.value} al Vacío`
      );
      addLog(
        state,
        `¡Cuarteto al Vacío! ${player.name} envió las cuatro copias de ${first.value} (${first.name}). Queda fantasma de ${first.value}.`,
        'void'
      );
    } else {
      state.pile.push(...played);
      state.ghostCard = null;
      state.effectiveState = { mode: 'VALUE', minValue: first.value };
      state.lastPurgeAvailable = false;
      state.lastSoundCue = 'card';
      recordEvent(
        state,
        fromBlind ? 'blind_ok' : 'play',
        player,
        played,
        played.length,
        `${player.name} · ${describePlayedCards(played)}`
      );
      if (!fromBlind) {
        addLog(state, `${player.name} jugó ${describePlayedCards(played)}.`, 'neutral');
      }
    }
  } else if (first.kind === 'colapso') {
    state.voidPile.push(first);
    player.stats.cardsSentToVoid += 1;
    state.ghostCard = null;
    const wasCounter = state.effectiveState.mode === 'COLAPSO';
    state.effectiveState = { mode: 'COLAPSO', triggeredBySeat: player.seat };
    state.lastPurgeAvailable = false;
    state.lastSoundCue = 'colapso';
    recordEvent(
      state,
      'colapso',
      player,
      [first],
      1,
      wasCounter ? `${player.name} desvió Colapso` : `${player.name} · ¡Colapso!`
    );
    addLog(
      state,
      wasCounter
        ? `¡${player.name} desvió el Colapso! El impacto pasa al siguiente asiento.`
        : `¡${player.name} lanzó Colapso! El siguiente jugador debe recoger el pozo o responder con otro Colapso.`,
      'colapso'
    );
  } else if (first.kind === 'rule' && first.rule) {
    if (first.rule === 'purga') {
      const purgedCount = state.pile.length + 1;
      state.voidPile.push(...state.pile, first);
      player.stats.cardsSentToVoid += purgedCount;
      state.pile = [];
      state.ghostCard = null;
      state.effectiveState = { mode: 'FREE' };
      state.lastPurgeAvailable = true;
      keepTurn = true;
      state.lastSoundCue = 'void';
      recordEvent(
        state,
        'purga',
        player,
        [first],
        purgedCount,
        `${player.name} · Purga (${purgedCount} al Vacío)`
      );
      addLog(
        state,
        `${player.name} jugó Purga: ${purgedCount} ${purgedCount === 1 ? 'carta fue' : 'cartas fueron'} al Vacío. Vuelve a tirar.`,
        'void'
      );
    } else if (first.rule === 'via_libre') {
      state.pile.push(first);
      state.ghostCard = null;
      state.effectiveState = { mode: 'FREE' };
      state.lastPurgeAvailable = false;
      state.lastSoundCue = 'rule';
      recordEvent(state, 'play', player, [first], 1, `${player.name} · Vía Libre`);
      addLog(state, `${player.name} jugó Vía Libre. Siguiente tiro sin restricción.`, 'rule');
    } else if (first.rule === 'cumbre') {
      state.pile.push(first);
      state.ghostCard = null;
      state.effectiveState = { mode: 'HIGH_ONLY' };
      state.lastPurgeAvailable = false;
      state.lastSoundCue = 'rule';
      recordEvent(state, 'play', player, [first], 1, `${player.name} · Cumbre (9 o 10)`);
      addLog(state, `${player.name} jugó Cumbre. Solo 9, 10 o carta de regla.`, 'rule');
    } else if (first.rule === 'base') {
      state.pile.push(first);
      state.ghostCard = null;
      state.effectiveState = { mode: 'LOW_ONLY' };
      state.lastPurgeAvailable = false;
      state.lastSoundCue = 'rule';
      recordEvent(state, 'play', player, [first], 1, `${player.name} · Base (1 o 2)`);
      addLog(state, `${player.name} jugó Base. Solo 1, 2 o carta de regla.`, 'rule');
    } else if (first.rule === 'espejo') {
      if (state.lastPurgeAvailable) {
        const purgedCount = state.pile.length + 1;
        state.voidPile.push(...state.pile, first);
        player.stats.cardsSentToVoid += purgedCount;
        state.pile = [];
        state.ghostCard = null;
        state.effectiveState = { mode: 'FREE' };
        state.lastPurgeAvailable = true;
        keepTurn = true;
        state.lastSoundCue = 'void';
        recordEvent(state, 'purga', player, [first], purgedCount, `${player.name} · Espejo (Purga)`);
        addLog(
          state,
          `${player.name} jugó Espejo copiando Purga. Vuelve a tirar.`,
          'void'
        );
      } else {
        state.pile.push(first);
        state.ghostCard = null;
        state.lastPurgeAvailable = false;
        state.lastSoundCue = 'rule';
        recordEvent(state, 'play', player, [first], 1, `${player.name} · Espejo`);
        addLog(
          state,
          `${player.name} jugó Espejo: mantiene ${describeRequirementShort(state.effectiveState)}.`,
          'rule'
        );
      }
    }
  }

  drawUpToThree(state, player);
  state.lastActionId += 1;

  if (checkWinner(state, player)) {
    return { ok: true };
  }

  if (!keepTurn) {
    state.currentTurnSeat = getNextSeat(state, player.seat);
  }
  state.turnNumber += 1;
  resetTurnTimer(state);

  return { ok: true };
}

export function eatPile(
  state: GameState,
  playerId: string
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING') {
    return { ok: false, error: 'La partida no está activa.' };
  }
  const player = getPlayerById(state, playerId);
  if (!player) return { ok: false, error: 'Jugador no encontrado.' };
  if (player.seat !== state.currentTurnSeat) {
    return { ok: false, error: 'No es tu turno.' };
  }

  const hasPileOrColapso =
    state.pile.length > 0 ||
    state.effectiveState.mode === 'COLAPSO' ||
    state.ghostCard !== null;
  const cannotPlay = !hasAnyValidPlay(player, state.effectiveState);

  if (!hasPileOrColapso && !cannotPlay) {
    return { ok: false, error: 'El pozo está vacío y la mesa está libre.' };
  }

  const count = state.pile.length;
  if (count > 0) {
    player.hand.push(...state.pile);
    player.hand = sortHand(player.hand);
  }

  state.pile = [];
  state.ghostCard = null;
  state.effectiveState = { mode: 'FREE' };
  state.lastPurgeAvailable = false;
  player.stats.turnsPlayed += 1;
  player.stats.pilesEaten += 1;
  state.lastSoundCue = count > 0 ? 'eat' : 'card';
  recordEvent(
    state,
    'eat',
    player,
    [],
    count,
    count > 0 ? `${player.name} recoge ${count}` : `${player.name} acepta Colapso`
  );
  resetTurnTimer(state);
  state.lastActionId += 1;

  addLog(
    state,
    count > 0
      ? `${player.name} recogió el pozo (${count} ${count === 1 ? 'carta' : 'cartas'}) y ahora tira libre.`
      : `${player.name} aceptó el Colapso sin cartas en el pozo y ahora tira libre.`,
    'eat'
  );

  return { ok: true };
}

export function setPlayerAutoPlay(
  state: GameState,
  playerId: string,
  enabled: boolean
): { ok: boolean; error?: string } {
  const player = getPlayerById(state, playerId);
  if (!player) return { ok: false, error: 'Jugador no encontrado.' };

  if (enabled && state.autoPlayEnabled === false) {
    return {
      ok: false,
      error: 'El control automático está desactivado en esta sala.',
    };
  }

  player.autoPlay = enabled;
  // Always bump lastActionId so any in-flight AFK timeout transaction is aborted
  state.lastActionId += 1;

  const activeSeat = state.phase === 'SWAP' ? state.swapTurnSeat : state.currentTurnSeat;
  if (!enabled && (state.phase === 'SWAP' || state.phase === 'PLAYING') && player.seat === activeSeat) {
    // Give the player a full fresh turn window when retaking manual control
    resetTurnTimer(state);
  }

  addLog(
    state,
    enabled
      ? `${player.name} activó el modo automático.`
      : `${player.name} retomó el control manual.`,
    'neutral'
  );

  return { ok: true };
}

export function describeRequirementShort(effective: EffectiveState): string {
  switch (effective.mode) {
    case 'FREE':
      return 'mesa libre';
    case 'VALUE':
      return `${effective.minValue ?? 1} o mayor`;
    case 'HIGH_ONLY':
      return 'Cumbre (9 o 10)';
    case 'LOW_ONLY':
      return 'Base (1 o 2)';
    case 'COLAPSO':
      return 'Colapso';
  }
}

export function describeRequirementFull(effective: EffectiveState): string {
  switch (effective.mode) {
    case 'FREE':
      return 'Mesa libre: tira cualquier carta';
    case 'VALUE':
      return `Responde con ${effective.minValue ?? 1} o mayor, o una carta de regla`;
    case 'HIGH_ONLY':
      return 'Cumbre activa: solo 9, 10 o una carta de regla';
    case 'LOW_ONLY':
      return 'Base activa: solo 1, 2 o una carta de regla';
    case 'COLAPSO':
      return 'Colapso activo: responde con Colapso o recoge el pozo';
  }
}

export function toPublicSnapshot(
  state: GameState,
  viewerId: string
): PublicGameSnapshot {
  const viewer = state.players.find((p) => p.id === viewerId);

  return {
    roomCode: state.roomCode,
    isPrivate: state.isPrivate,
    hostId: state.hostId,
    maxPlayers: state.maxPlayers,
    autoPlayEnabled: state.autoPlayEnabled !== false,
    phase: state.phase,
    mySeat: viewer ? viewer.seat : null,
    players: state.players
      .slice()
      .sort((a, b) => a.seat - b.seat)
      .map((p) => ({
        id: p.id,
        name: p.name,
        seat: p.seat,
        connected: p.connected,
        isBot: p.isBot,
        autoPlay: p.autoPlay,
        handCount: p.hand.length,
        hand: p.id === viewerId ? p.hand : [],
        faceUp: p.faceUp,
        faceDownCount: p.faceDown.length,
        faceDownIds:
          p.id === viewerId
            ? p.faceDown.map((c) => c.id)
            : p.faceDown.map((_, idx) => `hidden_${p.seat}_${idx}`),
        swapConfirmed: p.swapConfirmed,
        stats: { ...p.stats },
      })),
    deckCount: state.deck.length,
    pileCount: state.pile.length,
    pileTopCards: state.pile.slice(-6),
    voidCount: state.voidPile.length,
    voidCards: state.voidPile,
    ghostCard: state.ghostCard,
    effectiveState: state.effectiveState,
    lastPurgeAvailable: state.lastPurgeAvailable,
    swapTurnSeat: state.swapTurnSeat,
    currentTurnSeat: state.currentTurnSeat,
    turnDeadline: state.turnDeadline,
    winnerSeat: state.winnerSeat,
    turnNumber: state.turnNumber,
    logs: state.logs.slice(-18),
    lastSoundCue: state.lastSoundCue,
    lastEvent: state.lastEvent,
    lastActionId: state.lastActionId,
  };
}
