import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileDown,
  FileText,
  Layers,
  Maximize2,
  Minimize2,
  Printer,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildBuildingFloors,
  buildCabinetIds,
  DEFAULT_STRUCTURE_CONFIG,
} from '../services/keyVaultEngine';
import {
  buildOperatorReportData,
  DEFAULT_OPERATOR_REPORT_OPTIONS,
  generateOperatorReportPdf,
  MARGIN_MM_MAP,
  paginateReportPages,
  PAPER_MM_MAP,
  type BuiltOperatorReportData,
  type OperatorReportPrintOptions,
  type PaginatedReportSheet,
  type ReportKeyRow,
  type ReportMovementRow,
  type ReportOperatorRow,
  type ReportUserRow,
} from '../services/operatorReportBuilder';
import { soundAlert } from '../services/soundAlert';
import type { CabinetId, FloorName, KeyVaultState } from '../types/keyVault';

interface OperatorReportPrintModalProps {
  isOpen: boolean;
  state: KeyVaultState;
  operatorLabel: string;
  onClose: () => void;
}

const PREFS_STORAGE_KEY = 'clavitech_operator_report_prefs_v1';

function loadSavedOptions(): OperatorReportPrintOptions {
  if (typeof window === 'undefined') return DEFAULT_OPERATOR_REPORT_OPTIONS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_OPERATOR_REPORT_OPTIONS;
    const parsed = JSON.parse(raw) as Partial<OperatorReportPrintOptions>;
    return { ...DEFAULT_OPERATOR_REPORT_OPTIONS, ...parsed };
  } catch {
    return DEFAULT_OPERATOR_REPORT_OPTIONS;
  }
}

interface ReportRenderHelpersProps {
  state: KeyVaultState;
  operatorLabel: string;
  options: OperatorReportPrintOptions;
  data: BuiltOperatorReportData;
}

