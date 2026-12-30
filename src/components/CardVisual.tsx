import { useState } from 'react';
import {
  Card,
  COLAPSO_META,
  RULE_CARD_META,
  RuleType,
  VALUE_CARD_NAMES,
} from '../../shared/types.ts';

const CARD_BACK_SRC = '/src/assets/images/card_back_pattern_1798658244608.jpg';

export function ValueEmblem({ value, color }: { value: number; color: string }) {
  switch (value) {
    case 1:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="none" stroke={color} strokeWidth="2" strokeDasharray="3 3" />
          <circle cx="32" cy="32" r="9" fill={color} />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <line x1="32" y1="10" x2="32" y2="54" stroke={color} strokeWidth="2.5" />
          <circle cx="32" cy="18" r="6" fill={color} />
          <circle cx="32" cy="46" r="6" fill="none" stroke={color} strokeWidth="2.5" />
          <line x1="16" y1="32" x2="48" y2="32" stroke={color} strokeWidth="1.5" opacity="0.5" />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <polygon points="32,10 54,50 10,50" fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="32,22 44,44 20,44" fill={color} opacity="0.85" />
        </svg>
      );
    case 4:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect x="13" y="13" width="38" height="38" fill="none" stroke={color} strokeWidth="2.5" />
          <rect x="22" y="22" width="20" height="20" fill="none" stroke={color} strokeWidth="2" transform="rotate(45 32 32)" />
          <circle cx="32" cy="32" r="4" fill={color} />
        </svg>
      );
    case 5:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <path d="M12 48 V30 A20 20 0 0 1 52 30 V48" fill="none" stroke={color} strokeWidth="2.5" />
          <path d="M20 48 V32 A12 12 0 0 1 44 32 V48" fill={color} opacity="0.22" />
          <line x1="8" y1="48" x2="56" y2="48" stroke={color} strokeWidth="2.5" />
          <circle cx="32" cy="24" r="4" fill={color} />
        </svg>
      );
    case 6:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <polygon points="32,8 52,20 52,44 32,56 12,44 12,20" fill="none" stroke={color} strokeWidth="2.5" />
          <polygon points="32,17 44,24 44,40 32,47 20,40 20,24" fill={color} opacity="0.2" stroke={color} strokeWidth="1.5" />
          <line x1="32" y1="8" x2="32" y2="56" stroke={color} strokeWidth="1.4" opacity="0.55" />
          <line x1="12" y1="20" x2="52" y2="44" stroke={color} strokeWidth="1.4" opacity="0.55" />
          <line x1="52" y1="20" x2="12" y2="44" stroke={color} strokeWidth="1.4" opacity="0.55" />
        </svg>
      );
    case 7:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="none" stroke={color} strokeWidth="2" />
          <polygon
            points="32,8 37,24 53,21 41,32 53,43 37,40 32,56 27,40 11,43 23,32 11,21 27,24"
            fill={color}
            opacity="0.88"
          />
          <circle cx="32" cy="32" r="4" fill="#F7F4EC" />
        </svg>
      );
    case 8:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect x="16" y="16" width="32" height="32" fill="none" stroke={color} strokeWidth="2.2" />
          <rect x="16" y="16" width="32" height="32" fill="none" stroke={color} strokeWidth="2.2" transform="rotate(45 32 32)" />
          <circle cx="32" cy="32" r="8" fill={color} opacity="0.2" stroke={color} strokeWidth="2" />
          <circle cx="32" cy="32" r="3" fill={color} />
        </svg>
      );
    case 9:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <ellipse cx="32" cy="32" rx="24" ry="11" fill="none" stroke={color} strokeWidth="2" transform="rotate(-24 32 32)" />
          <ellipse cx="32" cy="32" rx="24" ry="11" fill="none" stroke={color} strokeWidth="2" transform="rotate(36 32 32)" />
          <circle cx="32" cy="32" r="9" fill={color} opacity="0.9" />
          <circle cx="49" cy="21" r="3" fill={color} />
          <circle cx="15" cy="43" r="3" fill={color} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <rect x="10" y="50" width="44" height="5" fill={color} />
          <rect x="16" y="42" width="32" height="6" fill={color} opacity="0.8" />
          <polygon points="22,40 26,11 32,6 38,11 42,40" fill={color} />
          <line x1="32" y1="12" x2="32" y2="38" stroke="#C69C4E" strokeWidth="2.2" />
          <circle cx="32" cy="18" r="3" fill="#C69C4E" />
        </svg>
      );
  }
}

