import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  buildCabinetMetaList,
  DEFAULT_STRUCTURE_CONFIG,
  formatOverdueDuration,
  formatSlot,
} from './keyVaultEngine';
import type {
  CabinetId,
  FloorName,
  KeyReservation,
  KeyVaultState,
  VaultKey,
} from '../types/keyVault';

export type ReportPaperSize = 'a4' | 'letter' | 'legal';
export type ReportOrientation = 'portrait' | 'landscape';
export type ReportMarginPreset = 'narrow' | 'standard' | 'wide';
export type ReportColorMode = 'color' | 'grayscale';
export type ReportDensity = 'compact' | 'standard' | 'comfortable';
export type ReportPageBreakMode = 'continuous' | 'by-section' | 'by-cabinet';
export type ReportKeyStatusFilter =
  | 'all'
  | 'available'
  | 'active'
  | 'overdue'
  | 'pending'
  | 'lost';
export type ReportMovementsPeriod = '24h' | '7d' | '30d' | 'all';

export interface OperatorReportPrintOptions {
  // Content filters & columns
  keyStatusFilter: ReportKeyStatusFilter;
  cabinetFilter: CabinetId | 'Todos';
  floorFilter: FloorName | 'Todos';
  includeUnallocatedSlots: boolean;
  showRfidColumn: boolean;
  showSectorColumn: boolean;
  showHolderColumn: boolean;

  // Optional sections
  includeUsers: boolean;
  includeOperators: boolean;
  includeMovements: boolean;
  movementsPeriod: ReportMovementsPeriod;
  movementsLimit: '100' | 'all';

  // Page & print layout configuration
  paperSize: ReportPaperSize;
  orientation: ReportOrientation;
  marginPreset: ReportMarginPreset;
  colorMode: ReportColorMode;
  density: ReportDensity;
  pageBreakMode: ReportPageBreakMode;
  showKpis: boolean;
  showSignatureFooter: boolean;
  customNote: string;
}

export const DEFAULT_OPERATOR_REPORT_OPTIONS: OperatorReportPrintOptions = {
  keyStatusFilter: 'all',
  cabinetFilter: 'Todos',
  floorFilter: 'Todos',
  includeUnallocatedSlots: true,
  showRfidColumn: true,
  showSectorColumn: true,
  showHolderColumn: true,
  includeUsers: false,
  includeOperators: false,
  includeMovements: false,
  movementsPeriod: '7d',
  movementsLimit: '100',
  paperSize: 'a4',
  orientation: 'portrait',
  marginPreset: 'standard',
  colorMode: 'color',
  density: 'standard',
  pageBreakMode: 'continuous',
  showKpis: true,
  showSignatureFooter: true,
  customNote: '',
};

export interface ReportKeyRow {
  slot: number;
  slotFormatted: string;
  cabinet: CabinetId;
  code: string;
  rfidTag: string;
  name: string;
  floor: string;
  sector: string;
  statusLabel: string;
  statusKind:
    | 'available'
    | 'reserved'
    | 'in-use'
    | 'maintenance'
    | 'overdue'
    | 'lost'
    | 'unallocated';
  isCritical: boolean;
  isUnallocated: boolean;
  holderSummary: string;
  dueSummary: string;
}

export interface ReportUserRow {
  fullName: string;
  registration: string;
  department: string;
  email: string;
  phone: string;
  activeCount: number;
  overdueCount: number;
  totalCount: number;
  activeKeysSummary: string;
}

export interface ReportOperatorRow {
  fullName: string;
  registration: string;
  role: string;
  shift: string;
  email: string;
  active: boolean;
}

export interface ReportMovementRow {
  id: string;
  timestampFormatted: string;
  action: string;
  keyCode: string;
  slotFormatted: string;
  actorName: string;
  requesterName: string;
  details: string;
}

export interface BuiltOperatorReportData {
  generatedAtFormatted: string;
  kpis: {
    totalAllocated: number;
    available: number;
    reserved: number;
    inUse: number;
    overdue: number;
    lost: number;
    unallocated: number;
  };
  keyRows: ReportKeyRow[];
  userRows: ReportUserRow[];
  operatorRows: ReportOperatorRow[];
  movementRows: ReportMovementRow[];
}

export const MARGIN_MM_MAP: Record<ReportMarginPreset, number> = {
  narrow: 6,
  standard: 10,
  wide: 16,
};

