import React from 'react';
import {
  Building2,
  Car,
  ChevronsDownUp,
  ChevronsUpDown,
  Layers,
  LayoutGrid,
  Trees,
} from 'lucide-react';
import { getFloorIdentity, isGarageFloor } from '../services/floorIdentity';
import type { FloorName } from '../types/keyVault';

export type BuildingFilter = 'todos' | 'sede' | 'garagem';

export interface FloorCountItem {
  floor: FloorName;
  totalCount: number;
  availableCount?: number;
}

interface FloorElevatorBarProps {
  floors: FloorCountItem[];
  selectedFloor: FloorName | 'Todos';
  onSelectFloor: (floor: FloorName | 'Todos') => void;
  buildingFilter?: BuildingFilter;
  onChangeBuildingFilter?: (filter: BuildingFilter) => void;
  totalCount: number;
  viewMode?: 'grouped' | 'grid';
  onChangeViewMode?: (mode: 'grouped' | 'grid') => void;
  allCollapsed?: boolean;
  onToggleCollapseAll?: () => void;
  hideZeroFloors?: boolean;
}

export const FloorElevatorBar: React.FC<FloorElevatorBarProps> = ({
  floors,
  selectedFloor,
  onSelectFloor,
  buildingFilter = 'todos',
  onChangeBuildingFilter,
  totalCount,
  viewMode,
  onChangeViewMode,
  allCollapsed = false,
  onToggleCollapseAll,
  hideZeroFloors = false,
}) => {
  const visibleFloors = hideZeroFloors ? floors.filter((f) => f.totalCount > 0) : floors;
  const sedeFloors = visibleFloors.filter((f) => !isGarageFloor(f.floor));
  const garageFloors = visibleFloors.filter((f) => isGarageFloor(f.floor));
  const hasGarage = garageFloors.length > 0;

  const sedeTotal = sedeFloors.reduce((acc, f) => acc + f.totalCount, 0);
  const garageTotal = garageFloors.reduce((acc, f) => acc + f.totalCount, 0);

  const showSedeRow = sedeFloors.length > 0 && (buildingFilter === 'todos' || buildingFilter === 'sede');
  const showGarageRow =
    garageFloors.length > 0 && (buildingFilter === 'todos' || buildingFilter === 'garagem');

  const compactSedeRow = sedeFloors.length >= 10 && sedeFloors.length <= 28;
  const denseSedeCount = sedeFloors.length > 20;

  return (
    <div className="space-y-2.5">
      {/* Top Toolbar: Building Switcher + Layout Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {hasGarage && onChangeBuildingFilter ? (
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  onChangeBuildingFilter('todos');
                  onSelectFloor('Todos');
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  buildingFilter === 'todos'
                    ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <span>Todos</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    buildingFilter === 'todos' ? 'text-white/90' : 'text-slate-400'
                  }`}
                >
                  {totalCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeBuildingFilter('sede');
                  if (selectedFloor !== 'Todos' && isGarageFloor(selectedFloor)) {
                    onSelectFloor('Todos');
                  }
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  buildingFilter === 'sede'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 text-slate-500" />
                <span>Edifício Sede</span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {sedeTotal}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeBuildingFilter('garagem');
                  if (selectedFloor !== 'Todos' && !isGarageFloor(selectedFloor)) {
                    onSelectFloor('Todos');
                  }
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  buildingFilter === 'garagem'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <Car className="h-3.5 w-3.5 text-cyan-600" />
                <span>Edifício Garagem & Praça</span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {garageTotal}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-slate-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-600">
                Navegação rápida por andar
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'grouped' &&
            selectedFloor === 'Todos' &&
            visibleFloors.length > 1 &&
            onToggleCollapseAll && (
              <button
                type="button"
                onClick={onToggleCollapseAll}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {allCollapsed ? (
                  <>
                    <ChevronsUpDown className="h-3.5 w-3.5" />
                    Expandir andares
                  </>
                ) : (
                  <>
                    <ChevronsDownUp className="h-3.5 w-3.5" />
                    Recolher andares
                  </>
                )}
              </button>
            )}

          {viewMode && onChangeViewMode && (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => onChangeViewMode('grouped')}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'grouped'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Por Andar
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode('grid')}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grade
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Edifício Sede Floor Row */}
      {showSedeRow && (
        <div
          className={`flex flex-wrap items-center gap-1 ${
            compactSedeRow ? 'lg:flex-nowrap lg:gap-1' : ''
          }`}
          role="tablist"
          aria-label="Andares do Edifício Sede"
        >
          {hasGarage && (
            <span className="inline-flex items-center gap-1 pr-1.5 text-[11px] font-bold text-slate-500 whitespace-nowrap shrink-0">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              Sede
            </span>
          )}

          {!hasGarage && (
            <button
              type="button"
              role="tab"
              aria-selected={selectedFloor === 'Todos'}
              onClick={() => onSelectFloor('Todos')}
              className={`inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                selectedFloor === 'Todos'
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span>Todos</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  selectedFloor === 'Todos' ? 'text-white/90' : 'text-slate-400'
                }`}
              >
                {totalCount}
              </span>
            </button>
          )}

          {sedeFloors.map(({ floor, totalCount: count }) => {
            const theme = getFloorIdentity(floor);
            const isSelected = selectedFloor === floor;
            const isEmpty = count === 0;

            return (
              <button
                key={floor}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectFloor(isSelected ? 'Todos' : floor)}
                title={`${floor} (${count} chave${count === 1 ? '' : 's'})`}
                className={`inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[11px] font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                  compactSedeRow ? 'lg:flex-1 lg:min-w-0 lg:px-0.5' : 'shrink-0 px-2.5'
                } ${
                  isSelected
                    ? `${theme.railActiveBg} ${theme.railActiveText} border-transparent shadow-xs`
                    : isEmpty
                      ? 'border-slate-200/80 bg-white/60 text-slate-400 hover:border-slate-300 hover:text-slate-600'
                      : `border-slate-200 bg-white text-slate-800 hover:bg-slate-50 ${theme.cardHoverBorder}`
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-xs shrink-0 ${
                    isSelected ? 'bg-white' : theme.dotBg
                  }`}
                />
                <span className="font-mono font-bold tabular-nums">{theme.shortCode}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    denseSedeCount ? 'hidden 2xl:inline' : ''
                  } ${
                    isSelected ? 'text-white/85' : isEmpty ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Edifício Garagem & Praça Row */}
      {showGarageRow && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Pavimentos do Edifício Garagem"
        >
          <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-bold text-cyan-700 dark:text-cyan-300 whitespace-nowrap shrink-0">
            <Car className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
            Garagem
          </span>

          {garageFloors.map(({ floor, totalCount: count }) => {
            const theme = getFloorIdentity(floor);
            const isSelected = selectedFloor === floor;
            const isEmpty = count === 0;

            return (
              <button
                key={floor}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectFloor(isSelected ? 'Todos' : floor)}
                title={`${floor} (${count} chave${count === 1 ? '' : 's'})`}
                className={`inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? `${theme.railActiveBg} ${theme.railActiveText} border-transparent shadow-xs`
                    : isEmpty
                      ? 'border-slate-200/80 bg-white/60 text-slate-400 hover:border-slate-300 hover:text-slate-600'
                      : theme.isPlaza
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:border-emerald-600 dark:hover:bg-emerald-950/75'
                        : `border-slate-200 bg-white text-slate-800 hover:bg-slate-50 ${theme.cardHoverBorder}`
                }`}
              >
                {theme.isPlaza ? (
                  <Trees
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-xs shrink-0 ${
                      isSelected ? 'bg-white' : theme.dotBg
                    }`}
                  />
                )}
                <span className="font-mono font-bold tabular-nums">
                  {theme.shortCode}
                </span>
                <span
                  className={`font-mono text-[10px] sm:text-[11px] tabular-nums ${
                    isSelected
                      ? 'text-white/85'
                      : isEmpty
                        ? 'text-slate-400 dark:text-slate-500'
                        : theme.isPlaza
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