export function RuleEmblem({ rule, color }: { rule: RuleType; color: string }) {
  switch (rule) {
    case 'via_libre':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="none" stroke={color} strokeWidth="2" strokeDasharray="4 4" />
          <path d="M16 32 H48 M32 16 V48" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M41 25 L48 32 L41 39 M23 25 L16 32 L23 39 M25 23 L32 16 L39 23 M25 41 L32 48 L39 41" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'espejo':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <line x1="10" y1="32" x2="54" y2="32" stroke={color} strokeWidth="2" strokeDasharray="3 3" />
          <polygon points="32,10 50,27 14,27" fill={color} />
          <polygon points="32,54 50,37 14,37" fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      );
    case 'cumbre':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <path d="M14 40 L32 20 L50 40" fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 50 L32 36 L44 50" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
          <line x1="16" y1="12" x2="48" y2="12" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'base':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <path d="M14 24 L32 44 L50 24" fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 14 L32 28 L44 14" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
          <line x1="16" y1="52" x2="48" y2="52" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'purga':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="none" stroke={color} strokeWidth="2.5" />
          <path d="M17 17 L47 47 M47 17 L17 47" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="32" cy="32" r="8" fill="#F7F4EC" stroke={color} strokeWidth="2.2" />
          <circle cx="32" cy="32" r="3" fill={color} />
        </svg>
      );
  }
}

