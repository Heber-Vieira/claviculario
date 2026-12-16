import React, { useMemo, useState } from 'react';
import { CheckSquare, Printer, QrCode, Search, ShieldAlert, Square } from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { getFloorIdentity, isGarageFloor } from '../services/floorIdentity';
import {
  buildBuildingFloors,
  buildKeyQrPayload,
  DEFAULT_STRUCTURE_CONFIG,
  matchesKeySearch,
} from '../services/keyVaultEngine';
import type { FloorName, KeyVaultState } from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { QrCodeMatrix } from './QrCodeMatrix';

interface QrLabelsPrintPanelProps {
  state: KeyVaultState;
}

export const QrLabelsPrintPanel: React.FC<QrLabelsPrintPanelProps> = ({ state }) => {
  const structureConfig = state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
  const { sedeFloors, garageFloors } = useMemo(
    () => buildBuildingFloors(structureConfig),
    [structureConfig],
  );

  const [floorFilter, setFloorFilter] = useState<FloorName | 'Todos'>('Todos');
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 180);

  // Default to the first 12 keys so the A4 preview sheet renders immediately
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(state.keys.slice(0, 12).map((k) => k.id)),
  );

  const filteredKeys = useMemo(() => {
    return state.keys.filter((k) => {
      if (floorFilter !== 'Todos' && k.floor !== floorFilter) return false;
      if (onlyCritical && !k.isCritical) return false;
      return matchesKeySearch(k, debouncedSearch);
    });
  }, [state.keys, floorFilter, onlyCritical, debouncedSearch]);

  const selectedKeys = useMemo(() => {
    return state.keys.filter((k) => selectedIds.has(k.id));
  }, [state.keys, selectedIds]);

  const toggleKey = (keyId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(keyId)) next.delete(keyId);
      else next.add(keyId);
      return next;
    });
  };

  const handleSelectFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredKeys.forEach((k) => next.add(k.id));
      return next;
    });
  };

  const handleReplaceWithFiltered = () => {
    setSelectedIds(new Set(filteredKeys.map((k) => k.id)));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handlePrint = () => {
    if (selectedKeys.length === 0) return;
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Control Toolbar & Filter Panel (hidden during @media print) */}
      <div className="print:hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[var(--primary-color)]" />
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Gerador de Etiquetas QR Code para Impressão
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Filtre por andar ou selecione chaves específicas para gerar uma folha de etiquetas pronta para impressão (A4).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              {selectedKeys.length} selecionada(s)
            </span>

            <button
              type="button"
              disabled={selectedKeys.length === 0}
              onClick={handlePrint}
              style={{ backgroundColor: 'var(--primary-color)' }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <Printer className="h-4 w-4 shrink-0" />
              Imprimir Etiquetas ({selectedKeys.length})
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar código, sala, slot ou RFID..."
                aria-label="Buscar chaves para etiquetas QR"
                className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-9 pr-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
            </div>

            <select
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value as FloorName | 'Todos')}
              aria-label="Filtrar andar das etiquetas"
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none cursor-pointer"
            >
              <option value="Todos">Todos os andares ({state.keys.length})</option>
              <optgroup label="Edifício Sede">
                {sedeFloors.map((f) => {
                  const count = state.keys.filter((k) => k.floor === f).length;
                  return (
                    <option key={f} value={f}>
                      {f} ({count})
                    </option>
                  );
                })}
              </optgroup>
              {garageFloors.length > 0 && (
                <optgroup label="Edifício Garagem & Praça">
                  {garageFloors.map((f) => {
                    const count = state.keys.filter((k) => k.floor === f).length;
                    return (
                      <option key={f} value={f}>
                        {f} ({count})
                      </option>
                    );
                  })}
                </optgroup>
              )}
            </select>

            <button
              type="button"
              onClick={() => setOnlyCritical((v) => !v)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                onlyCritical
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              Somente Restritas
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReplaceWithFiltered}
              disabled={filteredKeys.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              Selecionar apenas filtro ({filteredKeys.length})
            </button>
            <button
              type="button"
              onClick={handleSelectFiltered}
              disabled={filteredKeys.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              + Somar filtro
            </button>
            <button
              type="button"
              onClick={handleClearSelection}
              disabled={selectedIds.size === 0}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-red-600 disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>

        {/* Compact Key Selection Matrix */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
            <span>
              Chaves encontradas no filtro:{' '}
              <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                {filteredKeys.length}
              </strong>
            </span>
            <span>Clique em uma chave para incluir ou remover da folha de impressão</span>
          </div>

          {filteredKeys.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              Nenhuma chave localizada para este filtro.
            </p>
          ) : (
            <div className="grid max-h-56 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredKeys.map((key) => {
                const checked = selectedIds.has(key.id);
                const floorTheme = getFloorIdentity(key.floor);
                return (
                  <button
                    key={key.id}
                    type="button"
                    onClick={() => toggleKey(key.id)}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      checked
                        ? 'border-[var(--primary-color)] bg-[var(--brand-soft-tint)] dark:bg-emerald-950/35'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-slate-300'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums">
                          {key.code}
                        </span>
                        {key.isCritical && <CriticalKeyBadge compact />}
                      </div>
                      <p className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                        {key.name}
                      </p>
                      <p className="truncate font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                        <span className={floorTheme.badgeText}>
                          {isGarageFloor(key.floor) ? key.floor.replace('Garagem — ', 'Gar. ') : key.floor}
                        </span>{' '}
                        · {key.cabinet}-{key.slotFormatted}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Live A4 Printable Sheet (#key-qr-print-sheet is targeted by @media print) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 print:border-0 print:bg-white print:p-0">
        <div className="print:hidden mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Pré-visualização da Folha de Impressão
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Cartões compactos com QR Code, código da chave e sala (impressão limpa em fundo branco).
            </p>
          </div>
          <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
            {selectedKeys.length} etiqueta(s) pronta(s)
          </span>
        </div>

        {selectedKeys.length === 0 ? (
          <div className="print:hidden rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)] p-10 text-center">
            <p className="text-xs text-[var(--text-secondary)]">
              Selecione ao menos uma chave acima para visualizar as etiquetas QR Code.
            </p>
          </div>
        ) : (
          <div
            id="key-qr-print-sheet"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 print:grid-cols-3 print:gap-2.5"
          >
            {selectedKeys.map((key) => {
              const payload = buildKeyQrPayload(key);
              return (
                <div
                  key={key.id}
                  className="qr-print-card break-inside-avoid flex items-center gap-3 rounded-xl border border-slate-300 bg-white p-3 text-[#0F172A] shadow-2xs print:rounded-lg print:border-slate-400 print:p-2.5 print:shadow-none"
                >
                  <div
                    className="shrink-0 rounded-md border border-slate-200 p-1"
                    style={{ backgroundColor: '#FFFFFF' }}
                  >
                    <QrCodeMatrix value={payload} size={76} />
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-mono text-sm font-extrabold tracking-tight text-[#0F172A] tabular-nums">
                        {key.code}
                      </span>
                      {key.isCritical && (
                        <span className="inline-flex items-center gap-0.5 rounded border border-amber-400 bg-amber-50 px-1 py-0.2 text-[9px] font-bold uppercase text-amber-900 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200 print:bg-amber-50 print:text-amber-900">
                          <ShieldAlert className="h-2.5 w-2.5 shrink-0" />
                          Restrita
                        </span>
                      )}
                    </div>

                    <p className="line-clamp-2 text-xs font-bold leading-tight text-[#0F172A]">
                      {key.name}
                    </p>

                    <p className="truncate font-mono text-[10px] font-semibold text-slate-600 tabular-nums">
                      {key.floor}
                    </p>

                    <p className="truncate font-mono text-[10px] text-slate-500 tabular-nums">
                      Gab. {key.cabinet} · Slot {key.slotFormatted}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
