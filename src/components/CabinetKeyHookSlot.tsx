import React from 'react';
import type { VaultKey } from '../types/keyVault';

interface CabinetKeyHookSlotProps {
  keyItem: VaultKey;
  isMaintenance: boolean;
  isDiscrepancy: boolean;
  isLedActive: boolean;
  isDimmed: boolean;
  auditMode: boolean;
  isHiddenBay?: boolean;
  onSelect: () => void;
  onHover: (el: HTMLButtonElement) => void;
  onBlurOrLeave: () => void;
}

export const CabinetKeyHookSlot: React.FC<CabinetKeyHookSlotProps> = React.memo(({
  keyItem,
  isMaintenance,
  isDiscrepancy,
  isLedActive,
  isDimmed,
  auditMode,
  isHiddenBay = false,
  onSelect,
  onHover,
  onBlurOrLeave,
}) => {
  const isAvailable = keyItem.status === 'Disponível';
  const isReserved = keyItem.status === 'Reservada';
  const isOverdue = keyItem.status === 'Atrasada';
  const isLost = keyItem.status === 'Substituída/Perdida';

  // Physical rule: Disponível and Reservada keys are still hanging on the hook (unless flagged missing in physical audit).
  // Em Uso, Equipe Técnica, Atrasada, Divergência, and Lost keys are away -> show ONLY the empty hook + number plaque.
  const isKeyOnHook = (isAvailable || isReserved) && !isDiscrepancy;

  let containerClasses =
    'border-emerald-300/85 bg-emerald-50/75 hover:border-emerald-500 hover:bg-emerald-100/80 dark:border-emerald-700/75 dark:bg-emerald-950/35 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/60';

  if (auditMode) {
    if (isDiscrepancy) {
      containerClasses =
        'border-amber-500 bg-amber-500/95 ring-2 ring-amber-400/50 dark:bg-amber-600/90';
    } else if (isAvailable) {
      containerClasses =
        'border-emerald-600/80 bg-emerald-50/90 ring-1 ring-emerald-500/35 hover:border-amber-500 hover:bg-amber-50 dark:border-emerald-500/75 dark:bg-emerald-950/45 dark:hover:bg-amber-950/45';
    } else if (isOverdue) {
      containerClasses = 'border-[#DC2626] bg-[#DC2626] dark:bg-red-700';
    } else if (isMaintenance) {
      containerClasses = 'border-indigo-500 bg-indigo-600 dark:bg-indigo-700';
    } else if (keyItem.status === 'Em Uso') {
      containerClasses = 'border-slate-700 bg-slate-800 dark:border-slate-600 dark:bg-slate-800/95';
    } else if (isReserved) {
      containerClasses =
        'border-amber-300 bg-amber-50/90 dark:border-amber-700 dark:bg-amber-950/50';
    } else if (isLost) {
      containerClasses =
        'border-slate-300 bg-slate-200/80 dark:border-slate-700 dark:bg-slate-900/90';
    }
  } else {
    if (isOverdue) {
      containerClasses = 'border-[#DC2626] bg-[#DC2626] dark:border-red-500 dark:bg-red-700';
    } else if (isMaintenance) {
      containerClasses =
        'border-indigo-500 bg-indigo-600 ring-1 ring-indigo-400/45 dark:border-indigo-400 dark:bg-indigo-700';
    } else if (keyItem.status === 'Em Uso') {
      containerClasses =
        'border-slate-700 bg-slate-800 dark:border-slate-500 dark:bg-slate-800/95';
    } else if (isReserved) {
      containerClasses =
        'border-amber-300 bg-amber-50/85 hover:border-amber-500 dark:border-amber-700 dark:bg-amber-950/45';
    } else if (isLost) {
      containerClasses =
        'border-slate-300 bg-slate-200/75 dark:border-slate-700 dark:bg-slate-900/90';
    }

    if (isLedActive) {
      containerClasses = isKeyOnHook
        ? 'animate-led-pulse border-[var(--primary-color)] bg-[var(--brand-soft)] z-10'
        : `${containerClasses} animate-led-pulse border-[var(--primary-color)] ring-2 ring-[var(--primary-color)] z-10`;
    }
  }

  let emptyStatusLabel = 'EM USO';
  if (isDiscrepancy) emptyStatusLabel = 'FALTA!';
  else if (isOverdue) emptyStatusLabel = isMaintenance ? 'TÉC.!' : 'ATRASO';
  else if (isMaintenance) emptyStatusLabel = 'TÉC.';
  else if (isLost) emptyStatusLabel = 'INAT.';

  return (
    <button
      type="button"
      tabIndex={isHiddenBay ? -1 : 0}
      onClick={onSelect}
      onMouseEnter={(e) => onHover(e.currentTarget)}
      onMouseLeave={onBlurOrLeave}
      onFocus={(e) => onHover(e.currentTarget)}
      onBlur={onBlurOrLeave}
      aria-label={`${keyItem.code} · Slot ${keyItem.slotFormatted} · ${keyItem.name} · ${
        isDiscrepancy
          ? 'Divergência (Faltando no Gancho)'
          : isMaintenance
            ? 'Em Uso (Manutenção)'
            : keyItem.status
      }${
        keyItem.hasSpareKey
          ? keyItem.spareKeyStatus === 'Em Uso (Emergência)'
            ? ' · Reserva em Uso (Emergência)'
            : ' · Possui Reserva no Cofre'
          : ''
      }${
        keyItem.bundleKeys && keyItem.bundleKeys.length > 0
          ? ` · Molho com ${keyItem.bundleKeys.length} chaves (${keyItem.bundleKeys.join(', ')})`
          : ''
      }`}
      className={`group relative flex h-[74px] w-full flex-col items-center justify-center rounded-xl border p-1 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primary-color)] cursor-pointer ${containerClasses} ${
        isDimmed ? 'opacity-25' : 'opacity-100'
      }`}
    >
      <svg
        viewBox="0 0 60 76"
        className="h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {/* Top pegboard mounting bar rivets */}
        <circle
          cx="10"
          cy="7.5"
          r="1.1"
          className={
            isKeyOnHook
              ? isReserved
                ? 'fill-amber-300 dark:fill-amber-700'
                : 'fill-emerald-400/75 dark:fill-emerald-700'
              : 'fill-white/30'
          }
        />

        {/* Top-right LED Indicator Jewel */}
        {isLedActive ? (
          <g>
            <circle
              cx="50"
              cy="7.5"
              r="4.5"
              fill="var(--primary-color)"
              opacity="0.28"
            />
            <circle
              cx="50"
              cy="7.5"
              r="2.6"
              fill="var(--brand-hover)"
              stroke="#FFFFFF"
              strokeWidth="0.8"
            />
          </g>
        ) : (
          <circle
            cx="50"
            cy="7.5"
            r="2"
            className={
              isOverdue
                ? 'fill-red-200'
                : isMaintenance
                  ? 'fill-indigo-200'
                  : isDiscrepancy
                    ? 'fill-amber-100'
                    : isKeyOnHook
                      ? isReserved
                        ? 'fill-amber-300 dark:fill-amber-700'
                        : 'fill-emerald-400/80 dark:fill-emerald-700'
                      : 'fill-white/35'
            }
          />
        )}

        {isKeyOnHook ? (
          /* =============================================================
             CASE A: KEY HANGING ON THE HOOK (Disponível / Reservada)
             Number is engraved right inside the key bow!
          ============================================================= */
          <g>
            {/* Top Pegboard Anchor & Curved Steel J-Hook */}
            <circle
              cx="30"
              cy="7.5"
              r="2.6"
              className="fill-slate-400 stroke-slate-600 dark:fill-slate-500 dark:stroke-slate-300"
              strokeWidth="1"
            />
            <path
              d="M30 9.5 V15.5 C30 19.6 34.8 19.6 34.8 16.4"
              fill="none"
              strokeLinecap="round"
              strokeWidth="2.2"
              className="stroke-slate-500 dark:stroke-slate-300"
            />

            {/* Hanging Key Assembly (subtle compositor-only pendulum sway on hover) */}
            <g className="key-hang-swing">
              {/* Split Ring looped over the hook */}
              <circle
                cx="30"
                cy="19"
                r="3.8"
                fill="none"
                strokeWidth="1.6"
                className={
                  isLedActive
                    ? 'stroke-[var(--primary-color)]'
                    : isReserved
                      ? 'stroke-amber-600 dark:stroke-amber-400'
                      : 'stroke-emerald-600 dark:stroke-emerald-400'
                }
              />

              {/* Serrated Key Blade descending cleanly from the circular bow */}
              <path
                d="M27.2 47 V68.5 L30 71.5 L32.8 68.5 V65.2 L35.6 63.5 L32.8 61.5 V58.8 L36.2 57 L32.8 55 V52.2 L35 50.6 L32.8 49.2 V47 Z"
                strokeWidth="1.3"
                strokeLinejoin="round"
                style={
                  isLedActive
                    ? {
                        fill: 'var(--brand-hover)',
                        stroke: 'var(--primary-color)',
                      }
                    : undefined
                }
                className={
                  isLedActive
                    ? ''
                    : isReserved
                      ? 'fill-amber-300 stroke-amber-600 dark:fill-amber-700 dark:stroke-amber-400'
                      : 'fill-emerald-300 stroke-emerald-600 group-hover:fill-emerald-400 dark:fill-emerald-700 dark:stroke-emerald-400'
                }
              />

              {/* Blade Groove Line */}
              <line
                x1="29.8"
                y1="50"
                x2="29.8"
                y2="67"
                strokeWidth="1.1"
                strokeLinecap="round"
                className={
                  isLedActive
                    ? 'stroke-white/60'
                    : isReserved
                      ? 'stroke-amber-700/45 dark:stroke-amber-200/45'
                      : 'stroke-emerald-700/45 dark:stroke-emerald-200/45'
                }
              />

              {/* Key Bow (Round corporate key head holding the engraved number) */}
              <circle
                cx="30"
                cy="34.5"
                r="14.5"
                strokeWidth="1.6"
                style={
                  isLedActive
                    ? {
                        fill: 'var(--primary-color)',
                        stroke: 'var(--brand-hover)',
                      }
                    : undefined
                }
                className={
                  isLedActive
                    ? ''
                    : isReserved
                      ? 'fill-amber-200 stroke-amber-600 dark:fill-amber-900/90 dark:stroke-amber-400'
                      : 'fill-emerald-200 stroke-emerald-600 group-hover:fill-emerald-300 group-hover:stroke-emerald-700 dark:fill-emerald-900/90 dark:stroke-emerald-400'
                }
              />

              {/* Round Key Bow Inner Bevel */}
              <circle
                cx="30"
                cy="34.5"
                r="11.7"
                fill="none"
                strokeWidth="0.85"
                className={
                  isLedActive
                    ? 'stroke-white/35'
                    : isReserved
                      ? 'stroke-amber-500/40 dark:stroke-amber-300/35'
                      : 'stroke-emerald-500/45 dark:stroke-emerald-300/35'
                }
              />

              {/* Key Ring Eyelet */}
              <circle
                cx="30"
                cy="24"
                r="1.5"
                className={
                  isLedActive
                    ? 'fill-white/90'
                    : isReserved
                      ? 'fill-amber-700/60 dark:fill-amber-200/75'
                      : 'fill-emerald-700/55 dark:fill-emerald-200/75'
                }
              />

              {/* Key Number Engraved Inside the Round Key */}
              <text
                x="30"
                y="38.8"
                textAnchor="middle"
                fontSize="11"
                fontWeight="800"
                fontFamily="var(--font-mono)"
                style={{ fontVariantNumeric: 'tabular-nums' }}
                className={
                  isLedActive
                    ? 'fill-white'
                    : isReserved
                      ? 'fill-amber-950 dark:fill-amber-100'
                      : 'fill-emerald-950 dark:fill-emerald-50'
                }
              >
                {keyItem.slotFormatted}
              </text>

              {/* Reserved subtle micro-tag at top-left */}
              {isReserved && !isLedActive && (
                <g>
                  <rect
                    x="5"
                    y="15"
                    width="15"
                    height="8"
                    rx="2.5"
                    className="fill-amber-500 dark:fill-amber-400"
                  />
                  <text
                    x="12.5"
                    y="20.8"
                    textAnchor="middle"
                    fontSize="5.2"
                    fontWeight="800"
                    className="fill-white dark:fill-amber-950"
                  >
                    RES
                  </text>
                </g>
              )}

              {/* Critical Key Gold Security Collar / Badge */}
              {keyItem.isCritical && (
                <g>
                  <rect
                    x="24.5"
                    y="47.2"
                    width="11"
                    height="3.2"
                    rx="1.2"
                    fill="#F59E0B"
                    stroke="#B45309"
                    strokeWidth="0.7"
                  />
                  <circle
                    cx="41.5"
                    cy="24.2"
                    r="3.1"
                    fill="#F59E0B"
                    stroke="#FFFFFF"
                    strokeWidth="0.9"
                  />
                </g>
              )}
            </g>

            {/* Bundle Multi-Key Count (×N) subtle micro-badge */}
            {keyItem.bundleKeys && keyItem.bundleKeys.length > 0 && !isLost && (
              <g>
                <rect
                  x="3.5"
                  y="62.5"
                  width="16.5"
                  height="8.5"
                  rx="2.6"
                  fill="#4F46E5"
                  stroke="#FFFFFF"
                  strokeWidth="0.8"
                />
                <text
                  x="11.75"
                  y="68.5"
                  textAnchor="middle"
                  fontSize="5.3"
                  fontWeight="800"
                  fontFamily="var(--font-mono)"
                  fill="#FFFFFF"
                >
                  ×{keyItem.bundleKeys.length}
                </text>
              </g>
            )}

            {/* Spare Key in Cofre (+R) subtle micro-badge */}
            {keyItem.hasSpareKey && !isLost && (
              <g>
                <rect
                  x="42"
                  y="62.5"
                  width="14.5"
                  height="8.5"
                  rx="2.6"
                  fill={
                    keyItem.spareKeyStatus === 'Em Uso (Emergência)' ? '#EA580C' : '#0D9488'
                  }
                  stroke="#FFFFFF"
                  strokeWidth="0.8"
                />
                <text
                  x="49.25"
                  y="68.5"
                  textAnchor="middle"
                  fontSize="5.4"
                  fontWeight="800"
                  fontFamily="var(--font-mono)"
                  fill="#FFFFFF"
                >
                  +R
                </text>
              </g>
            )}
          </g>
        ) : (
          /* =============================================================
             CASE B: KEY IS IN USE / AWAY -> EMPTY HOOK + KEY NUMBER PLAQUE
          ============================================================= */
          <g>
            {/* Status Micro-Tag at top-left so state is never hue-only */}
            <text
              x="6.5"
              y="16.5"
              fontSize="6"
              fontWeight="800"
              fontFamily="var(--font-mono)"
              className={
                isLost
                  ? 'fill-slate-600 dark:fill-slate-400'
                  : 'fill-white/95'
              }
            >
              {emptyStatusLabel}
            </text>

            {/* Spare Key in Cofre (+R) subtle micro-badge on empty hook */}
            {keyItem.hasSpareKey && !isLost && (
              <g>
                <rect
                  x="2.8"
                  y="19.5"
                  width="12.5"
                  height="8"
                  rx="2.4"
                  fill={
                    keyItem.spareKeyStatus === 'Em Uso (Emergência)' ? '#EA580C' : '#0D9488'
                  }
                  stroke="#FFFFFF"
                  strokeWidth="0.8"
                />
                <text
                  x="9.05"
                  y="25.2"
                  textAnchor="middle"
                  fontSize="5.1"
                  fontWeight="800"
                  fontFamily="var(--font-mono)"
                  fill="#FFFFFF"
                >
                  +R
                </text>
              </g>
            )}

            {/* Bundle Multi-Key Count (×N) subtle micro-badge on empty hook */}
            {keyItem.bundleKeys && keyItem.bundleKeys.length > 0 && !isLost && (
              <g>
                <rect
                  x="43"
                  y="34.5"
                  width="14.5"
                  height="8.2"
                  rx="2.4"
                  fill="#4F46E5"
                  stroke="#FFFFFF"
                  strokeWidth="0.8"
                />
                <text
                  x="50.25"
                  y="40.3"
                  textAnchor="middle"
                  fontSize="5.1"
                  fontWeight="800"
                  fontFamily="var(--font-mono)"
                  fill="#FFFFFF"
                >
                  ×{keyItem.bundleKeys.length}
                </text>
              </g>
            )}

            {/* Subtle Dashed Silhouette indicating empty key space */}
            <rect
              x="16"
              y="19"
              width="28"
              height="22"
              rx="5"
              fill="none"
              strokeWidth="1"
              strokeDasharray="2.5 2"
              className={
                isLost
                  ? 'stroke-slate-400/50 dark:stroke-slate-600'
                  : 'stroke-white/25'
              }
            />

            {/* Empty Curved Metallic J-Hook */}
            <circle
              cx="30"
              cy="10"
              r="2.8"
              className={
                isLost
                  ? 'fill-slate-400 stroke-slate-500 dark:fill-slate-600 dark:stroke-slate-400'
                  : 'fill-white/90 stroke-white/60'
              }
              strokeWidth="1"
            />
            <path
              d="M30 12 V26.5 C30 33.2 38.5 33.2 38.5 27.2 C38.5 24.7 37 23.2 35.2 23.2"
              fill="none"
              strokeLinecap="round"
              strokeWidth="2.8"
              className={
                isLost
                  ? 'stroke-slate-500 dark:stroke-slate-400'
                  : 'stroke-white'
              }
            />
            {/* Subtle highlight along the empty hook spine */}
            <path
              d="M29.4 13 V25.5"
              fill="none"
              strokeLinecap="round"
              strokeWidth="0.9"
              className={isLost ? 'stroke-slate-300/60' : 'stroke-white/60'}
            />

            {/* Audit Discrepancy Alert Mark inside empty bay */}
            {isDiscrepancy && (
              <g>
                <circle cx="45" cy="24" r="5" fill="#FFFFFF" />
                <text
                  x="45"
                  y="26.8"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="900"
                  fill="#D97706"
                >
                  !
                </text>
              </g>
            )}

            {/* Overdue Alert Mark (!) inside empty bay */}
            {isOverdue && !isDiscrepancy && (
              <g>
                <circle cx="45" cy="24" r="4.6" fill="#FFFFFF" />
                <text
                  x="45"
                  y="26.7"
                  textAnchor="middle"
                  fontSize="8"
                  fontWeight="900"
                  fill="#DC2626"
                >
                  !
                </text>
              </g>
            )}

            {/* Maintenance Team Wrench Emblem inside empty bay */}
            {isMaintenance && !isOverdue && !isDiscrepancy && (
              <path
                d="M46.6 20.6a2.6 2.6 0 0 0-3.3 3.3l-2.6 2.6a.9.9 0 0 0 1.2 1.2l2.6-2.6a2.6 2.6 0 0 0 3.3-3.3l-1.3 1.3-1.2-1.2 1.3-1.3Z"
                fill="#FFFFFF"
                opacity="0.92"
              />
            )}

            {/* Critical Key Gold Security Badge & Collar on Empty Hook Slot */}
            {keyItem.isCritical && (
              <g>
                <circle
                  cx="14.5"
                  cy="31"
                  r="3"
                  fill="#F59E0B"
                  stroke="#FFFFFF"
                  strokeWidth="0.9"
                />
                <rect
                  x="24.5"
                  y="43.2"
                  width="11"
                  height="2.8"
                  rx="1"
                  fill="#F59E0B"
                  stroke="#B45309"
                  strokeWidth="0.6"
                />
              </g>
            )}

            {/* Engraved Key Number Plaque fixed below the Empty Hook */}
            <rect
              x="8.5"
              y="45"
              width="43"
              height="22"
              rx="5"
              strokeWidth="1.2"
              className={
                isLost
                  ? 'fill-slate-100 stroke-slate-400 dark:fill-slate-800 dark:stroke-slate-600'
                  : isOverdue
                    ? 'fill-white stroke-red-200 dark:fill-slate-950 dark:stroke-red-400/70'
                    : isMaintenance
                      ? 'fill-white stroke-indigo-200 dark:fill-slate-950 dark:stroke-indigo-400/70'
                      : isDiscrepancy
                        ? 'fill-white stroke-amber-200 dark:fill-slate-950 dark:stroke-amber-400/70'
                        : 'fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-500'
              }
            />

            {/* Plaque Corner Rivets */}
            <circle
              cx="12.5"
              cy="56"
              r="1.1"
              className="fill-slate-400 dark:fill-slate-500"
            />
            <circle
              cx="47.5"
              cy="56"
              r="1.1"
              className="fill-slate-400 dark:fill-slate-500"
            />

            {/* Key Number Engraved on Empty Hook Plaque */}
            <text
              x="30"
              y="59.8"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              fontFamily="var(--font-mono)"
              textDecoration={isLost ? 'line-through' : undefined}
              style={{ fontVariantNumeric: 'tabular-nums' }}
              className={
                isLost
                  ? 'fill-slate-500 line-through dark:fill-slate-400'
                  : isOverdue
                    ? 'fill-[#DC2626] dark:fill-red-300'
                    : isMaintenance
                      ? 'fill-indigo-700 dark:fill-indigo-300'
                      : isDiscrepancy
                        ? 'fill-amber-700 dark:fill-amber-300'
                        : 'fill-[#0F172A] dark:fill-slate-100'
              }
            >
              {keyItem.slotFormatted}
            </text>
          </g>
        )}
      </svg>
    </button>
  );
});

CabinetKeyHookSlot.displayName = 'CabinetKeyHookSlot';
