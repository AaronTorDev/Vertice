export type CardKind = 'value' | 'rule' | 'colapso';

export type RuleType = 'via_libre' | 'espejo' | 'cumbre' | 'base' | 'purga';

export type GamePhase = 'WAITING' | 'SWAP' | 'PLAYING' | 'GAME_OVER';

export type EffectiveMode = 'FREE' | 'VALUE' | 'HIGH_ONLY' | 'LOW_ONLY' | 'COLAPSO';

export interface Card {
  id: string;
  kind: CardKind;
  value?: number; // 1..10 when kind === 'value'
  rule?: RuleType; // when kind === 'rule'
  name: string;
}

export interface CardMeta {
  key: string;
  kind: CardKind;
  value?: number;
  rule?: RuleType;
  name: string;
  shortLabel: string;
  description: string;
  copies: number;
  accentHex: string;
}

export const VALUE_CARD_NAMES: Record<
  number,
  { name: string; subtitle: string; flavor: string; accent: string }
> = {
  1: {
    name: 'Punto',
    subtitle: 'Origen único',
    flavor: 'La marca mínima sobre el plano; aquí inicia toda secuencia.',
    accent: '#334155',
  },
  2: {
    name: 'Eje',
    subtitle: 'Par simétrico',
    flavor: 'Dos polos alineados que trazan la primera dirección.',
    accent: '#2E5860',
  },
  3: {
    name: 'Prisma',
    subtitle: 'Trío estable',
    flavor: 'La forma más simple que no cede ante el empuje.',
    accent: '#245B4D',
  },
  4: {
    name: 'Marco',
    subtitle: 'Cuatro ángulos',
    flavor: 'Cuatro bordes exactos que delimitan el espacio de juego.',
    accent: '#3A5A3E',
  },
  5: {
    name: 'Arco',
    subtitle: 'Bóveda central',
    flavor: 'Punto medio de la baraja: sostiene el peso entre la base y la cima.',
    accent: '#6B5C28',
  },
  6: {
    name: 'Panal',
    subtitle: 'Celda perfecta',
    flavor: 'Geometría cerrada que aprovecha cada rincón sin fisuras.',
    accent: '#8A5F1F',
  },
  7: {
    name: 'Astrolabio',
    subtitle: 'Siete puntas',
    flavor: 'Instrumento de cálculo preciso que inclina la ronda a favor.',
    accent: '#9E4D24',
  },
  8: {
    name: 'Octavo',
    subtitle: 'Rosa completa',
    flavor: 'Ocho vértices que anticipan el cierre de la mesa.',
    accent: '#933737',
  },
  9: {
    name: 'Órbita',
    subtitle: 'Anillos altos',
    flavor: 'Trazo elevado reservado para resistir incluso una Cumbre.',
    accent: '#6A304E',
  },
  10: {
    name: 'Monolito',
    subtitle: 'Cima máxima',
    flavor: 'La pieza más alta de la colección; domina cualquier valor numérico.',
    accent: '#1F3A33',
  },
};

export const RULE_CARD_META: Record<RuleType, CardMeta> = {
  via_libre: {
    key: 'via_libre',
    kind: 'rule',
    rule: 'via_libre',
    name: 'Vía Libre',
    shortLabel: 'Libre',
    description:
      'Anula cualquier restricción anterior: el siguiente jugador puede tirar la carta que prefiera. Se puede jugar sobre cualquier carta, excepto sobre Colapso.',
    copies: 4,
    accentHex: '#0F766E',
  },
  espejo: {
    key: 'espejo',
    kind: 'rule',
    rule: 'espejo',
    name: 'Espejo',
    shortLabel: 'Copia',
    description:
      'Copia exactamente la carta anterior (número o regla, incluida una carta fantasma) y aplica su mismo efecto. Si copia Purga, también vuelves a tirar. No responde a Colapso.',
    copies: 4,
    accentHex: '#2B5B84',
  },
  cumbre: {
    key: 'cumbre',
    kind: 'rule',
    rule: 'cumbre',
    name: 'Cumbre',
    shortLabel: '9 · 10',
    description:
      'Restringe el próximo turno: el siguiente jugador solo puede tirar un 9, un 10, otra carta de regla o Colapso. Si no tiene, recoge todo el Pozo.',
    copies: 4,
    accentHex: '#B86B14',
  },
  base: {
    key: 'base',
    kind: 'rule',
    rule: 'base',
    name: 'Base',
    shortLabel: '1 · 2',
    description:
      'Restringe el próximo turno: el siguiente jugador solo puede tirar un 1, un 2, otra carta de regla o Colapso. Si no tiene, recoge todo el Pozo.',
    copies: 4,
    accentHex: '#1D6F7A',
  },
  purga: {
    key: 'purga',
    kind: 'rule',
    rule: 'purga',
    name: 'Purga',
    shortLabel: 'Vacío',
    description:
      'Retira del juego todas las cartas del Pozo (incluida esta) enviándolas a El Vacío. Después, vuelves a jugar inmediatamente con mesa libre. No responde a Colapso.',
    copies: 4,
    accentHex: '#7A2E4D',
  },
};