export const PAPER_MM_MAP: Record<ReportPaperSize, { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  letter: { width: 215.9, height: 279.4 },
  legal: { width: 215.9, height: 355.6 },
};

export type ReportPageBlock =
  | {
      kind: 'keys';
      sectionTitle: string;
      subtitle: string;
      isContinuation: boolean;
      rows: ReportKeyRow[];
    }
  | {
      kind: 'users';
      sectionTitle: string;
      subtitle: string;
      isContinuation: boolean;
      rows: ReportUserRow[];
    }
  | {
      kind: 'operators';
      sectionTitle: string;
      subtitle: string;
      isContinuation: boolean;
      rows: ReportOperatorRow[];
    }
  | {
      kind: 'movements';
      sectionTitle: string;
      subtitle: string;
      isContinuation: boolean;
      rows: ReportMovementRow[];
    };

export interface PaginatedReportSheet {
  pageNumber: number;
  totalPages: number;
  showDocumentHeader: boolean;
  showCustomNote: boolean;
  showKpis: boolean;
  blocks: ReportPageBlock[];
  showSignatureFooter: boolean;
}

function formatDateTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function sanitizePdfText(text: string): string {
  return text
    .replace(/→/g, '->')
    .replace(/[·•]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, ' ');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [0, 122, 51];
}