function useReportRenderers({
  state,
  operatorLabel,
  options,
  data,
}: ReportRenderHelpersProps) {
  const isGrayscale = options.colorMode === 'grayscale';
  const orgTitle =
    state.showCompanyName && state.companyName?.trim()
      ? state.companyName.trim()
      : 'ClaviTech · Claviculário Eletrônico';

  const densityTableClass =
    options.density === 'compact'
      ? 'text-[9.5px] leading-tight'
      : options.density === 'comfortable'
        ? 'text-xs leading-snug'
        : 'text-[10.5px] leading-snug';

  const densityCellClass =
    options.density === 'compact'
      ? 'px-1.5 py-1'
      : options.density === 'comfortable'
        ? 'px-2.5 py-2'
        : 'px-2 py-1.5';

  const statusBadgeClass = (kind: ReportKeyRow['statusKind']) => {
    if (isGrayscale) {
      if (kind === 'overdue') return 'border border-slate-900 bg-slate-900 text-white';
      if (kind === 'unallocated')
        return 'border border-dashed border-slate-500 bg-slate-100 text-slate-800';
      return 'border border-slate-300 bg-slate-100 text-slate-900';
    }
    switch (kind) {
      case 'available':
        return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
      case 'reserved':
        return 'bg-amber-50 text-amber-800 border border-amber-200';
      case 'in-use':
        return 'bg-slate-800 text-white border border-slate-800';
      case 'maintenance':
        return 'bg-indigo-50 text-indigo-800 border border-indigo-200';
      case 'overdue':
        return 'bg-red-600 text-white border border-red-600';
      case 'lost':
        return 'bg-slate-200 text-slate-700 border border-slate-300';
      case 'unallocated':
        return 'bg-cyan-50 text-cyan-800 border border-dashed border-cyan-400';
    }
  };

  const renderDocumentHeader = () => (
    <>
      <div
        className="h-1.5 w-full rounded-xs"
        style={{
          backgroundColor: isGrayscale
            ? '#0F172A'
            : (state.themePalette?.primary ?? '#007A33'),
        }}
      />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-3">
          {state.companyLogo && (
            <img
              src={state.companyLogo}
              alt="Logotipo"
              className={`h-11 w-11 rounded-lg border border-slate-200 object-contain p-1 bg-white ${
                isGrayscale ? 'grayscale' : ''
              }`}
            />
          )}
          <div>
            <h1 className="font-display text-base font-bold text-slate-900">
              Relatório Operacional Completo de Chaves
            </h1>
            <p className="text-[11px] text-slate-600">
              {orgTitle} · Emitido em {data.generatedAtFormatted}
            </p>
            <p className="text-[11px] text-slate-500">
              Responsável pela emissão: <strong className="text-slate-800">{operatorLabel}</strong>
            </p>
          </div>
        </div>

        <div className="text-right font-mono text-[10px] text-slate-500 tabular-nums">
          <div>
            Papel: {options.paperSize.toUpperCase()} ·{' '}
            {options.orientation === 'landscape' ? 'Paisagem' : 'Retrato'}
          </div>
          <div>
            Margem: {MARGIN_MM_MAP[options.marginPreset]}mm ·{' '}
            {options.colorMode === 'grayscale' ? 'Preto & Branco' : 'Colorido'}
          </div>
        </div>
      </div>
    </>
  );

  const renderCustomNote = () =>
    options.customNote.trim() ? (
      <div className="mt-3 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-800">
        <strong>Observação de Plantão:</strong> {options.customNote.trim()}
      </div>
    ) : null;

  const renderKpiStrip = () =>
    options.showKpis ? (
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {[
          { label: 'Alocadas', val: data.kpis.totalAllocated, accent: 'text-slate-900' },
          {
            label: 'Disponíveis',
            val: data.kpis.available,
            accent: isGrayscale ? 'text-slate-900' : 'text-emerald-700',
          },
          { label: 'Em Uso', val: data.kpis.inUse, accent: 'text-slate-900' },
          {
            label: 'Reservadas',
            val: data.kpis.reserved,
            accent: isGrayscale ? 'text-slate-900' : 'text-amber-700',
          },
          {
            label: 'Em Atraso',
            val: data.kpis.overdue,
            accent: !isGrayscale && data.kpis.overdue > 0 ? 'text-red-600' : 'text-slate-900',
          },
          {
            label: 'Slots Vagos',
            val: data.kpis.unallocated,
            accent: isGrayscale ? 'text-slate-900' : 'text-emerald-700',
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
          >
            <span className="block text-[9px] font-medium text-slate-500 uppercase">
              {item.label}
            </span>
            <span className={`font-mono text-sm font-bold tabular-nums ${item.accent}`}>
              {item.val}
            </span>
          </div>
        ))}
      </div>
    ) : null;

  const renderKeysTable = (rows: ReportKeyRow[]) => (
    <div className="overflow-x-auto print:overflow-visible">
      <table className={`w-full border-collapse text-left ${densityTableClass}`}>
        <thead>
          <tr
            style={
              isGrayscale
                ? { backgroundColor: '#1E293B', color: '#FFFFFF' }
                : { backgroundColor: state.themePalette?.primary ?? '#007A33', color: '#FFFFFF' }
            }
          >
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Slot</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Gab.</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Código</th>
            {options.showRfidColumn && (
              <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Tag RFID</th>
            )}
            <th className={`${densityCellClass} font-bold`}>Chave / Ambiente</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Andar</th>
            {options.showSectorColumn && (
              <th className={`${densityCellClass} font-bold`}>Setor</th>
            )}
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Status</th>
            {options.showHolderColumn && (
              <th className={`${densityCellClass} font-bold`}>Usuário / Prazo Atual</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={9} className="px-3 py-5 text-center text-slate-500">
                Nenhuma chave corresponde aos filtros selecionados.
              </td>
            </tr>
          ) : (
            rows.map((r, idx) => (
              <tr
                key={`${r.cabinet}-${r.slot}-${idx}`}
                className={
                  r.isUnallocated
                    ? isGrayscale
                      ? 'bg-slate-100/80'
                      : 'bg-emerald-50/45'
                    : idx % 2 === 1
                      ? 'bg-slate-50/80'
                      : 'bg-white'
                }
              >
                <td className={`${densityCellClass} font-mono font-bold tabular-nums whitespace-nowrap`}>
                  {r.slotFormatted}
                </td>
                <td className={`${densityCellClass} font-mono font-semibold whitespace-nowrap`}>
                  {r.cabinet}
                </td>
                <td className={`${densityCellClass} font-mono font-bold whitespace-nowrap`}>
                  {r.code}
                  {r.isCritical && (
                    <span className="ml-1 rounded bg-amber-100 px-1 py-0.2 text-[8px] font-extrabold text-amber-800">
                      CRÍTICA
                    </span>
                  )}
                </td>
                {options.showRfidColumn && (
                  <td className={`${densityCellClass} font-mono text-slate-600 whitespace-nowrap`}>
                    {r.rfidTag}
                  </td>
                )}
                <td className={`${densityCellClass} font-medium text-slate-900`}>{r.name}</td>
                <td className={`${densityCellClass} whitespace-nowrap text-slate-700`}>{r.floor}</td>
                {options.showSectorColumn && (
                  <td className={`${densityCellClass} text-slate-600`}>{r.sector}</td>
                )}
                <td className={`${densityCellClass} whitespace-nowrap`}>
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeClass(r.statusKind)}`}
                  >
                    {r.statusLabel}
                  </span>
                </td>
                {options.showHolderColumn && (
                  <td className={`${densityCellClass} text-slate-700`}>
                    {r.holderSummary !== '—' ? (
                      <div>
                        <span className="font-semibold text-slate-900">{r.holderSummary}</span>
                        {r.dueSummary !== '—' && (
                          <span className="block font-mono text-[9px] text-slate-500">
                            {r.dueSummary}
                          </span>
                        )}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  const renderUsersTable = (rows: ReportUserRow[]) => (
    <div className="overflow-x-auto print:overflow-visible">
      <table className={`w-full border-collapse text-left ${densityTableClass}`}>
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className={`${densityCellClass} font-bold`}>Nome Completo</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Matrícula</th>
            <th className={`${densityCellClass} font-bold`}>Setor</th>
            <th className={`${densityCellClass} font-bold`}>Contato</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Retiradas</th>
            <th className={`${densityCellClass} font-bold`}>Chaves Ativas</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                Nenhum usuário registrado nas retiradas até o momento.
              </td>
            </tr>
          ) : (
            rows.map((u, idx) => (
              <tr key={`${u.registration}-${idx}`} className={idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}>
                <td className={`${densityCellClass} font-semibold text-slate-900`}>{u.fullName}</td>
                <td className={`${densityCellClass} font-mono whitespace-nowrap`}>{u.registration}</td>
                <td className={`${densityCellClass} text-slate-700`}>{u.department}</td>
                <td className={`${densityCellClass} text-slate-600`}>
                  <div>{u.phone}</div>
                  <div className="text-[9px]">{u.email}</div>
                </td>
                <td className={`${densityCellClass} font-mono whitespace-nowrap`}>
                  {u.totalCount} ({u.activeCount} ativa{u.activeCount === 1 ? '' : 's'}
                  {u.overdueCount > 0 ? `, ${u.overdueCount} atraso` : ''})
                </td>
                <td className={`${densityCellClass} font-mono font-semibold text-slate-800`}>
                  {u.activeKeysSummary}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  const renderOperatorsTable = (rows: ReportOperatorRow[]) => (
    <div className="overflow-x-auto print:overflow-visible">
      <table className={`w-full border-collapse text-left ${densityTableClass}`}>
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className={`${densityCellClass} font-bold`}>Nome</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Matrícula</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Perfil</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Turno</th>
            <th className={`${densityCellClass} font-bold`}>E-mail</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Situação</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                Nenhum operador cadastrado.
              </td>
            </tr>
          ) : (
            rows.map((op, idx) => (
              <tr key={op.registration} className={idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}>
                <td className={`${densityCellClass} font-semibold text-slate-900`}>{op.fullName}</td>
                <td className={`${densityCellClass} font-mono whitespace-nowrap`}>{op.registration}</td>
                <td className={`${densityCellClass} whitespace-nowrap`}>{op.role}</td>
                <td className={`${densityCellClass} whitespace-nowrap`}>{op.shift}</td>
                <td className={`${densityCellClass} text-slate-600`}>{op.email}</td>
                <td className={`${densityCellClass} font-semibold whitespace-nowrap`}>
                  {op.active ? 'Ativo' : 'Inativo'}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  const renderMovementsTable = (rows: ReportMovementRow[]) => (
    <div className="overflow-x-auto print:overflow-visible">
      <table className={`w-full border-collapse text-left ${densityTableClass}`}>
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Data / Hora</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Ação</th>
            <th className={`${densityCellClass} font-bold whitespace-nowrap`}>Chave</th>
            <th className={`${densityCellClass} font-bold`}>Operador</th>
            <th className={`${densityCellClass} font-bold`}>Solicitante</th>
            <th className={`${densityCellClass} font-bold`}>Detalhes</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                Nenhuma movimentação registrada no período selecionado.
              </td>
            </tr>
          ) : (
            rows.map((m, idx) => (
              <tr key={m.id} className={idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}>
                <td className={`${densityCellClass} font-mono whitespace-nowrap`}>
                  {m.timestampFormatted}
                </td>
                <td className={`${densityCellClass} font-mono font-bold whitespace-nowrap`}>
                  {m.action}
                </td>
                <td className={`${densityCellClass} font-mono whitespace-nowrap`}>
                  {m.keyCode} ({m.slotFormatted})
                </td>
                <td className={`${densityCellClass}`}>{m.actorName}</td>
                <td className={`${densityCellClass}`}>{m.requesterName}</td>
                <td className={`${densityCellClass} text-slate-600`}>{m.details}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  const renderSignatureFooter = () => (
    <div className="mt-6 grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 sm:grid-cols-2">
      <div>
        <div className="h-6 border-b border-slate-400" />
        <p className="mt-1 text-[10px] text-slate-600">
          Conferido por: <strong>{operatorLabel}</strong>
        </p>
      </div>
      <div>
        <div className="h-6 border-b border-slate-400" />
        <p className="mt-1 text-[10px] text-slate-600">
          Data / Hora da Conferência: ____/____/______ &nbsp; ____:____
        </p>
      </div>
    </div>
  );

  return {
    orgTitle,
    renderDocumentHeader,
    renderCustomNote,
    renderKpiStrip,
    renderKeysTable,
    renderUsersTable,
    renderOperatorsTable,
    renderMovementsTable,
    renderSignatureFooter,
  };
}

interface ReportDocumentBodyProps {
  state: KeyVaultState;
  operatorLabel: string;
  options: OperatorReportPrintOptions;
  data: BuiltOperatorReportData;
}

const ReportDocumentBody: React.FC<ReportDocumentBodyProps> = ({
  state,
  operatorLabel,
  options,
  data,
}) => {
  const {
    renderDocumentHeader,
    renderCustomNote,
    renderKpiStrip,
    renderKeysTable,
    renderUsersTable,
    renderOperatorsTable,
    renderMovementsTable,
    renderSignatureFooter,
  } = useReportRenderers({ state, operatorLabel, options, data });

  const groupedByCabinet = useMemo(() => {
    const map = new Map<CabinetId, ReportKeyRow[]>();
    for (const r of data.keyRows) {
      const arr = map.get(r.cabinet) ?? [];
      arr.push(r);
      map.set(r.cabinet, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [data.keyRows]);

  let nextSectionNum = 2;

  return (
    <div
      className="report-paper-sheet bg-white text-slate-900"
      style={{ fontFamily: 'var(--font-sans)' }}
    >
      {renderDocumentHeader()}
      {renderCustomNote()}
      {renderKpiStrip()}

      {/* SECTION 1: Keys Table */}
      {options.pageBreakMode === 'by-cabinet' && groupedByCabinet.length > 0 ? (
        <div className="mt-4 space-y-5">
          {groupedByCabinet.map(([cabId, cabRows], idx) => (
            <section key={cabId} className={idx > 0 ? 'report-page-break pt-1' : ''}>
              <div className="mb-1.5 flex items-baseline justify-between border-b border-slate-200 pb-1">
                <h2 className="font-display text-xs font-bold text-slate-900">
                  1. Inventário de Chaves — Gabinete {cabId}
                </h2>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {cabRows.length} posição(ões)
                </span>
              </div>
              {renderKeysTable(cabRows)}
            </section>
          ))}
        </div>
      ) : (
        <section className="mt-4">
          <div className="mb-1.5 flex items-baseline justify-between border-b border-slate-200 pb-1">
            <h2 className="font-display text-xs font-bold text-slate-900">
              1. Inventário e Status Atualizado das Chaves
            </h2>
            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
              {data.keyRows.length} registro(s)
            </span>
          </div>
          {renderKeysTable(data.keyRows)}
        </section>
      )}

      {/* SECTION 2 (Optional): Requesters / Users */}
      {options.includeUsers && (() => {
        const secNum = nextSectionNum++;
        return (
          <section
            className={`mt-5 ${
              options.pageBreakMode === 'by-section' || options.pageBreakMode === 'by-cabinet'
                ? 'report-page-break pt-1'
                : ''
            }`}
          >
            <div className="mb-1.5 flex items-baseline justify-between border-b border-slate-200 pb-1">
              <h2 className="font-display text-xs font-bold text-slate-900">
                {secNum}. Informações de Usuários e Solicitantes
              </h2>
              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                {data.userRows.length} usuário(s)
              </span>
            </div>
            {renderUsersTable(data.userRows)}
          </section>
        );
      })()}

      {/* SECTION 3 (Optional): Operators & Admins */}
      {options.includeOperators && (() => {
        const secNum = nextSectionNum++;
        return (
          <section
            className={`mt-5 ${
              options.pageBreakMode === 'by-section' || options.pageBreakMode === 'by-cabinet'
                ? 'report-page-break pt-1'
                : ''
            }`}
          >
            <div className="mb-1.5 flex items-baseline justify-between border-b border-slate-200 pb-1">
              <h2 className="font-display text-xs font-bold text-slate-900">
                {secNum}. Operadores e Administradores
              </h2>
              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                {data.operatorRows.length} integrante(s)
              </span>
            </div>
            {renderOperatorsTable(data.operatorRows)}
          </section>
        );
      })()}

      {/* SECTION 4 (Optional): Movements / Audit Logs */}
      {options.includeMovements && (() => {
        const secNum = nextSectionNum++;
        return (
          <section
            className={`mt-5 ${
              options.pageBreakMode === 'by-section' || options.pageBreakMode === 'by-cabinet'
                ? 'report-page-break pt-1'
                : ''
            }`}
          >
            <div className="mb-1.5 flex items-baseline justify-between border-b border-slate-200 pb-1">
              <h2 className="font-display text-xs font-bold text-slate-900">
                {secNum}. Histórico de Movimentações e Auditoria
              </h2>
              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                {data.movementRows.length} evento(s)
              </span>
            </div>
            {renderMovementsTable(data.movementRows)}
          </section>
        );
      })()}

      {options.showSignatureFooter && renderSignatureFooter()}
    </div>
  );
};

interface PaginatedSheetCardProps {
  sheet: PaginatedReportSheet;
  state: KeyVaultState;
  operatorLabel: string;
  options: OperatorReportPrintOptions;
  data: BuiltOperatorReportData;
  paddingClass: string;
  minAspectHeightPx: number;
}

const PaginatedSheetCard: React.FC<PaginatedSheetCardProps> = ({
  sheet,
  state,
  operatorLabel,
  options,
  data,
  paddingClass,
  minAspectHeightPx,
}) => {
  const {
    orgTitle,
    renderDocumentHeader,
    renderCustomNote,
    renderKpiStrip,
    renderKeysTable,
    renderUsersTable,
    renderOperatorsTable,
    renderMovementsTable,
    renderSignatureFooter,
  } = useReportRenderers({ state, operatorLabel, options, data });

  return (
    <div
      id={`preview-sheet-${sheet.pageNumber}`}
      data-sheet-page={sheet.pageNumber}
      style={{ minHeight: `${minAspectHeightPx}px`, fontFamily: 'var(--font-sans)' }}
      className={`report-paper-sheet flex flex-col justify-between rounded-md border border-slate-300 bg-white text-slate-900 shadow-lg ${paddingClass}`}
    >
      <div>
        {sheet.showDocumentHeader && renderDocumentHeader()}
        {sheet.showCustomNote && renderCustomNote()}
        {sheet.showKpis && renderKpiStrip()}

        <div className={sheet.showDocumentHeader ? 'mt-4 space-y-4' : 'space-y-4'}>
          {sheet.blocks.map((block, bIdx) => (
            <section key={`${block.kind}-${bIdx}`}>
              <div className="mb-1.5 flex items-baseline justify-between border-b border-slate-200 pb-1">
                <h2 className="font-display text-xs font-bold text-slate-900">
                  {block.sectionTitle}
                  {block.isContinuation && (
                    <span className="ml-1.5 text-[10px] font-medium text-slate-500">
                      (continuação)
                    </span>
                  )}
                </h2>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {block.subtitle}
                </span>
              </div>

              {block.kind === 'keys' && renderKeysTable(block.rows)}
              {block.kind === 'users' && renderUsersTable(block.rows)}
              {block.kind === 'operators' && renderOperatorsTable(block.rows)}
              {block.kind === 'movements' && renderMovementsTable(block.rows)}
            </section>
          ))}
        </div>

        {sheet.showSignatureFooter && renderSignatureFooter()}
      </div>

      {/* Running Sheet Footer matching PDF & Print Pagination */}
      <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-2.5 text-[10px] text-slate-500">
        <span className="truncate">
          {orgTitle} · Emissão: {data.generatedAtFormatted}
        </span>
        <span className="font-mono font-semibold tabular-nums shrink-0 ml-3">
          Página {sheet.pageNumber} de {sheet.totalPages}
        </span>
      </div>
    </div>
  );
};

type PreviewZoomMode = 'fit' | 75 | 90 | 100 | 125;
const ZOOM_STEPS: PreviewZoomMode[] = ['fit', 75, 90, 100, 125];

export const OperatorReportPrintModal: React.FC<OperatorReportPrintModalProps> = ({
  isOpen,
  state,
  operatorLabel,
  onClose,
}) => {
  const [options, setOptions] = useState<OperatorReportPrintOptions>(loadSavedOptions);
  const [mobilePane, setMobilePane] = useState<'config' | 'preview'>('config');
  const [previewMode, setPreviewMode] = useState<'paginated' | 'continuous'>('paginated');
  const [zoomMode, setZoomMode] = useState<PreviewZoomMode>('fit');
  const [isFullPreview, setIsFullPreview] = useState(false);
  const [activePage, setActivePage] = useState(1);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const previewTrayRef = useRef<HTMLDivElement | null>(null);

  const structureConfig = state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
  const cabinetIds = useMemo(
    () => buildCabinetIds(structureConfig.cabinetCount),
    [structureConfig.cabinetCount],
  );
  const { allFloors } = useMemo(
    () => buildBuildingFloors(structureConfig),
    [structureConfig],
  );

  // Persist user's print configuration cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(options));
    } catch {
      // Ignore storage quota errors
    }
  }, [options]);

  // Reset invalid cabinet/floor selections if structure changed
  const safeOptions = useMemo<OperatorReportPrintOptions>(
    () => ({
      ...options,
      cabinetFilter:
        options.cabinetFilter !== 'Todos' && !cabinetIds.includes(options.cabinetFilter)
          ? 'Todos'
          : options.cabinetFilter,
      floorFilter:
        options.floorFilter !== 'Todos' && !allFloors.includes(options.floorFilter)
          ? 'Todos'
          : options.floorFilter,
    }),
    [options, cabinetIds, allFloors],
  );

  const reportData = useMemo(
    () => buildOperatorReportData(state, safeOptions),
    [state, safeOptions],
  );

  const paginatedSheets = useMemo(
    () => paginateReportPages(reportData, safeOptions),
    [reportData, safeOptions],
  );

  useEffect(() => {
    setActivePage((prev) => Math.min(Math.max(1, prev), paginatedSheets.length));
  }, [paginatedSheets.length]);

  useEffect(() => {
    if (!isOpen) {
      setIsFullPreview(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullPreview) {
          setIsFullPreview(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('printing-operator-report');
      document.getElementById('operator-report-page-style')?.remove();
    };
  }, [isOpen, isFullPreview, onClose]);

  useEffect(() => {
    if (!pdfFeedback) return;
    const t = window.setTimeout(() => setPdfFeedback(null), 5000);
    return () => window.clearTimeout(t);
  }, [pdfFeedback]);

  if (!isOpen) return null;

  const jumpToPage = (targetPage: number) => {
    const clamped = Math.min(Math.max(1, targetPage), paginatedSheets.length);
    setActivePage(clamped);
    const tray = previewTrayRef.current;
    const sheetEl = tray?.querySelector(`[data-sheet-page="${clamped}"]`) as HTMLElement | null;
    if (sheetEl) {
      sheetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleTrayScroll = () => {
    if (previewMode !== 'paginated') return;
    const tray = previewTrayRef.current;
    if (!tray) return;
    const trayRect = tray.getBoundingClientRect();
    const cards = Array.from(tray.querySelectorAll<HTMLElement>('[data-sheet-page]'));
    let closestPage = 1;
    let closestDist = Number.POSITIVE_INFINITY;
    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      const dist = Math.abs(rect.top - trayRect.top - 24);
      if (dist < closestDist) {
        closestDist = dist;
        closestPage = Number(card.dataset.sheetPage || '1');
      }
    }
    if (closestPage !== activePage) {
      setActivePage(closestPage);
    }
  };

  const stepZoom = (delta: -1 | 1) => {
    const idx = ZOOM_STEPS.indexOf(zoomMode);
    const nextIdx = Math.min(Math.max(0, idx + delta), ZOOM_STEPS.length - 1);
    setZoomMode(ZOOM_STEPS[nextIdx]);
  };

  const handlePhysicalPrint = () => {
    const marginMm = MARGIN_MM_MAP[safeOptions.marginPreset];
    let pageStyle = document.getElementById('operator-report-page-style') as HTMLStyleElement | null;
    if (!pageStyle) {
      pageStyle = document.createElement('style');
      pageStyle.id = 'operator-report-page-style';
      document.head.appendChild(pageStyle);
    }
    pageStyle.textContent = `@page { size: ${safeOptions.paperSize} ${safeOptions.orientation}; margin: ${marginMm}mm; }`;

    const cleanup = () => {
      document.body.classList.remove('printing-operator-report');
      document.getElementById('operator-report-page-style')?.remove();
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    document.body.classList.add('printing-operator-report');

    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleDownloadPdf = () => {
    setIsGeneratingPdf(true);
    window.setTimeout(() => {
      try {
        const { filename, pageCount } = generateOperatorReportPdf(
          state,
          operatorLabel,
          safeOptions,
        );
        soundAlert.playSuccessChime();
        setPdfFeedback(
          `PDF gerado e baixado: ${filename} (${pageCount} ${pageCount === 1 ? 'página' : 'páginas'}).`,
        );
      } finally {
        setIsGeneratingPdf(false);
      }
    }, 20);
  };

  const paperDims = PAPER_MM_MAP[safeOptions.paperSize];
  const paperW = safeOptions.orientation === 'landscape' ? paperDims.height : paperDims.width;
  const paperH = safeOptions.orientation === 'landscape' ? paperDims.width : paperDims.height;
  const baseWidthPx = safeOptions.orientation === 'landscape' ? 920 : 680;
  const scaledWidthPx =
    zoomMode === 'fit' ? undefined : Math.round(baseWidthPx * (zoomMode / 100));
  const minAspectHeightPx = Math.round(
    (scaledWidthPx ?? baseWidthPx) * (paperH / paperW),
  );

  const previewPaperWidthClass =
    safeOptions.orientation === 'landscape' ? 'max-w-[920px]' : 'max-w-[680px]';

  const previewPaddingPx =
    safeOptions.marginPreset === 'narrow'
      ? 'p-4 sm:p-5'
      : safeOptions.marginPreset === 'wide'
        ? 'p-7 sm:p-10'
        : 'p-5 sm:p-7';

  const handleTogglePreviewView = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobilePane((prev) => (prev === 'config' ? 'preview' : 'config'));
    } else {
      setIsFullPreview((prev) => !prev);
    }
  };

  return (
    <>
      <div
        className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="operator-report-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="flex h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
          {/* Modal Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                <FileText className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <h2
                  id="operator-report-modal-title"
                  className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate"
                >
                  Central de Impressão e PDF — Relatório de Chaves
                </h2>
                <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                  Status atualizado de todas as chaves, seções opcionais, layout de página e envio para impressora física ou PDF.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setOptions(DEFAULT_OPERATOR_REPORT_OPTIONS)}
                title="Restaurar configurações padrão de impressão"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Padrão</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar central de impressão"
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Pane Switcher */}
          <div className="flex border-b border-[var(--border-subtle)] bg-[var(--bg-app)] p-1.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobilePane('config')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                mobilePane === 'config'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Configurações de Impressão
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                mobilePane === 'preview'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Pré-visualização do Papel
            </button>
          </div>

          {/* Two-Pane Studio Body */}
          <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
            {/* LEFT: Complete Print Configuration Panel */}
            <aside
              className={`w-full lg:w-[370px] xl:w-[395px] shrink-0 overflow-y-auto border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 space-y-5 ${
                isFullPreview
                  ? 'hidden'
                  : mobilePane === 'config'
                    ? 'block flex-1 lg:flex-none'
                    : 'hidden lg:block'
              }`}
            >
              {/* 1. Key Scope & Columns */}
              <div className="space-y-3">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  1. Inventário e Filtros de Chaves
                </h3>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                  <div>
                    <label
                      htmlFor="rep-status-filter"
                      className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      Status das Chaves
                    </label>
                    <select
                      id="rep-status-filter"
                      value={safeOptions.keyStatusFilter}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          keyStatusFilter: e.target.value as OperatorReportPrintOptions['keyStatusFilter'],
                        }))
                      }
                      className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                    >
                      <option value="all">Todas as chaves cadastradas ({state.keys.length})</option>
                      <option value="available">Somente Disponíveis ({reportData.kpis.available})</option>
                      <option value="active">Em Uso e Reservadas ({reportData.kpis.inUse + reportData.kpis.reserved})</option>
                      <option value="overdue">Somente Em Atraso ({reportData.kpis.overdue})</option>
                      <option value="pending">Todas com Movimentação Ativa ({reportData.kpis.inUse + reportData.kpis.reserved + reportData.kpis.overdue})</option>
                      <option value="lost">Substituídas / Perdidas ({reportData.kpis.lost})</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="rep-cab-filter"
                        className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                      >
                        Gabinete
                      </label>
                      <select
                        id="rep-cab-filter"
                        value={safeOptions.cabinetFilter}
                        onChange={(e) =>
                          setOptions((p) => ({
                            ...p,
                            cabinetFilter: e.target.value as CabinetId | 'Todos',
                          }))
                        }
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      >
                        <option value="Todos">Todos</option>
                        {cabinetIds.map((c) => (
                          <option key={c} value={c}>
                            Gabinete {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="rep-floor-filter"
                        className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                      >
                        Andar / Local
                      </label>
                      <select
                        id="rep-floor-filter"
                        value={safeOptions.floorFilter}
                        onChange={(e) =>
                          setOptions((p) => ({
                            ...p,
                            floorFilter: e.target.value as FloorName | 'Todos',
                          }))
                        }
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      >
                        <option value="Todos">Todos</option>
                        {allFloors.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={safeOptions.includeUnallocatedSlots}
                      onChange={(e) =>
                        setOptions((p) => ({ ...p, includeUnallocatedSlots: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                    />
                    <span className="font-medium text-[var(--text-primary)]">
                      Incluir slots vagos ({reportData.kpis.unallocated} p/ alocação)
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={safeOptions.showRfidColumn}
                      onChange={(e) =>
                        setOptions((p) => ({ ...p, showRfidColumn: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                    />
                    <span className="text-[var(--text-secondary)]">Exibir coluna Tag RFID</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={safeOptions.showSectorColumn}
                      onChange={(e) =>
                        setOptions((p) => ({ ...p, showSectorColumn: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                    />
                    <span className="text-[var(--text-secondary)]">Exibir coluna Setor</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={safeOptions.showHolderColumn}
                      onChange={(e) =>
                        setOptions((p) => ({ ...p, showHolderColumn: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                    />
                    <span className="text-[var(--text-secondary)]">
                      Exibir Usuário / Prazo Atual
                    </span>
                  </label>
                </div>
              </div>

              {/* 2. Optional Sections (Users, Operators, Movements) */}
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  2. Informações Opcionais no Relatório
                </h3>

                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={safeOptions.includeUsers}
                        onChange={(e) =>
                          setOptions((p) => ({ ...p, includeUsers: e.target.checked }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                      />
                      Usuários / Solicitantes
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                      ({reportData.userRows.length})
                    </span>
                  </label>

                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={safeOptions.includeOperators}
                        onChange={(e) =>
                          setOptions((p) => ({ ...p, includeOperators: e.target.checked }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                      />
                      Operadores & Administradores
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                      ({reportData.operatorRows.length})
                    </span>
                  </label>

                  <div className="space-y-2">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={safeOptions.includeMovements}
                          onChange={(e) =>
                            setOptions((p) => ({ ...p, includeMovements: e.target.checked }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                        />
                        Movimentações e Auditoria
                      </span>
                      <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                        ({reportData.movementRows.length})
                      </span>
                    </label>

                    {safeOptions.includeMovements && (
                      <div className="grid grid-cols-2 gap-2 pl-6">
                        <select
                          aria-label="Período das movimentações"
                          value={safeOptions.movementsPeriod}
                          onChange={(e) =>
                            setOptions((p) => ({
                              ...p,
                              movementsPeriod: e.target.value as OperatorReportPrintOptions['movementsPeriod'],
                            }))
                          }
                          className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-[11px] font-semibold text-[var(--text-primary)]"
                        >
                          <option value="24h">Últimas 24h</option>
                          <option value="7d">Últimos 7 dias</option>
                          <option value="30d">Últimos 30 dias</option>
                          <option value="all">Todo histórico</option>
                        </select>
                        <select
                          aria-label="Limite de registros de movimentação"
                          value={safeOptions.movementsLimit}
                          onChange={(e) =>
                            setOptions((p) => ({
                              ...p,
                              movementsLimit: e.target.value as '100' | 'all',
                            }))
                          }
                          className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-[11px] font-semibold text-[var(--text-primary)]"
                        >
                          <option value="100">Até 100 recentes</option>
                          <option value="all">Todos os registros</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Full Page & Print Settings */}
              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  3. Configurações de Página e Impressão
                </h3>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="rep-paper-size"
                      className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      Tamanho do Papel
                    </label>
                    <select
                      id="rep-paper-size"
                      value={safeOptions.paperSize}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          paperSize: e.target.value as OperatorReportPrintOptions['paperSize'],
                        }))
                      }
                      className="min-h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="a4">A4 (210 × 297 mm)</option>
                      <option value="letter">Carta / Letter</option>
                      <option value="legal">Ofício / Legal</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="rep-orientation"
                      className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      Orientação
                    </label>
                    <select
                      id="rep-orientation"
                      value={safeOptions.orientation}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          orientation: e.target.value as OperatorReportPrintOptions['orientation'],
                        }))
                      }
                      className="min-h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="portrait">Retrato (Vertical)</option>
                      <option value="landscape">Paisagem (Horizontal)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="rep-margins"
                      className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      Margens da Página
                    </label>
                    <select
                      id="rep-margins"
                      value={safeOptions.marginPreset}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          marginPreset: e.target.value as OperatorReportPrintOptions['marginPreset'],
                        }))
                      }
                      className="min-h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="narrow">Estreita (6 mm)</option>
                      <option value="standard">Padrão (10 mm)</option>
                      <option value="wide">Ampla (16 mm)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="rep-color-mode"
                      className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      Modo de Cor
                    </label>
                    <select
                      id="rep-color-mode"
                      value={safeOptions.colorMode}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          colorMode: e.target.value as OperatorReportPrintOptions['colorMode'],
                        }))
                      }
                      className="min-h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="color">Colorido</option>
                      <option value="grayscale">Preto & Branco (Econ.)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="rep-density"
                      className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      Densidade / Fonte
                    </label>
                    <select
                      id="rep-density"
                      value={safeOptions.density}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          density: e.target.value as OperatorReportPrintOptions['density'],
                        }))
                      }
                      className="min-h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="compact">Compacta (mais linhas)</option>
                      <option value="standard">Padrão (equilibrada)</option>
                      <option value="comfortable">Confortável (fonte maior)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="rep-page-break"
                      className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                    >
                      Quebra de Página
                    </label>
                    <select
                      id="rep-page-break"
                      value={safeOptions.pageBreakMode}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          pageBreakMode: e.target.value as OperatorReportPrintOptions['pageBreakMode'],
                        }))
                      }
                      className="min-h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="continuous">Contínuo</option>
                      <option value="by-section">Nova página por seção</option>
                      <option value="by-cabinet">Nova página por gabinete</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={safeOptions.showKpis}
                      onChange={(e) =>
                        setOptions((p) => ({ ...p, showKpis: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                    />
                    <span className="text-[var(--text-primary)]">Incluir Quadro Resumo (KPIs)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={safeOptions.showSignatureFooter}
                      onChange={(e) =>
                        setOptions((p) => ({ ...p, showSignatureFooter: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[var(--primary-color)]"
                    />
                    <span className="text-[var(--text-primary)]">
                      Incluir campo de assinatura e conferência
                    </span>
                  </label>
                </div>

                <div>
                  <label
                    htmlFor="rep-custom-note"
                    className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                  >
                    Observação / Identificação do Turno (opcional)
                  </label>
                  <input
                    id="rep-custom-note"
                    type="text"
                    maxLength={140}
                    value={safeOptions.customNote}
                    onChange={(e) =>
                      setOptions((p) => ({ ...p, customNote: e.target.value }))
                    }
                    placeholder="Ex: Conferência física Portaria Central — Turno Noite"
                    className="min-h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                  />
                </div>
              </div>
            </aside>

            {/* RIGHT: Print Preview Studio with Pagination, Zoom & Full-Screen Inspection */}
            <div
              className={`flex flex-1 min-w-0 flex-col bg-slate-200/75 dark:bg-slate-950/75 ${
                isFullPreview || mobilePane === 'preview' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {/* Sticky Preview Control Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    Pré-visualização
                  </span>
                  <span className="hidden sm:inline font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                    · {safeOptions.paperSize.toUpperCase()}{' '}
                    {safeOptions.orientation === 'landscape' ? 'Paisagem' : 'Retrato'} ·{' '}
                    {MARGIN_MM_MAP[safeOptions.marginPreset]}mm
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Paginated vs Continuous Mode */}
                  <div className="inline-flex items-center rounded-lg bg-[var(--bg-muted)] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('paginated')}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 cursor-pointer ${
                        previewMode === 'paginated'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Layers className="h-3 w-3" />
                      Folhas ({paginatedSheets.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('continuous')}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 cursor-pointer ${
                        previewMode === 'continuous'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <ScrollText className="h-3 w-3" />
                      Contínuo
                    </button>
                  </div>

                  {/* Page Navigator */}
                  {previewMode === 'paginated' && paginatedSheets.length > 1 && (
                    <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1 py-0.5 text-[11px]">
                      <button
                        type="button"
                        disabled={activePage <= 1}
                        onClick={() => jumpToPage(activePage - 1)}
                        aria-label="Página anterior"
                        className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <select
                        aria-label="Selecionar página da pré-visualização"
                        value={activePage}
                        onChange={(e) => jumpToPage(Number(e.target.value))}
                        className="bg-transparent px-1 font-mono font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none cursor-pointer"
                      >
                        {paginatedSheets.map((s) => (
                          <option key={s.pageNumber} value={s.pageNumber}>
                            Pág. {s.pageNumber}/{s.totalPages}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={activePage >= paginatedSheets.length}
                        onClick={() => jumpToPage(activePage + 1)}
                        aria-label="Próxima página"
                        className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Zoom Controls */}
                  <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1 py-0.5 text-[11px]">
                    <button
                      type="button"
                      disabled={zoomMode === ZOOM_STEPS[0]}
                      onClick={() => stepZoom(-1)}
                      aria-label="Diminuir zoom da pré-visualização"
                      className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <select
                      aria-label="Zoom da pré-visualização"
                      value={String(zoomMode)}
                      onChange={(e) => {
                        const v = e.target.value;
                        setZoomMode(v === 'fit' ? 'fit' : (Number(v) as PreviewZoomMode));
                      }}
                      className="bg-transparent px-1 font-mono font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none cursor-pointer"
                    >
                      <option value="fit">Ajustar</option>
                      <option value="75">75%</option>
                      <option value="90">90%</option>
                      <option value="100">100%</option>
                      <option value="125">125%</option>
                    </select>
                    <button
                      type="button"
                      disabled={zoomMode === ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                      onClick={() => stepZoom(1)}
                      aria-label="Aumentar zoom da pré-visualização"
                      className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Desktop Full-Screen Preview Toggle */}
                  <button
                    type="button"
                    onClick={() => setIsFullPreview((p) => !p)}
                    title={
                      isFullPreview
                        ? 'Voltar ao modo com painel de configurações'
                        : 'Ampliar visualização antes de imprimir'
                    }
                    className="hidden lg:inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
                  >
                    {isFullPreview ? (
                      <>
                        <Minimize2 className="h-3.5 w-3.5" />
                        Ajustes
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-3.5 w-3.5" />
                        Ampliar
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Scrollable Paper Sheet Tray */}
              <div
                ref={previewTrayRef}
                onScroll={handleTrayScroll}
                className="flex-1 overflow-auto p-4 sm:p-6"
              >
                {previewMode === 'paginated' ? (
                  <div className="space-y-6">
                    {paginatedSheets.map((sheet) => (
                      <div
                        key={sheet.pageNumber}
                        className={`mx-auto ${scaledWidthPx ? '' : `w-full ${previewPaperWidthClass}`}`}
                        style={scaledWidthPx ? { width: `${scaledWidthPx}px` } : undefined}
                      >
                        <div className="mb-1.5 flex items-center justify-between px-1 text-[10px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          <span>
                            Folha {sheet.pageNumber} de {sheet.totalPages}
                          </span>
                          <span>
                            {safeOptions.paperSize.toUpperCase()} ·{' '}
                            {safeOptions.orientation === 'landscape' ? 'Paisagem' : 'Retrato'}
                          </span>
                        </div>
                        <PaginatedSheetCard
                          sheet={sheet}
                          state={state}
                          operatorLabel={operatorLabel}
                          options={safeOptions}
                          data={reportData}
                          paddingClass={previewPaddingPx}
                          minAspectHeightPx={minAspectHeightPx}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`report-paper-sheet mx-auto ${
                      scaledWidthPx ? '' : `w-full ${previewPaperWidthClass}`
                    } rounded-xl border border-slate-300 bg-white shadow-lg transition-all duration-200 ${previewPaddingPx}`}
                    style={scaledWidthPx ? { width: `${scaledWidthPx}px` } : undefined}
                  >
                    <ReportDocumentBody
                      state={state}
                      operatorLabel={operatorLabel}
                      options={safeOptions}
                      data={reportData}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Modal Action Footer */}
          <div className="flex flex-col gap-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="text-xs text-[var(--text-secondary)]">
              {pdfFeedback ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary-color)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {pdfFeedback}
                </span>
              ) : (
                <span className="font-mono tabular-nums">
                  {reportData.keyRows.length} linha(s) de chaves · {paginatedSheets.length}{' '}
                  {paginatedSheets.length === 1 ? 'folha' : 'folhas'}
                  {safeOptions.includeUsers ? ` · ${reportData.userRows.length} usuário(s)` : ''}
                  {safeOptions.includeOperators ? ` · ${reportData.operatorRows.length} operador(es)` : ''}
                  {safeOptions.includeMovements ? ` · ${reportData.movementRows.length} mov.` : ''}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-4 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                Fechar
              </button>

              <button
                type="button"
                onClick={handleTogglePreviewView}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
              >
                <Eye className="h-4 w-4 shrink-0" />
                <span className="lg:hidden">
                  {mobilePane === 'preview' ? 'Voltar às Opções' : 'Visualizar Antes'}
                </span>
                <span className="hidden lg:inline">
                  {isFullPreview ? 'Ajustar Opções' : 'Visualizar Antes de Imprimir'}
                </span>
              </button>

              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={handleDownloadPdf}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <FileDown className="h-4 w-4 shrink-0" />
                {isGeneratingPdf ? 'Gerando PDF...' : 'Salvar / Baixar PDF'}
              </button>

              <button
                type="button"
                onClick={handlePhysicalPrint}
                style={{ backgroundColor: 'var(--primary-color)' }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
              >
                <Printer className="h-4 w-4 shrink-0" />
                Imprimir (Impressora Física / PDF)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Off-Screen Print Sheet Portaled Directly onto document.body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="operator-report-print-sheet" className="hidden print:block">
            <ReportDocumentBody
              state={state}
              operatorLabel={operatorLabel}
              options={safeOptions}
              data={reportData}
            />
          </div>,
          document.body,
        )}
    </>
  );
};
