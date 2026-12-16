import * as XLSX from 'xlsx';
import type { CabinetId, FloorName } from '../types/keyVault';

export interface ImportableKeyRow {
  rowNumber: number;
  code: string;
  name: string;
  floor: string;
  sector: string;
  criticalRaw: string;
  cabinet?: string;
  slot?: number;
  hasSpareKeyRaw?: string;
  spareVaultLocation?: string;
  bundleKeysRaw?: string;
}

export function isVacantRoomValue(roomName?: string): boolean {
  const normalized = (roomName ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return true;
  if (
    normalized === 'espaco vago' ||
    normalized === 'espaco vago / sem descricao' ||
    normalized === 'espaco vago/sem descricao' ||
    normalized === 'sem descricao' ||
    normalized === 'vago' ||
    normalized === 'vazio' ||
    normalized === 'slot vazio' ||
    normalized === 'espaco vazio'
  ) {
    return true;
  }
  return normalized.includes('espaco vago');
}

function normalizeHeader(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function downloadKeysExcelTemplate(
  floors: FloorName[],
  cabinetIds: CabinetId[],
): void {
  const f0 = floors[0] ?? 'Térreo';
  const f1 = floors[Math.min(1, Math.max(0, floors.length - 1))] ?? f0;
  const f2 = floors[Math.min(2, Math.max(0, floors.length - 1))] ?? f1;
  const firstCab = cabinetIds[0] ?? 'Gab. A';

  const rows: (string | number)[][] = [
    [
      'Código',
      'Sala',
      'Andar',
      'Setor',
      'Crítica',
      'Gabinete (Opcional)',
      'Slot (Opcional)',
      'Reserva no Cofre (Opcional)',
      'Local no Cofre (Opcional)',
      'Chaves do Molho (Opcional)',
    ],
    ['CH-901', 'Sala de Servidores B', f1, 'TI / Infraestrutura', 'Sim', '', '', 'Sim', 'Cofre · Gaveta 01', ''],
    ['CH-902', 'Auditório Principal', f0, 'Eventos e Recepção', 'Não', '', '', 'Sim', 'Cofre · Gaveta 02', ''],
    ['CH-903', 'Quadros Elétricos Ala Norte', f2, 'Manutenção Elétrica', 'Sim', '', '', 'Não', '', 'QGBT Principal; QDC Iluminação; QDC Climatização; Shaft'],
    ['CH-904', 'Copa de Apoio', f1, 'Facilities', 'Não', firstCab, '', 'Não', '', ''],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 28 },
    { wch: 18 },
    { wch: 24 },
    { wch: 12 },
    { wch: 20 },
    { wch: 16 },
    { wch: 26 },
    { wch: 24 },
    { wch: 42 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Chaves');

  const instructionsRows: string[][] = [
    ['Campo', 'Obrigatório?', 'Como preencher'],
    ['Código', 'Sim', 'Código único da chave (ex: CH-901). Códigos já existentes no sistema são ignorados sem duplicar.'],
    ['Sala', 'Opcional', 'Nome da sala, ambiente ou molho vinculado à chave. Se vazio ou "ESPAÇO VAGO" / "ESPAÇO VAGO / SEM DESCRIÇÃO", o slot fica vazio.'],
    ['Andar', 'Recomendado', `Andar/pavimento conforme o prédio configurado (ex: ${f0}, ${f1}). Se vazio, usa ${f0}.`],
    ['Setor', 'Recomendado', 'Setor responsável pela chave (ex: TI / Infraestrutura, Manutenção). Se vazio, usa Corporativo.'],
    ['Crítica', 'Opcional', 'Preencha "Sim" para chaves restritas/críticas (exige motivo/OS na retirada) ou "Não".'],
    ['Gabinete (Opcional)', 'Opcional', `Ex: "${firstCab}" ou "A". Se vazio, o sistema aloca no próximo gancho livre automaticamente.`],
    ['Slot (Opcional)', 'Opcional', 'Número do gancho físico (ex: 45). Se vazio, o sistema escolhe automaticamente o próximo slot vago.'],
    ['Reserva no Cofre (Opcional)', 'Opcional', 'Preencha "Sim" se existir cópia reserva guardada no Cofre (controle sem duplicar o gancho).'],
    ['Local no Cofre (Opcional)', 'Opcional', 'Ex: "Cofre · Gaveta 01" ou "Cofre Principal". Se vazio quando Reserva=Sim, usa "Cofre".'],
    ['Chaves do Molho (Opcional)', 'Opcional', 'Para ganchos com várias chaves diferentes na mesma argola, separe por ";" (ex: QGBT Principal; QDC Iluminação; Shaft).'],
  ];
  const wsHelp = XLSX.utils.aoa_to_sheet(instructionsRows);
  wsHelp['!cols'] = [{ wch: 26 }, { wch: 14 }, { wch: 88 }];
  XLSX.utils.book_append_sheet(wb, wsHelp, 'Instrucoes');

  XLSX.writeFile(wb, 'clavitech-modelo-chaves.xlsx');
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function matrixToImportableRows(matrix: unknown[][]): {
  ok: boolean;
  rows: ImportableKeyRow[];
  error?: string;
} {
  const nonEmptyMatrix = matrix.filter((row) =>
    Array.isArray(row) && row.some((cell) => String(cell ?? '').trim().length > 0),
  );

  if (nonEmptyMatrix.length === 0) {
    return { ok: false, rows: [], error: 'A planilha selecionada está vazia.' };
  }

  const firstRowStrings = nonEmptyMatrix[0].map((c) => normalizeHeader(String(c ?? '')));
  const hasHeader =
    firstRowStrings.some((h) => h.includes('codigo') || h === 'code' || h === 'chave') ||
    firstRowStrings.some((h) => h.includes('sala') || h.includes('nome') || h === 'room');

  const colIndex = {
    code: hasHeader
      ? firstRowStrings.findIndex((h) => h.includes('codigo') || h === 'code' || h === 'chave')
      : 0,
    room: hasHeader
      ? firstRowStrings.findIndex(
          (h) => h.includes('sala') || h.includes('nome') || h.includes('descri') || h === 'room',
        )
      : 1,
    floor: hasHeader
      ? firstRowStrings.findIndex(
          (h) => h.includes('andar') || h.includes('paviment') || h === 'floor',
        )
      : 2,
    sector: hasHeader
      ? firstRowStrings.findIndex(
          (h) => h.includes('setor') || h.includes('depart') || h === 'sector',
        )
      : 3,
    critical: hasHeader
      ? firstRowStrings.findIndex((h) => h.includes('critic') || h.includes('restrit'))
      : 4,
    cabinet: hasHeader
      ? firstRowStrings.findIndex((h) => h.includes('gabinete') || h.includes('cabinet') || h === 'gab')
      : 5,
    slot: hasHeader
      ? firstRowStrings.findIndex((h) => h.includes('slot') || h.includes('gancho') || h.includes('posic'))
      : 6,
    spare: hasHeader
      ? firstRowStrings.findIndex(
          (h) => h.includes('reserva') || h.includes('spare') || h.includes('backup'),
        )
      : 7,
    spareLocation: hasHeader
      ? firstRowStrings.findIndex(
          (h) => h.includes('cofre') || h.includes('gaveta') || h.includes('local reserva'),
        )
      : 8,
    bundle: hasHeader
      ? firstRowStrings.findIndex(
          (h) =>
            h.includes('molho') ||
            h.includes('chaveiro') ||
            h.includes('composicao') ||
            h.includes('bundle'),
        )
      : 9,
  };

  if (colIndex.code === -1 || colIndex.room === -1) {
    return {
      ok: false,
      rows: [],
      error:
        'Cabeçalho inválido na planilha. Use as colunas: Código, Sala, Andar, Setor, Crítica.',
    };
  }

  const dataRows = hasHeader ? nonEmptyMatrix.slice(1) : nonEmptyMatrix;
  const rows: ImportableKeyRow[] = [];

  dataRows.forEach((rawCells, idx) => {
    const rowNumber = hasHeader ? idx + 2 : idx + 1;
    const cell = (index: number): string =>
      index >= 0 && index < rawCells.length ? String(rawCells[index] ?? '').trim() : '';

    const rawCode = cell(colIndex.code).toUpperCase();
    const rawRoom = cell(colIndex.room).replace(/\s+/g, ' ');
    const rawFloor = cell(colIndex.floor);
    const rawSector = cell(colIndex.sector).replace(/\s+/g, ' ');
    const rawCritical = cell(colIndex.critical);
    const rawCabinet = cell(colIndex.cabinet);
    const rawSlotStr = cell(colIndex.slot);
    const rawSpare = cell(colIndex.spare);
    const rawSpareLocation = cell(colIndex.spareLocation).replace(/\s+/g, ' ');
    const rawBundle = cell(colIndex.bundle).replace(/\s+/g, ' ');

    if (!rawCode && !rawRoom && !rawSlotStr) return;

    const parsedSlot =
      rawSlotStr && /^\d+$/.test(rawSlotStr) ? Number.parseInt(rawSlotStr, 10) : undefined;

    rows.push({
      rowNumber,
      code: rawCode,
      name: rawRoom,
      floor: rawFloor,
      sector: rawSector || 'Corporativo',
      criticalRaw: rawCritical,
      cabinet: rawCabinet || undefined,
      slot: parsedSlot,
      hasSpareKeyRaw: rawSpare || undefined,
      spareVaultLocation: rawSpareLocation || undefined,
      bundleKeysRaw: rawBundle || undefined,
    });
  });

  return { ok: true, rows };
}

export async function parseExcelOrCsvKeysFile(file: File): Promise<{
  ok: boolean;
  rows: ImportableKeyRow[];
  formatLabel: 'Excel' | 'CSV';
  error?: string;
}> {
  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv') || file.type === 'text/csv';

  if (isCsv) {
    const text = await file.text();
    const cleaned = text.replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      return { ok: false, rows: [], formatLabel: 'CSV', error: 'O arquivo CSV está vazio.' };
    }
    const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const firstLine = lines[0] ?? '';
    const semiCount = (firstLine.match(/;/g) ?? []).length;
    const commaCount = (firstLine.match(/,/g) ?? []).length;
    const delimiter = semiCount >= commaCount ? ';' : ',';
    const matrix = lines.map((line) => splitCsvLine(line, delimiter));
    const parsed = matrixToImportableRows(matrix);
    return {
      ok: parsed.ok,
      rows: parsed.rows,
      formatLabel: 'CSV',
      error: parsed.error,
    };
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const preferredSheetName =
    wb.SheetNames.find((name) => normalizeHeader(name) === 'chaves') ?? wb.SheetNames[0];

  if (!preferredSheetName) {
    return {
      ok: false,
      rows: [],
      formatLabel: 'Excel',
      error: 'Nenhuma aba encontrada na planilha Excel.',
    };
  }

  const sheet = wb.Sheets[preferredSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  const parsed = matrixToImportableRows(matrix);
  return {
    ok: parsed.ok,
    rows: parsed.rows,
    formatLabel: 'Excel',
    error: parsed.error,
  };
}