export function buildOperatorReportData(
  state: KeyVaultState,
  options: OperatorReportPrintOptions,
): BuiltOperatorReportData {
  const structure = state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
  const cabinets = buildCabinetMetaList(structure, state.keys);
  const nowMs = Date.now();

  const activeReservationByKeyId = new Map<string, KeyReservation>();
  for (const r of state.reservations) {
    if (r.status === 'Atrasada' || r.status === 'Em Uso' || r.status === 'Aprovada') {
      const prev = activeReservationByKeyId.get(r.keyId);
      if (
        !prev ||
        r.status === 'Atrasada' ||
        (r.status === 'Em Uso' && prev.status === 'Aprovada')
      ) {
        activeReservationByKeyId.set(r.keyId, r);
      }
    }
  }

  const allocatedBySlot = new Map<number, VaultKey>();
  for (const k of state.keys) {
    allocatedBySlot.set(k.slot, k);
  }

  let totalUnallocatedAll = 0;
  const keyRows: ReportKeyRow[] = [];

  for (const cab of cabinets) {
    const cabKeys = state.keys.filter((k) => k.cabinet === cab.id);
    const slotNums: number[] = [];
    for (let s = cab.startSlot; s <= cab.endSlot; s++) slotNums.push(s);
    for (const k of cabKeys) {
      if (k.slot < cab.startSlot || k.slot > cab.endSlot) slotNums.push(k.slot);
    }
    slotNums.sort((a, b) => a - b);

    for (const slotNum of slotNums) {
      const key = allocatedBySlot.get(slotNum);
      if (!key) {
        totalUnallocatedAll += 1;
        if (!options.includeUnallocatedSlots) continue;
        if (options.keyStatusFilter !== 'all') continue;
        if (options.cabinetFilter !== 'Todos' && cab.id !== options.cabinetFilter) continue;
        if (options.floorFilter !== 'Todos') continue;

        keyRows.push({
          slot: slotNum,
          slotFormatted: formatSlot(slotNum),
          cabinet: cab.id,
          code: '—',
          rfidTag: '—',
          name: 'Slot sem chave alocada (Disponível p/ alocação)',
          floor: '—',
          sector: 'Capacidade livre',
          statusLabel: 'Vago (p/ alocação)',
          statusKind: 'unallocated',
          isCritical: false,
          isUnallocated: true,
          holderSummary: '—',
          dueSummary: '—',
        });
        continue;
      }

      if (options.cabinetFilter !== 'Todos' && key.cabinet !== options.cabinetFilter) continue;
      if (options.floorFilter !== 'Todos' && key.floor !== options.floorFilter) continue;

      if (options.keyStatusFilter === 'available' && key.status !== 'Disponível') continue;
      if (
        options.keyStatusFilter === 'active' &&
        key.status !== 'Em Uso' &&
        key.status !== 'Reservada'
      ) {
        continue;
      }
      if (options.keyStatusFilter === 'overdue' && key.status !== 'Atrasada') continue;
      if (
        options.keyStatusFilter === 'pending' &&
        key.status !== 'Em Uso' &&
        key.status !== 'Reservada' &&
        key.status !== 'Atrasada'
      ) {
        continue;
      }
      if (options.keyStatusFilter === 'lost' && key.status !== 'Substituída/Perdida') continue;

      const res = activeReservationByKeyId.get(key.id);
      const isMaintenance = Boolean(
        res?.isInternalMaintenance && (res.status === 'Em Uso' || res.status === 'Atrasada'),
      );

      let statusKind: ReportKeyRow['statusKind'] = 'available';
      let statusLabel: string = key.status;
      if (key.status === 'Atrasada') {
        statusKind = 'overdue';
        statusLabel = isMaintenance ? 'Atrasada (Técnica)' : 'Atrasada';
      } else if (isMaintenance) {
        statusKind = 'maintenance';
        statusLabel = 'Equipe Técnica';
      } else if (key.status === 'Em Uso') {
        statusKind = 'in-use';
      } else if (key.status === 'Reservada') {
        statusKind = 'reserved';
      } else if (key.status === 'Substituída/Perdida') {
        statusKind = 'lost';
      }

      const holderSummary = res
        ? `${res.requester.fullName} (${res.requester.registration})`
        : '—';
      const dueSummary = res
        ? key.status === 'Atrasada'
          ? `Atraso ${formatOverdueDuration(res.dueAt, nowMs)} (${formatDateTimeShort(res.dueAt)})`
          : `Até ${formatDateTimeShort(res.dueAt)}`
        : '—';

      keyRows.push({
        slot: key.slot,
        slotFormatted: key.slotFormatted,
        cabinet: key.cabinet,
        code: key.code,
        rfidTag: key.rfidTag,
        name: key.name,
        floor: key.floor,
        sector: key.sector,
        statusLabel,
        statusKind,
        isCritical: Boolean(key.isCritical),
        isUnallocated: false,
        holderSummary,
        dueSummary,
      });
    }
  }

  // Consolidate requesters / users from reservations
  const userMap = new Map<
    string,
    ReportUserRow & { activeKeyCodes: Set<string> }
  >();
  const keyCodeById = new Map(state.keys.map((k) => [k.id, k.code]));

  for (const r of state.reservations) {
    const regKey = `${r.requester.registration.trim().toUpperCase()}::${r.requester.fullName.trim().toLowerCase()}`;
    let entry = userMap.get(regKey);
    if (!entry) {
      entry = {
        fullName: r.requester.fullName,
        registration: r.requester.registration,
        department: r.requester.department,
        email: r.requester.email,
        phone: r.requester.phone,
        activeCount: 0,
        overdueCount: 0,
        totalCount: 0,
        activeKeysSummary: '—',
        activeKeyCodes: new Set<string>(),
      };
      userMap.set(regKey, entry);
    }
    entry.totalCount += 1;
    if (r.status === 'Em Uso' || r.status === 'Aprovada' || r.status === 'Atrasada') {
      entry.activeCount += 1;
      if (r.status === 'Atrasada') entry.overdueCount += 1;
      const code = keyCodeById.get(r.keyId);
      if (code) entry.activeKeyCodes.add(code);
    }
  }

  const userRows: ReportUserRow[] = Array.from(userMap.values())
    .map(({ activeKeyCodes, ...rest }) => ({
      ...rest,
      activeKeysSummary: activeKeyCodes.size > 0 ? Array.from(activeKeyCodes).join(', ') : '—',
    }))
    .sort((a, b) => {
      if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
      if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
      return a.fullName.localeCompare(b.fullName, 'pt-BR');
    });

  const operatorRows: ReportOperatorRow[] = state.operators
    .slice()
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.fullName.localeCompare(b.fullName, 'pt-BR');
    })
    .map((op) => ({
      fullName: op.fullName,
      registration: op.registration,
      role: op.role,
      shift: op.shift,
      email: op.email,
      active: op.active,
    }));

  const periodCutoffMs =
    options.movementsPeriod === '24h'
      ? nowMs - 24 * 60 * 60_000
      : options.movementsPeriod === '7d'
        ? nowMs - 7 * 24 * 60 * 60_000
        : options.movementsPeriod === '30d'
          ? nowMs - 30 * 24 * 60 * 60_000
          : 0;

  let filteredAudit = state.auditLogs.filter(
    (log) => new Date(log.timestamp).getTime() >= periodCutoffMs,
  );
  if (options.movementsLimit === '100') {
    filteredAudit = filteredAudit.slice(0, 100);
  }

  const movementRows: ReportMovementRow[] = filteredAudit.map((log) => ({
    id: log.id,
    timestampFormatted: formatDateTimeShort(log.timestamp),
    action: log.action.replace(/_/g, ' '),
    keyCode: log.keyCode,
    slotFormatted: log.slotFormatted,
    actorName: log.actorName,
    requesterName: log.requesterName,
    details: log.details,
  }));

  return {
    generatedAtFormatted: new Date(nowMs).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    kpis: {
      totalAllocated: state.keys.length,
      available: state.keys.filter((k) => k.status === 'Disponível').length,
      reserved: state.keys.filter((k) => k.status === 'Reservada').length,
      inUse: state.keys.filter((k) => k.status === 'Em Uso').length,
      overdue: state.keys.filter((k) => k.status === 'Atrasada').length,
      lost: state.keys.filter((k) => k.status === 'Substituída/Perdida').length,
      unallocated: totalUnallocatedAll,
    },
    keyRows,
    userRows,
    operatorRows,
    movementRows,
  };
}