export function ColapsoEmblem() {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
      <polygon
        points="32,6 56,22 48,54 16,54 8,22"
        fill="none"
        stroke="#C0352B"
        strokeWidth="2.2"
        opacity="0.75"
      />
      <polygon
        points="35,10 18,34 31,34 26,54 46,27 33,27"
        fill="#E15A4F"
      />
      <line x1="12" y1="14" x2="22" y2="21" stroke="#C69C4E" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="52" y1="48" x2="42" y2="41" stroke="#C69C4E" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export type CardSize =
  | 'xs'
  | 'sm'
  | 'md'
  | 'lg'
  | 'fit-opp'
  | 'fit-center'
  | 'fit-table'
  | 'fit-hand';

interface CardVisualProps {
  card?: Card;
  faceDown?: boolean;
  size?: CardSize;
  selected?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  isGhost?: boolean;
  onClick?: () => void;
  onInspectChange?: (card: Card | null) => void;
  title?: string;
  className?: string;
  disabled?: boolean;
  badgeText?: string;
}

const SIZE_MAP: Record<CardSize, string> = {
  xs: 'w-11 h-16 rounded-md',
  sm: 'w-14 h-20 rounded-md',
  md: 'w-[4.75rem] h-[6.85rem] sm:w-[5.5rem] sm:h-[8rem] rounded-lg',
  lg: 'w-28 h-40 rounded-xl',
  'fit-opp': 'card-fit-opp',
  'fit-center': 'card-fit-center',
  'fit-table': 'card-fit-table',
  'fit-hand': 'card-fit-hand',
};

export function CardVisual({
  card,
  faceDown = false,
  size = 'md',
  selected = false,
  playable = true,
  dimmed = false,
  isGhost = false,
  onClick,
  onInspectChange,
  title,
  className = '',
  disabled = false,
  badgeText,
}: CardVisualProps) {
  const [backFailed, setBackFailed] = useState(false);

  const interactive = Boolean(onClick && !disabled);
  const baseClass = `relative select-none transition-all duration-150 ease-out shrink-0 ${SIZE_MAP[size]} ${className}`;

  if (faceDown || !card) {
    const content = (
      <div
        className={`w-full h-full overflow-hidden rounded-[inherit] border border-[#C69C4E]/60 bg-[#142E28] shadow-md ${
          interactive
            ? 'hover:-translate-y-1.5 hover:border-[#DEC07D] hover:shadow-xl cursor-pointer active:scale-95'
            : ''
        } ${selected ? '-translate-y-2.5 ring-2 ring-[#DEC07D] border-[#DEC07D]' : ''}`}
      >
        {!backFailed ? (
          <img
            src={CARD_BACK_SRC}
            alt="Carta boca abajo"
            referrerPolicy="no-referrer"
            onError={() => setBackFailed(true)}
            className="w-full h-full object-cover"
            draggable={false}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-1.5">
            <div className="w-full h-full border border-[#C69C4E]/50 rounded-sm flex items-center justify-center">
              <div className="w-5 h-5 border border-[#C69C4E] rotate-45" />
            </div>
          </div>
        )}
      </div>
    );

    if (onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          title={title ?? 'Carta boca abajo'}
          className={`${baseClass} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DEC07D]`}
        >
          {content}
        </button>
      );
    }
    return <div className={baseClass}>{content}</div>;
  }

  const isColapso = card.kind === 'colapso';
  const isRule = card.kind === 'rule' && card.rule;
  const accent = isColapso
    ? COLAPSO_META.accentHex
    : isRule
      ? RULE_CARD_META[card.rule!].accentHex
      : VALUE_CARD_NAMES[card.value ?? 1]?.accent ?? '#1F3A33';

  const cornerMark = isColapso
    ? '!'
    : isRule
      ? RULE_CARD_META[card.rule!].shortLabel.slice(0, 1)
      : String(card.value ?? '');

  const subTag = isColapso
    ? 'Vacío'
    : isRule
      ? RULE_CARD_META[card.rule!].shortLabel
      : String(card.value ?? '');

  const cardSurface = isColapso
    ? 'bg-[#181715] text-[#F7F4EC] border-[#C0352B]/80'
    : 'bg-[#F7F4EC] text-[#18201E] border-[#D8D0BE]';

  const stateClass = isGhost
    ? 'border-dashed border-2 border-[#DEC07D] bg-[#F7F4EC]/75 backdrop-blur-[1px] shadow-[0_0_24px_rgba(222,192,125,0.35)] animate-ghost-float'
    : selected
      ? '-translate-y-3 ring-2 ring-[#DEC07D] border-[#DEC07D] shadow-[0_14px_26px_rgba(0,0,0,0.45)]'
      : interactive && playable
        ? 'hover:-translate-y-2 hover:shadow-[0_12px_20px_rgba(0,0,0,0.38)] hover:border-[#C69C4E] cursor-pointer active:scale-95'
        : interactive
          ? 'cursor-not-allowed'
          : '';

  const opacityClass = dimmed && !selected ? 'opacity-45 grayscale-[30%]' : '';

  const isFit = size.startsWith('fit-');
  const isTinyFit = size === 'fit-opp';

  const inner = (
    <div
      className={`w-full h-full rounded-[inherit] border shadow-md flex flex-col justify-between ${
        isTinyFit ? 'p-[3px]' : isFit ? 'p-[5px]' : 'p-1.5'
      } relative overflow-hidden transition-all duration-150 ${cardSurface} ${stateClass} ${opacityClass}`}
    >
      {/* Subtle inner frame */}
      <div
        className={`absolute ${isTinyFit ? 'inset-[2px]' : 'inset-[3px]'} rounded-[inherit] pointer-events-none`}
        style={{
          border: `1px solid ${isColapso ? 'rgba(192,53,43,0.35)' : isGhost ? 'rgba(198,156,78,0.6)' : 'rgba(24,32,30,0.1)'}`,
        }}
      />

      {/* Top row */}
      <div className="relative z-10 shrink-0 flex items-center justify-between leading-none px-0.5">
        <span
          className={`font-display font-bold tabular-nums ${
            size === 'xs' || size === 'fit-opp'
              ? 'text-[10px] sm:text-xs'
              : size === 'sm'
                ? 'text-sm'
                : size === 'lg'
                  ? 'text-xl'
                  : size === 'fit-center'
                    ? 'text-[clamp(11px,2.1dvh,18px)]'
                    : 'text-[clamp(10px,1.8dvh,16px)]'
          }`}
          style={{ color: isColapso ? '#E86A5F' : accent }}
        >
          {isRule ? '●' : cornerMark}
        </span>
        {size !== 'xs' && size !== 'fit-opp' && (
          <span
            className={`font-mono font-medium tracking-tight tabular-nums truncate max-w-[70%] ${
              size === 'sm'
                ? 'text-[9px]'
                : size === 'lg'
                  ? 'text-xs'
                  : 'text-[clamp(8px,1.15dvh,11px)] hidden sm:inline'
            } ${isColapso ? 'text-[#C69C4E]' : 'text-[#18201E]/65'}`}
          >
            {isGhost ? 'fantasma' : subTag}
          </span>
        )}
      </div>

      {/* Center Emblem */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-[2px]">
        <div
          className={
            isFit
              ? 'h-full max-h-[88%] max-w-[88%] aspect-square flex items-center justify-center'
              : size === 'xs'
                ? 'w-7 h-7'
                : size === 'sm'
                  ? 'w-9 h-9'
                  : size === 'lg'
                    ? 'w-16 h-16'
                    : 'w-11 h-11 sm:w-12 sm:h-12'
          }
        >
          {isColapso ? (
            <ColapsoEmblem />
          ) : isRule ? (
            <RuleEmblem rule={card.rule!} color={accent} />
          ) : (
            <ValueEmblem value={card.value ?? 1} color={accent} />
          )}
        </div>
      </div>

      {/* Bottom Label */}
      {size !== 'fit-opp' && (
        <div className="relative z-10 shrink-0 text-center leading-none pb-[1px]">
          <div
            className={`font-display font-semibold truncate ${
              size === 'xs'
                ? 'text-[8px]'
                : size === 'sm'
                  ? 'text-[9px]'
                  : size === 'lg'
                    ? 'text-sm'
                    : size === 'fit-center'
                      ? 'text-[clamp(8px,1.4dvh,13px)]'
                      : 'text-[clamp(8px,1.25dvh,11px)]'
            }`}
            style={{ color: isColapso ? '#F7F4EC' : '#18201E' }}
          >
            {card.name}
          </div>
        </div>
      )}

      {badgeText && (
        <div className="absolute -top-0.5 right-0 bg-[#C69C4E] text-[#0F2621] font-mono text-[9px] font-semibold px-1.5 py-0.5 rounded-bl-md z-20">
          {badgeText}
        </div>
      )}
    </div>
  );

  const hoverHandlers = onInspectChange
    ? {
        onMouseEnter: () => onInspectChange(card),
        onMouseLeave: () => onInspectChange(null),
        onFocus: () => onInspectChange(card),
        onBlur: () => onInspectChange(null),
      }
    : {};

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={title ?? card.name}
        {...hoverHandlers}
        className={`${baseClass} text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DEC07D]`}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={baseClass} title={title ?? card.name} {...hoverHandlers}>
      {inner}
    </div>
  );
}
