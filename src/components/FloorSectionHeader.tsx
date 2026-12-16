import React from 'react';
import { ChevronDown, Trees } from 'lucide-react';
import { getFloorIdentity } from '../services/floorIdentity';
import type { FloorName } from '../types/keyVault';

interface FloorSectionHeaderProps {
  floor: FloorName;
  totalCount: number;
  availableCount?: number;
  subtitle?: string;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isFocused?: boolean;
  onFocusFloor?: () => void;
}

export const FloorSectionHeader: React.FC<FloorSectionHeaderProps> = ({
  floor,
  totalCount,
  availableCount,
  subtitle,
  isCollapsed = false,
  onToggleCollapse,
  isFocused = false,
  onFocusFloor,
}) => {
  const theme = getFloorIdentity(floor);
  const autoSubtitle = theme.isPlaza
    ? 'Jardins, lanchonetes e áreas de eventos'
    : theme.building === 'garagem'
      ? 'Edifício Garagem'
      : undefined;
  const resolvedSubtitle = subtitle ?? autoSubtitle;

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${theme.headerBg} ${theme.headerBorder}`}
    >
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${theme.barBg}`} />

      <button
        type="button"
        onClick={onToggleCollapse}
        disabled={!onToggleCollapse}
        aria-expanded={!isCollapsed}
        className={`flex min-w-0 flex-1 items-center gap-3 text-left ${
          onToggleCollapse ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <span
          className={`inline-flex h-8 min-w-[38px] items-center justify-center gap-1 rounded-lg px-2 font-mono text-xs font-extrabold tracking-tight tabular-nums shadow-2xs shrink-0 ${theme.plateBg} ${theme.plateText}`}
        >
          {theme.isPlaza && <Trees className="h-3.5 w-3.5 shrink-0" />}
          {theme.shortCode}
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#0F172A] truncate">
              {floor}
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {availableCount !== undefined ? (
                <>
                  <span className={`font-semibold ${theme.badgeText}`}>
                    {availableCount} livre{availableCount === 1 ? '' : 's'}
                  </span>
                  {' · '}
                  {totalCount} chave{totalCount === 1 ? '' : 's'}
                </>
              ) : (
                <>
                  {totalCount} chave{totalCount === 1 ? '' : 's'}
                </>
              )}
              {resolvedSubtitle ? ` · ${resolvedSubtitle}` : ''}
            </span>
          </div>
        </div>
      </button>

      <div className="flex items-center gap-2 shrink-0">
        {onFocusFloor && (
          <button
            type="button"
            onClick={onFocusFloor}
            className="min-h-[32px] rounded-lg border border-slate-200/90 bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-white hover:text-[#0F172A] whitespace-nowrap cursor-pointer"
          >
            {isFocused ? 'Ver todos' : 'Focar andar'}
          </button>
        )}

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? `Expandir ${floor}` : `Recolher ${floor}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white/70 hover:text-[#0F172A] cursor-pointer"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isCollapsed ? '-rotate-90' : 'rotate-0'
              }`}
            />
          </button>
        )}
      </div>
    </div>
  );
};