export function paginateReportPages(
  data: BuiltOperatorReportData,
  options: OperatorReportPrintOptions,
): PaginatedReportSheet[] {
  const dims = PAPER_MM_MAP[options.paperSize];
  const pageHeightMm = options.orientation === 'landscape' ? dims.width : dims.height;
  const marginMm = MARGIN_MM_MAP[options.marginPreset];
  const footerReserveMm = 11;
  const usableHeightMm = Math.max(110, pageHeightMm - marginMm * 2 - footerReserveMm);

  const baseRowMm =
    options.density === 'compact' ? 5.6 : options.density === 'comfortable' ? 9.4 : 7.3;
  const sectionHeaderMm = 14; // title bar + thead

  const sheets: Omit<PaginatedReportSheet, 'pageNumber' | 'totalPages'>[] = [];

  const firstPageOverheadMm =
    20 + (options.customNote.trim() ? 11 : 0) + (options.showKpis ? 18 : 0);

  let currentSheet: Omit<PaginatedReportSheet, 'pageNumber' | 'totalPages'> = {
    showDocumentHeader: true,
    showCustomNote: Boolean(options.customNote.trim()),
    showKpis: options.showKpis,
    blocks: [],
    showSignatureFooter: false,
  };
  let remainingMm = Math.max(40, usableHeightMm - firstPageOverheadMm);

  const pushNewSheet = () => {
    sheets.push(currentSheet);
    currentSheet = {
      showDocumentHeader: false,
      showCustomNote: false,
      showKpis: false,
      blocks: [],
      showSignatureFooter: false,
    };
    remainingMm = usableHeightMm;
  };

  const appendBlockRows = <TRow,>(
    rows: TRow[],
    estimateRowHeight: (row: TRow) => number,
    makeBlock: (slice: TRow[], isContinuation: boolean) => ReportPageBlock,
    forcePageBreakBefore: boolean,
  ) => {
    if (forcePageBreakBefore && currentSheet.blocks.length > 0) {
      pushNewSheet();
    }

    if (rows.length === 0) {
      const needed = sectionHeaderMm + baseRowMm * 1.4;
      if (currentSheet.blocks.length > 0 && remainingMm < needed) {
        pushNewSheet();
      }
      currentSheet.blocks.push(makeBlock([], false));
      remainingMm -= needed + 5;
      return;
    }

    let cursor = 0;
    let isContinuation = false;
    while (cursor < rows.length) {
      const firstRowMm = estimateRowHeight(rows[cursor]);
      if (currentSheet.blocks.length > 0 && remainingMm < sectionHeaderMm + firstRowMm) {
        pushNewSheet();
      }

      let used = sectionHeaderMm;
      const slice: TRow[] = [];
      while (cursor < rows.length) {
        const rowH = estimateRowHeight(rows[cursor]);
        if (slice.length > 0 && used + rowH > remainingMm) {
          break;
        }
        slice.push(rows[cursor]);
        used += rowH;
        cursor += 1;
      }

      currentSheet.blocks.push(makeBlock(slice, isContinuation));
      remainingMm -= used + 5;
      isContinuation = true;

      if (cursor < rows.length) {
        pushNewSheet();
      }
    }
  };

  const estimateKeyRowMm = (r: ReportKeyRow) =>
    options.showHolderColumn && r.holderSummary !== '—' ? baseRowMm * 1.45 : baseRowMm;

  // 1. Keys Section (all together or split by cabinet)
  if (options.pageBreakMode === 'by-cabinet' && data.keyRows.length > 0) {
    const byCab = new Map<CabinetId, ReportKeyRow[]>();
    for (const r of data.keyRows) {
      const list = byCab.get(r.cabinet) ?? [];
      list.push(r);
      byCab.set(r.cabinet, list);
    }
    const cabIds = Array.from(byCab.keys()).sort();
    cabIds.forEach((cabId, idx) => {
      const cabRows = byCab.get(cabId) ?? [];
      appendBlockRows(
        cabRows,
        estimateKeyRowMm,
        (slice, cont) => ({
          kind: 'keys',
          sectionTitle: `1. Inventário de Chaves — Gabinete ${cabId}`,
          subtitle: `${cabRows.length} posição(ões)`,
          isContinuation: cont,
          rows: slice,
        }),
        idx > 0,
      );
    });
  } else {
    appendBlockRows(
      data.keyRows,
      estimateKeyRowMm,
      (slice, cont) => ({
        kind: 'keys',
        sectionTitle: '1. Inventário e Status Atualizado das Chaves',
        subtitle: `${data.keyRows.length} registro(s)`,
        isContinuation: cont,
        rows: slice,
      }),
      false,
    );
  }

  let nextSec = 2;
  const breakOnSection =
    options.pageBreakMode === 'by-section' || options.pageBreakMode === 'by-cabinet';

  // 2. Optional Users Section
  if (options.includeUsers) {
    const secNum = nextSec++;
    appendBlockRows(
      data.userRows,
      () => baseRowMm * 1.45,
      (slice, cont) => ({
        kind: 'users',
        sectionTitle: `${secNum}. Informações de Usuários e Solicitantes`,
        subtitle: `${data.userRows.length} usuário(s)`,
        isContinuation: cont,
        rows: slice,
      }),
      breakOnSection,
    );
  }

  // 3. Optional Operators Section
  if (options.includeOperators) {
    const secNum = nextSec++;
    appendBlockRows(
      data.operatorRows,
      () => baseRowMm,
      (slice, cont) => ({
        kind: 'operators',
        sectionTitle: `${secNum}. Operadores e Administradores`,
        subtitle: `${data.operatorRows.length} integrante(s)`,
        isContinuation: cont,
        rows: slice,
      }),
      breakOnSection,
    );
  }

  // 4. Optional Movements Section
  if (options.includeMovements) {
    const secNum = nextSec++;
    appendBlockRows(
      data.movementRows,
      (m) => (m.details.length > 52 ? baseRowMm * 1.55 : baseRowMm * 1.1),
      (slice, cont) => ({
        kind: 'movements',
        sectionTitle: `${secNum}. Histórico de Movimentações e Auditoria`,
        subtitle: `${data.movementRows.length} evento(s)`,
        isContinuation: cont,
        rows: slice,
      }),
      breakOnSection,
    );
  }

  // Signature Footer
  if (options.showSignatureFooter) {
    if (currentSheet.blocks.length > 0 && remainingMm < 22) {
      pushNewSheet();
    }
    currentSheet.showSignatureFooter = true;
  }

  sheets.push(currentSheet);
  const totalPages = sheets.length;
  return sheets.map((sheet, index) => ({
    ...sheet,
    pageNumber: index + 1,
    totalPages,
  }));
}