export const COLAPSO_META: CardMeta = {
  key: 'colapso',
  kind: 'colapso',
  name: 'Colapso',
  shortLabel: 'Ruptura',
  description:
    'Va directo a El Vacío y nunca vuelve. Se puede jugar en cualquier momento y obliga al siguiente jugador a recoger todo el Pozo. Solo se desvía con otro Colapso (no se acumula).',
  copies: 8,
  accentHex: '#C0352B',
};

export interface CardDetailInfo {
  title: string;
  tag: string;
  summary: string;
  ruleNote: string;
  accentHex: string;
  isColapso?: boolean;
}

export function getCardDetails(card: Card): CardDetailInfo {
  if (card.kind === 'colapso') {
    return {
      title: COLAPSO_META.name,
      tag: 'Carta de ruptura · 8 copias',
      summary: COLAPSO_META.description,
      ruleNote: 'Ninguna carta de regla (ni siquiera Vía Libre, Espejo o Purga) puede detener un Colapso.',
      accentHex: COLAPSO_META.accentHex,
      isColapso: true,
    };
  }
  if (card.kind === 'rule' && card.rule) {
    const meta = RULE_CARD_META[card.rule];
    return {
      title: meta.name,
      tag: `Carta de regla · ${meta.copies} copias`,
      summary: meta.description,
      ruleNote: 'Puede jugarse sobre cualquier valor o regla, pero nunca en respuesta a Colapso.',
      accentHex: meta.accentHex,
    };
  }
  const value = card.value ?? 1;
  const info = VALUE_CARD_NAMES[value] ?? VALUE_CARD_NAMES[1];
  return {
    title: `${value} · ${info.name}`,
    tag: `Carta de valor · 4 copias`,
    summary: info.flavor,
    ruleNote: `Responde con ${value} o mayor (puedes agrupar copias iguales) o con una regla. Reunir las 4 copias en mano permite enviarlas directo a El Vacío como carta fantasma.`,
    accentHex: info.accent,
  };
}

export function getAllCardCatalog(): CardMeta[] {
  const values: CardMeta[] = [];
  for (let v = 1; v <= 10; v++) {
    const info = VALUE_CARD_NAMES[v];
    values.push({
      key: `value_${v}`,
      kind: 'value',
      value: v,
      name: info.name,
      shortLabel: String(v),
      description: `${info.flavor} Responde con ${v} o mayor, o con una carta de regla.`,
      copies: 4,
      accentHex: info.accent,
    });
  }
  const rules: CardMeta[] = [
    RULE_CARD_META.via_libre,
    RULE_CARD_META.espejo,
    RULE_CARD_META.cumbre,
    RULE_CARD_META.base,
    RULE_CARD_META.purga,
    COLAPSO_META,
  ];
  return [...values, ...rules];
}

export interface EffectiveState {
  mode: EffectiveMode;
  minValue?: number;
  triggeredBySeat?: number;
}

export interface GhostCard {
  value: number;
  name: string;
  playedByName: string;
}

export const TURN_DURATION_MS = 25_000;

export interface ActionEvent {
  id: number;
  type: 'play' | 'colapso' | 'purga' | 'four_void' | 'eat' | 'blind_fail' | 'blind_ok' | 'swap_done';
  actorSeat: number;
  actorName: string;
  cards: Card[];
  count: number;
  label: string;
  timestamp: number;
}

