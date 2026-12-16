import * as XLSX from 'xlsx';

export interface ImportableOperatorRow {
  rowNumber: number;
  fullName: string;
  registration: string;
  email: string;
  roleTitle: string;
  roleRaw: string;
  shiftRaw: string;
  pin: string;
  activeRaw: string;
}

const LOWERCASE_CONNECTORS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

export function formatProperCase(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .toLocaleLowerCase('pt-BR')
    .split(' ')
    .map((word, index) => {
      if (index > 0 && LOWERCASE_CONNECTORS.has(word)) return word;
      return word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1);
    })
    .join(' ');
}

function normalizeHeader(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Downloads an Excel (.xlsx) template for batch operator registration.
 */
export function downloadOperatorsExcelTemplate(): void {
  const rows: string[][] = [
    [
      'Nome Completo',
      'Matrícula',
      'Função',
      'E-mail (Opcional)',
      'Perfil',
      'Turno/Escala',
      'Senha (Opcional)',
      'Ativo',
    ],
    [
      'Carlos Eduardo Mendes',
      'OP-201',
      'Porteiro',
      'carlos.mendes@empresa.com.br',
      'Operador',
      'Comercial (08h-17h)',
      '',
      'Sim',
    ],
    [
      'Fernanda Lima Souza',
      'OP-202',
      'Controladora de Acesso',
      'fernanda.souza@empresa.com.br',
      'Operador',
      'Noturno (22h-06h)',
      '',
      'Sim',
    ],
    [
      'Roberto Alves Junior',
      'ADM-203',
      'Supervisor de Operações',
      'roberto.alves@empresa.com.br',
      'Administrador',
      'Comercial (08h-17h)',
      '',
      'Sim',
    ],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 14 },
    { wch: 24 },
    { wch: 30 },
    { wch: 16 },
    { wch: 24 },
    { wch: 12 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Operadores');
  XLSX.writeFile(wb, 'modelo-operadores-clavitech.xlsx');
}

/**
 * Parses an Excel (.xlsx/.xls) or CSV file into importable operator rows.
 */
export async function parseExcelOrCsvOperatorsFile(file: File): Promise<{
  ok: boolean;
  rows: ImportableOperatorRow[];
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
      error: 'A planilha precisa ter um cabeçalho e pelo menos uma linha de operador.',
    };
  }

  const headerRow = matrix[0].map((cell) => normalizeHeader(String(cell ?? '')));
  const findCol = (candidates: string[]) =>
    headerRow.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const nameIdx = findCol(['nome completo', 'nome', 'operador', 'fullname', 'name']);
  const regIdx = findCol(['matricula', 'registro', 'id funcional', 'registration']);
  const emailIdx = findCol(['e-mail', 'email', 'teams', 'contato']);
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
  const roleIdx = findCol(['perfil', 'acesso', 'role']);
  const shiftIdx = findCol(['turno', 'escala', 'horario', 'shift']);
  const pinIdx = findCol(['senha', 'password', 'pin', 'codigo acesso']);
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

  const parsedRows: ImportableOperatorRow[] = [];
  for (let i = 1; i < matrix.length; i += 1) {
    const raw = matrix[i];
    const fullName = formatProperCase(String(raw[nameIdx] ?? ''));
    const registration = String(raw[regIdx] ?? '').trim();
    const email = emailIdx >= 0 ? String(raw[emailIdx] ?? '').trim() : '';
    const roleTitle = roleTitleIdx >= 0 ? String(raw[roleTitleIdx] ?? '').trim() : '';
    const roleRaw = roleIdx >= 0 ? String(raw[roleIdx] ?? '').trim() : 'Operador';
    const shiftRaw = shiftIdx >= 0 ? String(raw[shiftIdx] ?? '').trim() : 'Comercial (08h-17h)';
    const pin = pinIdx >= 0 ? String(raw[pinIdx] ?? '').trim() : '';
    const activeRaw = activeIdx >= 0 ? String(raw[activeIdx] ?? '').trim() : 'Sim';

    if (!fullName && !registration && !email && !pin) continue;

    parsedRows.push({
      rowNumber: i + 1,
      fullName,
      registration,
      email,
      roleTitle,
      roleRaw,
      shiftRaw,
      pin,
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