export function generateOperatorReportPdf(
  state: KeyVaultState,
  operatorLabel: string,
  options: OperatorReportPrintOptions,
): { filename: string; pageCount: number } {
  const data = buildOperatorReportData(state, options);
  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: options.paperSize,
  });

  const margin = MARGIN_MM_MAP[options.marginPreset];
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const isGrayscale = options.colorMode === 'grayscale';

  const brandRgb: [number, number, number] = isGrayscale
    ? [30, 41, 59]
    : hexToRgb(state.themePalette?.primary ?? '#007A33');
  const darkSlate: [number, number, number] = [15, 23, 42];
  const mutedText: [number, number, number] = [100, 116, 139];

  const baseFontSize =
    options.density === 'compact' ? 6.8 : options.density === 'comfortable' ? 9 : 7.8;
  const cellPadding =
    options.density === 'compact' ? 1.4 : options.density === 'comfortable' ? 2.6 : 2.0;

  let cursorY = margin;

  // Report Header
  const orgTitle =
    state.showCompanyName && state.companyName?.trim()
      ? state.companyName.trim()
      : 'ClaviTech · Claviculário Eletrônico';

  doc.setFillColor(...brandRgb);
  doc.rect(margin, cursorY, contentWidth, 1.4, 'F');
  cursorY += 5;

  let headerTextX = margin;
  if (state.companyLogo && state.companyLogo.startsWith('data:image/')) {
    try {
      const fmt = state.companyLogo.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(state.companyLogo, fmt, margin, cursorY - 1, 11, 11);
      headerTextX = margin + 14;
    } catch {
      headerTextX = margin;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...darkSlate);
  doc.text(sanitizePdfText('Relatório Operacional Completo de Chaves'), headerTextX, cursorY + 3.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedText);
  doc.text(
    sanitizePdfText(
      `${orgTitle}  |  Emitido em ${data.generatedAtFormatted}  |  Responsável: ${operatorLabel}`,
    ),
    headerTextX,
    cursorY + 8.5,
  );

  cursorY += 13;

  if (options.customNote.trim()) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, cursorY, contentWidth, 7.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...darkSlate);
    doc.text(
      sanitizePdfText(`Observação: ${options.customNote.trim()}`),
      margin + 3,
      cursorY + 4.9,
      { maxWidth: contentWidth - 6 },
    );
    cursorY += 10.5;
  }

  // Executive KPI Strip
  if (options.showKpis) {
    const kpiBoxes = [
      { label: 'Alocadas', value: String(data.kpis.totalAllocated) },
      { label: 'Disponíveis', value: String(data.kpis.available) },
      { label: 'Em Uso', value: String(data.kpis.inUse) },
      { label: 'Reservadas', value: String(data.kpis.reserved) },
      { label: 'Em Atraso', value: String(data.kpis.overdue) },
      { label: 'Slots Vagos', value: String(data.kpis.unallocated) },
    ];
    const boxGap = 2;
    const boxW = (contentWidth - boxGap * (kpiBoxes.length - 1)) / kpiBoxes.length;
    kpiBoxes.forEach((box, idx) => {
      const bx = margin + idx * (boxW + boxGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(bx, cursorY, boxW, 12.5, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...mutedText);
      doc.text(sanitizePdfText(box.label), bx + 2.5, cursorY + 4.3);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      if (!isGrayscale && box.label === 'Em Atraso' && data.kpis.overdue > 0) {
        doc.setTextColor(220, 38, 38);
      } else if (!isGrayscale && box.label === 'Disponíveis') {
        doc.setTextColor(...brandRgb);
      } else {
        doc.setTextColor(...darkSlate);
      }
      doc.text(box.value, bx + 2.5, cursorY + 10);
    });
    cursorY += 16;
  }

  const getLastY = () =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY;

  const drawSectionTitle = (title: string, subtitle: string, startY: number) => {
    let y = startY;
    if (y > pageHeight - margin - 26) {
      doc.addPage();
      y = margin + 4;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...darkSlate);
    doc.text(sanitizePdfText(title), margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...mutedText);
    doc.text(sanitizePdfText(subtitle), pageWidth - margin, y, { align: 'right' });
    return y + 3;
  };

  // SECTION 1: Keys table (continuous or per-cabinet page break)
  const keyHead: string[] = ['Slot', 'Gab.', 'Código'];
  if (options.showRfidColumn) keyHead.push('RFID');
  keyHead.push('Chave / Ambiente', 'Andar');
  if (options.showSectorColumn) keyHead.push('Setor');
  keyHead.push('Status');
  if (options.showHolderColumn) keyHead.push('Usuário / Prazo Atual');

  const mapKeyRow = (r: ReportKeyRow): string[] => {
    const row: string[] = [
      r.slotFormatted,
      r.cabinet,
      r.isCritical ? `${r.code} *` : r.code,
    ];
    if (options.showRfidColumn) row.push(r.rfidTag);
    row.push(r.name, r.floor);
    if (options.showSectorColumn) row.push(r.sector);
    row.push(r.statusLabel);
    if (options.showHolderColumn) {
      row.push(
        r.holderSummary !== '—'
          ? `${r.holderSummary}${r.dueSummary !== '—' ? ` (${r.dueSummary})` : ''}`
          : '—',
      );
    }
    return row.map(sanitizePdfText);
  };

  const renderKeysAutoTable = (rows: ReportKeyRow[], startY: number) => {
    autoTable(doc, {
      startY,
      margin: { top: margin + 4, right: margin, bottom: margin + 10, left: margin },
      head: [keyHead.map(sanitizePdfText)],
      body:
        rows.length > 0
          ? rows.map(mapKeyRow)
          : [[{ content: 'Nenhuma chave correspondente aos filtros selecionados.', colSpan: keyHead.length }]],
      styles: {
        font: 'helvetica',
        fontSize: baseFontSize,
        cellPadding,
        textColor: darkSlate,
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: brandRgb,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: baseFontSize,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && rows[hookData.row.index]) {
          const item = rows[hookData.row.index];
          const statusColIdx = keyHead.indexOf('Status');
          if (hookData.column.index === statusColIdx) {
            hookData.cell.styles.fontStyle = 'bold';
            if (!isGrayscale) {
              if (item.statusKind === 'overdue') {
                hookData.cell.styles.textColor = [220, 38, 38];
              } else if (item.statusKind === 'maintenance') {
                hookData.cell.styles.textColor = [79, 70, 229];
              } else if (item.statusKind === 'in-use') {
                hookData.cell.styles.textColor = [30, 41, 59];
              } else if (item.statusKind === 'reserved') {
                hookData.cell.styles.textColor = [180, 83, 9];
              } else if (item.statusKind === 'unallocated') {
                hookData.cell.styles.textColor = [5, 150, 105];
              } else if (item.statusKind === 'available') {
                hookData.cell.styles.textColor = brandRgb;
              }
            }
          }
          if (item.isUnallocated) {
            hookData.cell.styles.fillColor = isGrayscale ? [245, 245, 245] : [236, 253, 245];
          }
        }
      },
    });
  };

  if (options.pageBreakMode === 'by-cabinet' && data.keyRows.length > 0) {
    const byCab = new Map<string, ReportKeyRow[]>();
    for (const r of data.keyRows) {
      const list = byCab.get(r.cabinet) ?? [];
      list.push(r);
      byCab.set(r.cabinet, list);
    }
    const cabKeys = Array.from(byCab.keys()).sort();
    cabKeys.forEach((cabId, idx) => {
      if (idx > 0) {
        doc.addPage();
        cursorY = margin + 4;
      }
      const cabRows = byCab.get(cabId) ?? [];
      cursorY = drawSectionTitle(
        `1. Inventário de Chaves - Gabinete ${cabId}`,
        `${cabRows.length} posição(ões)`,
        cursorY,
      );
      renderKeysAutoTable(cabRows, cursorY);
      cursorY = getLastY() + 8;
    });
  } else {
    cursorY = drawSectionTitle(
      '1. Inventário e Status Atualizado das Chaves',
      `${data.keyRows.length} registro(s) (* = Chave Crítica)`,
      cursorY,
    );
    renderKeysAutoTable(data.keyRows, cursorY);
    cursorY = getLastY() + 8;
  }

  let nextSectionNumber = 2;

  // SECTION 2 (Optional): Requesters / Users
  if (options.includeUsers) {
    if (options.pageBreakMode === 'by-section' || options.pageBreakMode === 'by-cabinet') {
      doc.addPage();
      cursorY = margin + 4;
    }
    cursorY = drawSectionTitle(
      `${nextSectionNumber}. Usuários e Solicitantes`,
      `${data.userRows.length} pessoa(s) registrada(s)`,
      cursorY,
    );
    nextSectionNumber += 1;

    autoTable(doc, {
      startY: cursorY,
      margin: { top: margin + 4, right: margin, bottom: margin + 10, left: margin },
      head: [['Nome Completo', 'Matrícula', 'Setor', 'Contato', 'Retiradas', 'Chaves Ativas'].map(sanitizePdfText)],
      body:
        data.userRows.length > 0
          ? data.userRows.map((u) =>
              [
                u.fullName,
                u.registration,
                u.department,
                `${u.phone} / ${u.email}`,
                `${u.totalCount} total (${u.activeCount} ativa${u.activeCount === 1 ? '' : 's'}${u.overdueCount > 0 ? `, ${u.overdueCount} atraso` : ''})`,
                u.activeKeysSummary,
              ].map(sanitizePdfText),
            )
          : [[{ content: 'Nenhum usuário registrado nas movimentações até o momento.', colSpan: 6 }]],
      styles: {
        font: 'helvetica',
        fontSize: baseFontSize,
        cellPadding,
        textColor: darkSlate,
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: isGrayscale ? [51, 65, 85] : [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: baseFontSize,
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
    cursorY = getLastY() + 8;
  }

  // SECTION 3 (Optional): Operators & Admins
  if (options.includeOperators) {
    if (options.pageBreakMode === 'by-section' || options.pageBreakMode === 'by-cabinet') {
      doc.addPage();
      cursorY = margin + 4;
    }
    cursorY = drawSectionTitle(
      `${nextSectionNumber}. Operadores e Administradores`,
      `${data.operatorRows.length} integrante(s)`,
      cursorY,
    );
    nextSectionNumber += 1;

    autoTable(doc, {
      startY: cursorY,
      margin: { top: margin + 4, right: margin, bottom: margin + 10, left: margin },
      head: [['Nome', 'Matrícula', 'Perfil', 'Turno', 'E-mail', 'Situação'].map(sanitizePdfText)],
      body:
        data.operatorRows.length > 0
          ? data.operatorRows.map((op) =>
              [
                op.fullName,
                op.registration,
                op.role,
                op.shift,
                op.email,
                op.active ? 'Ativo' : 'Inativo',
              ].map(sanitizePdfText),
            )
          : [[{ content: 'Nenhum operador cadastrado.', colSpan: 6 }]],
      styles: {
        font: 'helvetica',
        fontSize: baseFontSize,
        cellPadding,
        textColor: darkSlate,
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
      },
      headStyles: {
        fillColor: isGrayscale ? [51, 65, 85] : [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: baseFontSize,
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
    cursorY = getLastY() + 8;
  }

  // SECTION 4 (Optional): Movements / Audit Log
  if (options.includeMovements) {
    if (options.pageBreakMode === 'by-section' || options.pageBreakMode === 'by-cabinet') {
      doc.addPage();
      cursorY = margin + 4;
    }
    cursorY = drawSectionTitle(
      `${nextSectionNumber}. Movimentações e Auditoria`,
      `${data.movementRows.length} evento(s)`,
      cursorY,
    );

    autoTable(doc, {
      startY: cursorY,
      margin: { top: margin + 4, right: margin, bottom: margin + 10, left: margin },
      head: [['Data / Hora', 'Ação', 'Chave / Slot', 'Operador', 'Solicitante', 'Detalhes'].map(sanitizePdfText)],
      body:
        data.movementRows.length > 0
          ? data.movementRows.map((m) =>
              [
                m.timestampFormatted,
                m.action,
                `${m.keyCode} (${m.slotFormatted})`,
                m.actorName,
                m.requesterName,
                m.details,
              ].map(sanitizePdfText),
            )
          : [[{ content: 'Nenhuma movimentação encontrada para o período selecionado.', colSpan: 6 }]],
      styles: {
        font: 'helvetica',
        fontSize: baseFontSize,
        cellPadding,
        textColor: darkSlate,
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: isGrayscale ? [51, 65, 85] : [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: baseFontSize,
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
    cursorY = getLastY() + 8;
  }

  // Optional Signature Footer
  if (options.showSignatureFooter) {
    if (cursorY > pageHeight - margin - 24) {
      doc.addPage();
      cursorY = margin + 8;
    }
    doc.setDrawColor(148, 163, 184);
    const sigW = (contentWidth - 14) / 2;
    doc.line(margin, cursorY + 12, margin + sigW, cursorY + 12);
    doc.line(margin + sigW + 14, cursorY + 12, margin + contentWidth, cursorY + 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...mutedText);
    doc.text(
      sanitizePdfText(`Conferido por: ${operatorLabel}`),
      margin,
      cursorY + 16.5,
    );
    doc.text(
      sanitizePdfText(`Data / Hora da Conferência: ____/____/______  ____:____`),
      margin + sigW + 14,
      cursorY + 16.5,
    );
  }

  // Running Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...mutedText);
    doc.text(
      sanitizePdfText(`${orgTitle} - Emissão: ${data.generatedAtFormatted}`),
      margin,
      pageHeight - Math.max(4, margin - 3),
    );
    doc.text(
      `Página ${p} de ${pageCount}`,
      pageWidth - margin,
      pageHeight - Math.max(4, margin - 3),
      { align: 'right' },
    );
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `relatorio-claviculario-${stamp}.pdf`;
  doc.save(filename);
  return { filename, pageCount };
}