export interface PlayerState {
  id: string;
  name: string;
  seat: number;
  connected: boolean;
  isBot?: boolean;
  autoPlay: boolean;
  hand: Card[];
  faceUp: Card[];
  faceDown: Card[];
  swapConfirmed: boolean;
  stats: {
    turnsPlayed: number;
    cardsSentToVoid: number;
    pilesEaten: number;
  };
}

export interface PublicPlayerSnapshot {
  id: string;
  name: string;
  seat: number;
  connected: boolean;
  isBot?: boolean;
  autoPlay: boolean;
  handCount: number;
  hand: Card[]; // Populated ONLY for the viewing player
  faceUp: Card[];
  faceDownCount: number;
  faceDownIds: string[]; // Opaque slot IDs for blind selection (never reveals value!)
  swapConfirmed: boolean;
  stats: PlayerState['stats'];
}

export interface GameLogEntry {
  id: string;
  text: string;
  tone: 'neutral' | 'rule' | 'colapso' | 'void' | 'eat' | 'win';
  timestamp: number;
}

export interface GameState {
  roomCode: string;
  isPrivate: boolean;
  hostId: string;
  maxPlayers: 2 | 3 | 4;
  autoPlayEnabled?: boolean;
  phase: GamePhase;
  players: PlayerState[];
  deck: Card[];
  pile: Card[];
  voidPile: Card[];
  ghostCard: GhostCard | null;
  effectiveState: EffectiveState;
  lastPurgeAvailable: boolean; // True right after Purga so Espejo immediately copies Purga
  swapTurnSeat: number;
  currentTurnSeat: number;
  turnDeadline: number | null;
  turnStartedAt: number | null;
  winnerSeat: number | null;
  turnNumber: number;
  logs: GameLogEntry[];
  lastSoundCue: 'card' | 'rule' | 'colapso' | 'void' | 'eat' | 'win' | 'swap' | null;
  lastEvent: ActionEvent | null;
  lastActionId: number;
}

export interface PublicGameSnapshot {
  roomCode: string;
  isPrivate: boolean;
  hostId: string;
  maxPlayers: 2 | 3 | 4;
  autoPlayEnabled: boolean;
  phase: GamePhase;
  mySeat: number | null;
  players: PublicPlayerSnapshot[];
  deckCount: number;
  pileCount: number;
  pileTopCards: Card[]; // Up to last 6 cards for visual stack
  voidCount: number;
  voidCards: Card[]; // Void is public ("fuera de juego") so players can track spent cards
  ghostCard: GhostCard | null;
  effectiveState: EffectiveState;
  lastPurgeAvailable: boolean;
  swapTurnSeat: number;
  currentTurnSeat: number;
  turnDeadline: number | null;
  winnerSeat: number | null;
  turnNumber: number;
  logs: GameLogEntry[];
  lastSoundCue: GameState['lastSoundCue'];
  lastEvent: ActionEvent | null;
  lastActionId: number;
}

export interface OpenRoomSummary {
  roomCode: string;
  maxPlayers: 2 | 3 | 4;
  playerCount: number;
  hostName: string;
}

export type ClientMessage =
  | { type: 'register'; clientId: string; name: string }
  | {
      type: 'create_room';
      maxPlayers: 2 | 3 | 4;
      isPrivate: boolean;
      autoPlayEnabled?: boolean;
      name: string;
    }
  | { type: 'join_room'; roomCode: string; name: string }
  | { type: 'quick_match'; maxPlayers: 0 | 2 | 3 | 4; name: string }
  | { type: 'leave_room' }
  | { type: 'start_game' }
  | { type: 'swap_cards'; handCardId: string; faceUpCardId: string }
  | { type: 'confirm_swap' }
  | { type: 'play_cards'; cardIds: string[] }
  | { type: 'eat_pile' }
  | { type: 'set_auto'; enabled: boolean }
  | { type: 'play_again' }
  | { type: 'list_rooms' };

export type ServerMessage =
  | { type: 'registered'; clientId: string; activeRoomCode: string | null }
  | { type: 'state'; snapshot: PublicGameSnapshot }
  | { type: 'left_room' }
  | { type: 'rooms_list'; rooms: OpenRoomSummary[]; onlineCount: number }
  | { type: 'error'; message: string };
