import React from 'react';
import type { CabinetId } from '../types/keyVault';

interface CabinetEmptySlotProps {
  cabinet: CabinetId;
  slot: number;
  slotFormatted: string;
  isHighlighted: boolean;
  isDimmed: boolean;
  isHiddenBay?: boolean;
  canAllocate?: boolean;
  onSelect: () => void;
  onHover: (el: HTMLButtonElement) => void;
  onBlurOrLeave: () => void;
}

export const CabinetEmptySlot: React.FC<CabinetEmptySlotProps> = React.memo(({
  cabinet,
  slotFormatted,
  isHighlighted,
  isDimmed,
  isHiddenBay = false,
  canAllocate = false,
  onSelect,
  onHover,
  onBlurOrLeave,
}) => {
  const containerClasses = isHighlighted
    ? 'animate-led-pulse border-cyan-600 bg-cyan-50 ring-2 ring-cyan-500/35 z-10 dark:border-cyan-400 dark:bg-cyan-950/60'
    : 'border-dashed border-cyan-500/45 bg-cyan-50/25 hover:border-solid hover:border-cyan-600 hover:bg-cyan-50/75 dark:border-cyan-500/35 dark:bg-cyan-950/15 dark:hover:border-cyan-400 dark:hover:bg-cyan-950/35';

  return (
    <button
      type="button"
      tabIndex={isHiddenBay ? -1 : 0}
      onClick={onSelect}
      onMouseEnter={(e) => onHover(e.currentTarget)}
      onMouseLeave={onBlurOrLeave}
      onFocus={(e) => onHover(e.currentTarget)}
      onBlur={onBlurOrLeave}
      aria-label={`Slot ${slotFormatted} · Gabinete ${cabinet} · Sem chave alocada · Disponível para alocação${canAllocate ? ' (clique para alocar)' : ''}`}
      className={`group relative flex h-[74px] w-full flex-col items-center justify-center rounded-xl border p-1 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-600 cursor-pointer ${containerClasses} ${
        isDimmed ? 'opacity-25' : 'opacity-100'
      }`}
    >
      <svg
        viewBox="0 0 60 76"
        className="h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {/* Top-left micro-tag identifying vacant allocation state without relying on color alone */}
        <text
          x="6.5"
          y="14"
          fontSize="5"
          fontWeight="800"
          fontFamily="var(--font-mono)"
          className={
            isHighlighted
              ? 'fill-cyan-800 dark:fill-cyan-200'
              : 'fill-cyan-700/85 dark:fill-cyan-400/85'
          }
        >
          VAGO
        </text>

        {/* Top-right LED socket */}
        {isHighlighted ? (
          <g>
            <circle cx="50" cy="7.5" r="4.5" fill="#06B6D4" opacity="0.28" />
            <circle
              cx="50"
              cy="7.5"
              r="2.6"
              fill="#0891B2"
              stroke="#FFFFFF"
              strokeWidth="0.8"
            />
          </g>
        ) : (
          <circle
            cx="50"
            cy="7.5"
            r="1.9"
            fill="none"
            strokeWidth="1"
            className="stroke-cyan-500/50 dark:stroke-cyan-400/45"
          />
        )}

        {/* Vacant Machined Pegboard Mounting Grommet (waiting for hook/key) */}
        <circle
          cx="30"
          cy="8"
          r="2.8"
          fill="none"
          strokeWidth="1.2"
          strokeDasharray="1.8 1.2"
          className="stroke-cyan-600/60 dark:stroke-cyan-400/55"
        />
        <circle
          cx="30"
          cy="8"
          r="0.9"
          className="fill-cyan-600/45 dark:fill-cyan-400/50"
        />

        {/* Dashed Circular Key-Bow Blueprint Silhouette + "+" Allocation Emblem */}
        <circle
          cx="30"
          cy="30.5"
          r="13.2"
          fill="none"
          strokeWidth="1.35"
          strokeDasharray="3 2.2"
          className={
            isHighlighted
              ? 'stroke-cyan-600 fill-cyan-100/70 dark:stroke-cyan-400 dark:fill-cyan-900/50'
              : 'stroke-cyan-600/55 group-hover:stroke-cyan-600 group-hover:fill-cyan-100/45 dark:stroke-cyan-400/45 dark:group-hover:stroke-cyan-300 dark:group-hover:fill-cyan-900/30'
          }
        />

        {/* "+" Allocation Glyph */}
        <path
          d="M30 25.5 V35.5 M25 30.5 H35"
          fill="none"
          strokeLinecap="round"
          strokeWidth="1.9"
          className={
            isHighlighted
              ? 'stroke-cyan-700 dark:stroke-cyan-200'
              : 'stroke-cyan-600/80 group-hover:stroke-cyan-700 dark:stroke-cyan-400/85 dark:group-hover:stroke-cyan-200'
          }
        />

        {/* Recessed Slot Number Plate */}
        <rect
          x="9.5"
          y="48"
          width="41"
          height="19"
          rx="4.5"
          strokeWidth="1"
          className={
            isHighlighted
              ? 'fill-cyan-600 stroke-cyan-700 dark:fill-cyan-500 dark:stroke-cyan-400'
              : 'fill-white/90 stroke-cyan-500/45 group-hover:border-cyan-600 group-hover:stroke-cyan-600 dark:fill-slate-900/85 dark:stroke-cyan-500/40'
          }
        />

        {/* Slot Number */}
        <text
          x="30"
          y="61"
          textAnchor="middle"
          fontSize="10.8"
          fontWeight="800"
          fontFamily="var(--font-mono)"
          style={{ fontVariantNumeric: 'tabular-nums' }}
          className={
            isHighlighted
              ? 'fill-white'
              : 'fill-cyan-800 group-hover:fill-cyan-900 dark:fill-cyan-300 dark:group-hover:fill-cyan-200'
          }
        >
          {slotFormatted}
        </text>
      </svg>
    </button>
  );
});

CabinetEmptySlot.displayName = 'CabinetEmptySlot';
