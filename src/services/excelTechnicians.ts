import * as XLSX from 'xlsx';
import { formatProperCase } from './excelOperators';

export interface ImportableTechnicianRow {
  rowNumber: number;
  fullName: string;
  registration: string;
  roleTitle: string;
  activeRaw: string;
}

function normalizeHeader(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Downloads an Excel (.xlsx) template for batch technician registration.
 */
export function downloadTechniciansExcelTemplate(): void {
  const rows: string[][] = [
    ['Nome Completo', 'Matrícula', 'Função', 'Ativo'],
    ['Marcos Vinícius Lima', 'TEC-3104', 'Manutenção Elétrica', 'Sim'],
    ['Renato Oliveira Costa', 'TEC-3118', 'Manutenção Predial / HVAC', 'Sim'],
    ['Juliana Ferreira Alves', 'TEC-3142', 'TI & Infraestrutura', 'Sim'],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 28 }, { wch: 16 }, { wch: 28 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Técnicos');
  XLSX.writeFile(wb, 'modelo-tecnicos-clavitech.xlsx');
}

/**
 * Parses an Excel (.xlsx/.xls) or CSV file into importable technician rows.
 */
export async function parseExcelOrCsvTechniciansFile(file: File): Promise<{
  ok: boolean;
  rows: ImportableTechnicianRow[];
  formatLabel: 'Excel' | 'CSV';
  error?: string;
}> {
  const isCsv = file.name.toLowerCase().endsWith('.csv');
  const formatLabel: 'Excel' | 'CSV' = isCsv ? 'CSV' : 'Excel';

  const buffer = await file.arrayBuffer();
  const workbook = isCsv
    ? XLSX.read(new TextDecoder('utf-8').decode(buffer), { type: 'string' })
    : XLSX.read(buffer, { type: 'array' });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      ok: false,
      rows: [],
      formatLabel,
      error: 'A planilha não contém nenhuma aba legível.',
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length < 2) {
    return {
      ok: false,
      rows: [],
      formatLabel,
      error: 'A planilha precisa ter um cabeçalho e pelo menos uma linha de técnico.',
    };
  }

  const headerRow = matrix[0].map((cell) => normalizeHeader(String(cell ?? '')));
  const findCol = (candidates: string[]) =>
    headerRow.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const nameIdx = findCol(['nome completo', 'nome', 'tecnico', 'fullname', 'name']);
  const regIdx = findCol(['matricula', 'registro', 'id funcional', 'registration']);
  const roleTitleIdx = findCol([
    'funcao',
    'cargo',
    'ocupacao',
    'atividade',
    'atuacao',
    'posto',
    'profissao',
    'job',
  ]);
  const activeIdx = findCol(['ativo', 'status', 'situacao', 'active']);

  if (nameIdx === -1 || regIdx === -1) {
    return {
      ok: false,
      rows: [],
      formatLabel,
      error:
        'Cabeçalho inválido. Inclua pelo menos as colunas "Nome Completo" e "Matrícula" (baixe o modelo Excel para referência).',
    };
  }

  const parsedRows: ImportableTechnicianRow[] = [];
  for (let i = 1; i < matrix.length; i += 1) {
    const raw = matrix[i];
    const fullName = formatProperCase(String(raw[nameIdx] ?? ''));
    const registration = String(raw[regIdx] ?? '').trim();
    const roleTitle = roleTitleIdx >= 0 ? String(raw[roleTitleIdx] ?? '').trim() : '';
    const activeRaw = activeIdx >= 0 ? String(raw[activeIdx] ?? '').trim() : 'Sim';

    if (!fullName && !registration && !roleTitle) continue;

    parsedRows.push({
      rowNumber: i + 1,
      fullName,
      registration,
      roleTitle,
      activeRaw,
    });
  }

  if (parsedRows.length === 0) {
    return {
      ok: false,
      rows: [],
      formatLabel,
      error: 'Nenhuma linha preenchida encontrada na planilha.',
    };
  }

  return { ok: true, rows: parsedRows, formatLabel };
}
