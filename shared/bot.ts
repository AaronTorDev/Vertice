import {
  getActiveSourceZone,
  getPlayableCardsInZone,
  isCardPlayable,
} from './gameEngine.ts';
import type { Card, GameState, PlayerState } from './types.ts';

function cardKeepScore(card: Card): number {
  if (card.kind === 'colapso') return 100;
  if (card.kind === 'rule') {
    if (card.rule === 'purga') return 92;
    if (card.rule === 'espejo') return 82;
    if (card.rule === 'via_libre') return 75;
    if (card.rule === 'cumbre') return 70;
    return 65;
  }
  return (card.value ?? 0) * 5;
}

export function chooseBotSwapPair(
  bot: PlayerState
): { handCardId: string; faceUpCardId: string } | null {
  let weakestUp = bot.faceUp[0];
  let strongestHand = bot.hand[0];
  if (!weakestUp || !strongestHand) return null;

  for (const c of bot.faceUp) {
    if (cardKeepScore(c) < cardKeepScore(weakestUp)) weakestUp = c;
  }
  for (const c of bot.hand) {
    if (cardKeepScore(c) > cardKeepScore(strongestHand)) strongestHand = c;
  }

  if (cardKeepScore(strongestHand) > cardKeepScore(weakestUp) + 8) {
    return { handCardId: strongestHand.id, faceUpCardId: weakestUp.id };
  }
  return null;
}

export function chooseBotAction(
  state: GameState,
  bot: PlayerState
): { action: 'play'; cardIds: string[] } | { action: 'eat' } {
  const zone = getActiveSourceZone(bot);

  if (zone === 'faceDown') {
    const idx = Math.floor(Math.random() * bot.faceDown.length);
    return { action: 'play', cardIds: [bot.faceDown[idx].id] };
  }

  if (zone === 'empty') {
    return { action: 'eat' };
  }

  const cards = zone === 'hand' ? bot.hand : bot.faceUp;
  const playable = getPlayableCardsInZone(cards, state.effectiveState);

  if (playable.length === 0) {
    return { action: 'eat' };
  }

  // Prefer 4-of-a-kind straight to El Vacío
  const counts = new Map<number, Card[]>();
  for (const c of playable) {
    if (c.kind === 'value' && typeof c.value === 'number') {
      const list = counts.get(c.value) ?? [];
      list.push(c);
      counts.set(c.value, list);
    }
  }
  for (const group of counts.values()) {
    if (group.length === 4) {
      return { action: 'play', cardIds: group.map((c) => c.id) };
    }
  }

  if (state.effectiveState.mode === 'COLAPSO') {
    const colapso = playable.find((c) => c.kind === 'colapso');
    if (colapso) return { action: 'play', cardIds: [colapso.id] };
    return { action: 'eat' };
  }

  // Play lowest valid value group first
  const playableValues = Array.from(counts.entries()).sort((a, b) => a[0] - b[0]);
  if (playableValues.length > 0) {
    const [, group] = playableValues[0];
    return { action: 'play', cardIds: group.map((c) => c.id) };
  }

  const nonColapsoRules = playable.filter((c) => c.kind === 'rule');
  if (nonColapsoRules.length > 0) {
    nonColapsoRules.sort((a, b) => cardKeepScore(a) - cardKeepScore(b));
    if (state.pile.length >= 6) {
      const purga = nonColapsoRules.find((c) => c.rule === 'purga');
      if (purga) return { action: 'play', cardIds: [purga.id] };
    }
    return { action: 'play', cardIds: [nonColapsoRules[0].id] };
  }

  const colapso = playable.find((c) => c.kind === 'colapso' && isCardPlayable(c, state.effectiveState));
  if (colapso) {
    return { action: 'play', cardIds: [colapso.id] };
  }

  return { action: 'eat' };
}
