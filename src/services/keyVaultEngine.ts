import {
  ANONYMIZED_PLACEHOLDER,
  DEFAULT_LGPD_RETENTION_DAYS,
  LGPD_POLICY_VERSION,
} from './lgpdPolicy';
import type {
  AuditActionType,
  AuditLogEntry,
  AuthorizedKeyPerson,
  BookingValidationResult,
  BuildingStructureConfig,
  CabinetId,
  FloorName,
  KeyReservation,
  KeyVaultState,
  LossReplacementRecord,
  NotificationServersConfig,
  OperatorAccessRole,
  OperatorShift,
  OperatorUser,
  OperatorWorkSchedule,
  PhysicalOrgTrainingAck,
  RequesterInfo,
  ReservationFormConfig,
  RestrictedAccessMode,
  ReturnCourierInfo,
  SuggestedTimeSlot,
  TechnicianProfile,
  ThemePalette,
  VaultKey,
} from '../types/keyVault';
import {
  buildDefaultScheduleFromLegacyShift,
  formatScheduleSummary,
  getTodayLocalDateKey,
  sanitizeWorkSchedule,
  validateWorkSchedule,
} from './workSchedule';
import {
  formatBrazilianPhone,
  generateOperatorPassword,
  validateCompanyName,
  validateDepartment,
  validateEmail,
  validateFullName,
  validateKeyCode,
  validateNotificationServersConfig,
  validateOccurrenceReason,
  validateOperatorPassword,
  validatePhone,
  validateRegistration,
  validateRequesterInfo,
  validateRfidTag,
  validateRoomName,
} from './fieldValidation';
import { isGarageFloor, isPlazaFloor } from './floorIdentity';
import { DEFAULT_THEME_PALETTE } from './themePalette';
import { isVacantRoomValue, type ImportableKeyRow } from './excelKeys';
import { formatProperCase, type ImportableOperatorRow } from './excelOperators';
import type { ImportableTechnicianRow } from './excelTechnicians';

export const RESERVATION_AUTO_EXPIRE_MINUTES = 60;
export const PHYSICAL_ORG_TRAINING_VERSION = '2026.1';

export const DEFAULT_RESERVATION_FORM_CONFIG: ReservationFormConfig = {
  showTeams: true,
  showPhone: true,
  showDepartment: true,
  showRegistration: true,
};

export const DEFAULT_TECHNICIANS: TechnicianProfile[] = [
  {
    id: 'tech-elec',
    fullName: 'Marcos Vinícius Lima',
    registration: 'TEC-3104',
    roleTitle: 'Manutenção Elétrica',
    active: true,
    createdAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'tech-hvac',
    fullName: 'Renato Oliveira Costa',
    registration: 'TEC-3118',
    roleTitle: 'Manutenção Predial / HVAC',
    active: true,
    createdAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'tech-infra',
    fullName: 'Juliana Ferreira Alves',
    registration: 'TEC-3142',
    roleTitle: 'TI & Infraestrutura',
    active: true,
    createdAt: '2026-01-10T08:00:00.000Z',
  },
];

export const DEFAULT_NOTIFICATION_SERVERS_CONFIG: NotificationServersConfig = {
  smtp: {
    enabled: false,
    host: '',
    port: 587,
    security: 'starttls',
    username: '',
    fromName: 'ClaviTech · Controle de Chaves',
    fromEmail: '',
    subjectTemplate: 'Aviso de Atraso: Devolução da Chave {chave} ({sala})',
    hasPassword: false,
  },
  whatsapp: {
    enabled: false,
    provider: 'meta-cloud',
    endpointUrl: '',
    instanceOrPhoneId: '',
    hasToken: false,
  },
  webhook: {
    enabled: false,
    endpointUrl: '',
    httpMethod: 'POST',
    authHeaderName: 'Authorization',
    hasAuthToken: false,
  },
  sms: {
    enabled: false,
    provider: 'twilio',
    endpointUrl: '',
    senderId: 'ClaviTech',
    hasApiKey: false,
  },
  policy: {
    autoSendOnOverdue: false,
    repeatIntervalMinutes: 60,
    maxAutoCharges: 3,
    messageTemplate:
      'Olá, {nome}. Consta em nosso sistema o atraso de {atraso} na devolução da chave {chave} ({sala} · {andar}), cujo prazo encerrou às {prazo}. Por favor, devolva a chave ao claviculário imediatamente.',
  },
};

export const DEFAULT_STRUCTURE_CONFIG: BuildingStructureConfig = {
  floorCount: 26,
  includeGroundFloor: true,
  garageEnabled: true,
  garageFloorCount: 6,
  garageTopIsPlaza: true,
  garagePlazaLabel: 'Praça',
  cabinetCount: 3,
  slotsPerCabinet: 100,
};

export function buildFloorList(floorCount: number, includeGroundFloor: boolean): FloorName[] {
  const safeCount = Math.max(1, Math.min(50, Math.round(floorCount)));
  const floors: FloorName[] = [];
  if (includeGroundFloor) {
    floors.push('Térreo');
    for (let i = 1; i < safeCount; i++) {
      floors.push(`${i}º Andar`);
    }
  } else {
    for (let i = 1; i <= safeCount; i++) {
      floors.push(`${i}º Andar`);
    }
  }
  return floors;
}

export function buildGarageFloorList(
  garageEnabled: boolean,
  garageFloorCount: number,
  garageTopIsPlaza: boolean,
  garagePlazaLabel: string,
): FloorName[] {
  if (!garageEnabled) return [];
  const safeCount = Math.max(1, Math.min(20, Math.round(garageFloorCount)));
  const floors: FloorName[] = [];
  const cleanPlazaLabel = garagePlazaLabel.trim() || 'Praça';

  for (let i = 1; i <= safeCount; i++) {
    if (garageTopIsPlaza && i === safeCount) {
      floors.push(`Garagem — ${i}º Pav. (${cleanPlazaLabel})`);
    } else {
      floors.push(`Garagem — ${i}º Pav.`);
    }
  }
  return floors;
}

export function buildBuildingFloors(config: BuildingStructureConfig): {
  sedeFloors: FloorName[];
  garageFloors: FloorName[];
  allFloors: FloorName[];
} {
  const sedeFloors = buildFloorList(config.floorCount, config.includeGroundFloor);
  const garageFloors = buildGarageFloorList(
    config.garageEnabled ?? true,
    config.garageFloorCount ?? 6,
    config.garageTopIsPlaza ?? true,
    config.garagePlazaLabel ?? 'Praça',
  );
  return {
    sedeFloors,
    garageFloors,
    allFloors: [...sedeFloors, ...garageFloors],
  };
}

export function buildCabinetIds(cabinetCount: number): CabinetId[] {
  const safeCount = Math.max(1, Math.min(10, Math.round(cabinetCount)));
  return Array.from({ length: safeCount }, (_, i) => String.fromCharCode(65 + i));
}

export function getSlotsForCabinet(
  config: BuildingStructureConfig,
  cabinetId: CabinetId,
): number {
  const custom = config.cabinetSlots?.[cabinetId];
  const raw = typeof custom === 'number' && Number.isFinite(custom) ? custom : config.slotsPerCabinet;
  return Math.max(1, Math.min(500, Math.round(raw || 100)));
}

export function getTotalCapacity(config: BuildingStructureConfig): number {
  return buildCabinetIds(config.cabinetCount).reduce(
    (sum, id) => sum + getSlotsForCabinet(config, id),
    0,
  );
}

export function buildCabinetMetaList(
  config: BuildingStructureConfig,
  keys: VaultKey[],
): {
  id: CabinetId;
  label: string;
  range: string;
  startSlot: number;
  endSlot: number;
}[] {
  const ids = buildCabinetIds(config.cabinetCount);
  let cursor = 1;
  return ids.map((id) => {
    const cabSize = getSlotsForCabinet(config, id);
    const cabKeys = keys.filter((k) => k.cabinet === id);
    const startSlot = cursor;
    const configuredEnd = cursor + cabSize - 1;
    cursor = configuredEnd + 1;
    const maxKeySlot = cabKeys.length > 0 ? Math.max(...cabKeys.map((k) => k.slot)) : 0;
    const minKeySlot = cabKeys.length > 0 ? Math.min(...cabKeys.map((k) => k.slot)) : startSlot;
    const effectiveStart = Math.min(startSlot, minKeySlot);
    const endSlot = Math.max(configuredEnd, maxKeySlot);
    return {
      id,
      label: `Gabinete ${id}`,
      range: `${formatSlot(effectiveStart)}–${formatSlot(endSlot)}`,
      startSlot: effectiveStart,
      endSlot,
    };
  });
}

export const FLOORS: FloorName[] = buildBuildingFloors(DEFAULT_STRUCTURE_CONFIG).allFloors;

const STORAGE_KEY = 'keyvault_localiza_enterprise_v1';

const ROOM_TEMPLATES: { prefix: string; sector: string }[] = [
  { prefix: 'Sala de Reunião', sector: 'Corporativo' },
  { prefix: 'Sala Executiva', sector: 'Diretoria' },
  { prefix: 'Central Técnica', sector: 'Engenharia & Manutenção' },
  { prefix: 'Data Center / Rack', sector: 'Infraestrutura TI' },
  { prefix: 'Arquivo Documental', sector: 'Jurídico & Compliance' },
  { prefix: 'Estação Operacional', sector: 'Operações de Frota' },
  { prefix: 'Sala de Treinamento', sector: 'Universidade Corporativa' },
  { prefix: 'Laboratório Digital', sector: 'Produto & Inovação' },
  { prefix: 'Almoxarifado Seguro', sector: 'Suprimentos' },
  { prefix: 'Auditório Modular', sector: 'Eventos & Comunicação' },
  { prefix: 'Cabine de Controle', sector: 'Segurança Patrimonial' },
  { prefix: 'Sala Financeira', sector: 'Controladoria' },
  { prefix: 'Frota Executiva — Veículo', sector: 'Mobilidade Interna' },
  { prefix: 'Subestação Elétrica', sector: 'Facilities' },
  { prefix: 'Cofre de Contratos', sector: 'Gestão de Ativos' },
  { prefix: 'Centro de Atendimento', sector: 'Relacionamento' },
];

const GARAGE_ROOM_TEMPLATES: { prefix: string; sector: string }[] = [
  { prefix: 'Cancela e Controle de Acesso', sector: 'Edifício Garagem' },
  { prefix: 'Guarita de Segurança', sector: 'Edifício Garagem · Portaria' },
  { prefix: 'Central CFTV Garagem', sector: 'Segurança Patrimonial' },
  { prefix: 'Estação de Recarga Elétrica (EV)', sector: 'Edifício Garagem · Mobilidade' },
  { prefix: 'Casa de Bombas e Hidrantes', sector: 'Facilities · Garagem' },
  { prefix: 'Hall de Elevadores Garagem', sector: 'Edifício Garagem' },
  { prefix: 'Depósito de Manutenção Viária', sector: 'Manutenção · Garagem' },
  { prefix: 'Sala Apoio Frota', sector: 'Operações de Frota' },
];

const PLAZA_ROOM_TEMPLATES: { prefix: string; sector: string }[] = [
  { prefix: 'Lanchonete Central — Quiosque', sector: 'Praça · Lanchonetes' },
  { prefix: 'Cafeteria e Lanchonete Jardim', sector: 'Praça · Lanchonetes' },
  { prefix: 'Área de Eventos — Palco Principal', sector: 'Praça · Áreas de Eventos' },
  { prefix: 'Salão Modular de Eventos', sector: 'Praça · Áreas de Eventos' },
  { prefix: 'Casa de Paisagismo e Jardins', sector: 'Praça · Jardins' },
  { prefix: 'Depósito de Irrigação e Jardins', sector: 'Praça · Jardins' },
  { prefix: 'Apoio Gastronômico Praça', sector: 'Praça · Lanchonetes' },
  { prefix: 'Camarim e Som — Eventos', sector: 'Praça · Áreas de Eventos' },
];

export function formatSlot(slot: number): string {
  return String(slot).padStart(3, '0');
}

export function getCabinetBySlot(
  slot: number,
  slotsPerCabinetOrConfig: number | BuildingStructureConfig = 100,
): CabinetId {
  if (typeof slotsPerCabinetOrConfig === 'object' && slotsPerCabinetOrConfig !== null) {
    const ids = buildCabinetIds(slotsPerCabinetOrConfig.cabinetCount);
    let cursor = 1;
    for (const id of ids) {
      const size = getSlotsForCabinet(slotsPerCabinetOrConfig, id);
      const end = cursor + size - 1;
      if (slot <= end) return id;
      cursor = end + 1;
    }
    return ids[ids.length - 1] ?? 'A';
  }
  const safePerCab = Math.max(1, slotsPerCabinetOrConfig);
  const idx = Math.max(0, Math.min(25, Math.floor((slot - 1) / safePerCab)));
  return String.fromCharCode(65 + idx);
}

function getFloorBySlot(slot: number, totalSlots: number = 260, floors: FloorName[] = FLOORS): FloorName {
  const index = Math.min(floors.length - 1, Math.floor(((slot - 1) / Math.max(1, totalSlots)) * floors.length));
  return floors[index];
}

function getTemplateForFloor(
  slot: number,
  floor: FloorName,
  floors: FloorName[],
): { name: string; sector: string } {
  const floorIndex = Math.max(0, floors.indexOf(floor));
  if (isGarageFloor(floor) && isPlazaFloor(floor)) {
    const template = PLAZA_ROOM_TEMPLATES[(slot - 1) % PLAZA_ROOM_TEMPLATES.length];
    const unitNum = String(((slot - 1) % 8) + 1).padStart(2, '0');
    return {
      name: `${template.prefix} ${unitNum}`,
      sector: template.sector,
    };
  }
  if (isGarageFloor(floor)) {
    const template = GARAGE_ROOM_TEMPLATES[(slot - 1) % GARAGE_ROOM_TEMPLATES.length];
    const levelMatch = floor.match(/\d+/);
    const levelNum = levelMatch ? levelMatch[0].padStart(2, '0') : '01';
    const unitNum = String(((slot - 1) % 12) + 1).padStart(2, '0');
    return {
      name: `${template.prefix} G${levelNum}-${unitNum}`,
      sector: template.sector,
    };
  }

  const template = ROOM_TEMPLATES[(slot - 1) % ROOM_TEMPLATES.length];
  const roomNum = `${floor === 'Térreo' ? '00' : String(floorIndex + (floors[0] === 'Térreo' ? 0 : 1)).padStart(2, '0')}${String(((slot - 1) % 16) + 1).padStart(2, '0')}`;
  return {
    name: `${template.prefix} ${roomNum}`,
    sector: template.sector,
  };
}

function isDefaultCriticalRoom(roomName: string): boolean {
  return /Data Center|Subestação Elétrica|Cofre de Contratos|Cabine de Controle/i.test(roomName);
}

export function normalizeBundleKeys(rawItems?: string[]): string[] | undefined {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return undefined;
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawItems) {
    const clean = String(item ?? '').trim().replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(clean);
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

export function parseBundleKeysInput(rawText?: string): string[] | undefined {
  if (!rawText) return undefined;
  return normalizeBundleKeys(rawText.split(/[;\n,]+/));
}

function getDefaultBundleKeys(roomName: string): string[] | undefined {
  if (/Subestação Elétrica/i.test(roomName)) {
    return ['QGBT Principal', 'QDC Iluminação', 'QDC Climatização', 'Shaft Elétrico'];
  }
  if (/Central Técnica/i.test(roomName)) {
    return ['Casa de Máquinas HVAC', 'Quadro Automação', 'Shaft Técnico'];
  }
  if (/Casa de Bombas/i.test(roomName)) {
    return ['Bomba Recalque 01', 'Bomba Incêndio', 'Quadro Hidráulico'];
  }
  return undefined;
}

function createKeyForSlot(
  slot: number,
  slotsPerCabinet: number,
  totalSlots: number,
  floors: FloorName[],
): VaultKey {
  const slotFormatted = formatSlot(slot);
  const cabinet = getCabinetBySlot(slot, slotsPerCabinet);
  const floor = getFloorBySlot(slot, totalSlots, floors);
  const { name, sector } = getTemplateForFloor(slot, floor, floors);
  const rfidHex = (0x884000 + slot * 37).toString(16).toUpperCase();

  const isCritical = isDefaultCriticalRoom(name);
  const bundleKeys = getDefaultBundleKeys(name);
  const hasSpareKey = isCritical || slot <= 40 || slot % 3 === 0;
  const drawerNum = String(Math.min(3, Math.max(1, cabinet.charCodeAt(0) - 64))).padStart(2, '0');

  return {
    id: `key-${slotFormatted}`,
    code: `CH-${slotFormatted}`,
    rfidTag: `RF-${rfidHex}`,
    cabinet,
    slot,
    slotFormatted,
    name,
    floor,
    sector,
    status: 'Disponível',
    isCritical,
    hasSpareKey,
    spareKeyStatus: hasSpareKey ? 'No Cofre' : undefined,
    spareVaultLocation: hasSpareKey ? `Cofre · Gaveta ${drawerNum}` : undefined,
    bundleKeys,
  };
}

function generateInitialKeys(): VaultKey[] {
  const keys: VaultKey[] = [];
  for (let slot = 1; slot <= 260; slot++) {
    keys.push(createKeyForSlot(slot, 100, 260, FLOORS));
  }
  return keys;
}

function createInitialState(): KeyVaultState {
  const keys = generateInitialKeys();
  const now = Date.now();
  const iso = (offsetMinutes: number) => new Date(now + offsetMinutes * 60_000).toISOString();

  const todayKey = getTodayLocalDateKey();
  const op1Schedule: OperatorWorkSchedule = {
    type: '5x2',
    presetLabel: '5x2 Comercial',
    startTime: '08:00',
    endTime: '17:24',
    breakStartTime: '12:00',
    breakEndTime: '13:00',
    weeklyDays: [1, 2, 3, 4, 5],
    toleranceBeforeMinutes: 15,
    toleranceAfterMinutes: 15,
    restrictAccessOutsideSchedule: false,
  };
  const op2Schedule: OperatorWorkSchedule = {
    type: '12x36',
    presetLabel: '12x36 Diurno',
    startTime: '07:00',
    endTime: '19:00',
    breakStartTime: '12:00',
    breakEndTime: '13:00',
    workDaysCount: 1,
    offDaysCount: 1,
    anchorDate: todayKey,
    toleranceBeforeMinutes: 15,
    toleranceAfterMinutes: 15,
    restrictAccessOutsideSchedule: false,
  };
  const op3Schedule: OperatorWorkSchedule = {
    type: '6x1',
    presetLabel: '6x1 Tarde',
    startTime: '14:00',
    endTime: '22:00',
    breakStartTime: '18:00',
    breakEndTime: '18:30',
    weeklyDays: [1, 2, 3, 4, 5, 6],
    toleranceBeforeMinutes: 15,
    toleranceAfterMinutes: 15,
    restrictAccessOutsideSchedule: false,
  };
  const op4Schedule: OperatorWorkSchedule = {
    type: '12x36',
    presetLabel: '12x36 Noturno',
    startTime: '19:00',
    endTime: '07:00',
    breakStartTime: '00:00',
    breakEndTime: '01:00',
    workDaysCount: 1,
    offDaysCount: 1,
    anchorDate: todayKey,
    toleranceBeforeMinutes: 15,
    toleranceAfterMinutes: 15,
    restrictAccessOutsideSchedule: false,
  };

  const operators: OperatorUser[] = [
    {
      id: 'op-1',
      fullName: 'Camila Ferreira Duarte',
      registration: 'OP-1042',
      email: 'camila.duarte@empresa.com.br',
      shift: formatScheduleSummary(op1Schedule),
      workSchedule: op1Schedule,
      role: 'Administrador',
      pin: '9042',
      active: true,
      createdAt: iso(-60 * 24 * 45),
    },
    {
      id: 'op-2',
      fullName: 'Lucas Henrique Barbosa',
      registration: 'OP-2087',
      email: 'lucas.barbosa@empresa.com.br',
      shift: formatScheduleSummary(op2Schedule),
      workSchedule: op2Schedule,
      role: 'Operador',
      pin: '3318',
      active: true,
      createdAt: iso(-60 * 24 * 30),
    },
    {
      id: 'op-3',
      fullName: 'Mariana Costa Ribeiro',
      registration: 'OP-3114',
      email: 'mariana.ribeiro@empresa.com.br',
      shift: formatScheduleSummary(op3Schedule),
      workSchedule: op3Schedule,
      role: 'Operador',
      pin: '7751',
      active: true,
      createdAt: iso(-60 * 24 * 18),
    },
    {
      id: 'op-4',
      fullName: 'Eduardo Alves Nogueira',
      registration: 'OP-4009',
      email: 'eduardo.nogueira@empresa.com.br',
      shift: formatScheduleSummary(op4Schedule),
      workSchedule: op4Schedule,
      role: 'Operador',
      pin: '5190',
      active: true,
      createdAt: iso(-60 * 24 * 12),
    },
  ];

  const seedCheckouts: {
    slotIdx: number;
    status: 'Aprovada' | 'Em Uso';
    pin: string;
    pickupOffset: number;
    dueOffset: number;
    requester: RequesterInfo;
  }[] = [
    {
      slotIdx: 3,
      status: 'Aprovada',
      pin: '482910',
      pickupOffset: 15,
      dueOffset: 195,
      requester: {
        fullName: 'Fernanda Oliveira Santos',
        registration: 'MAT-78210',
        department: 'Infraestrutura TI',
        email: 'fernanda.santos@empresa.com.br',
        phone: '(31) 99712-4401',
      },
    },
    {
      slotIdx: 18,
      status: 'Aprovada',
      pin: '619304',
      pickupOffset: 30,
      dueOffset: 240,
      requester: {
        fullName: 'Thiago Augusto Moreira',
        registration: 'MAT-65409',
        department: 'Engenharia & Manutenção',
        email: 'thiago.moreira@empresa.com.br',
        phone: '(31) 99844-1098',
      },
    },
    {
      slotIdx: 112,
      status: 'Aprovada',
      pin: '750182',
      pickupOffset: 10,
      dueOffset: 150,
      requester: {
        fullName: 'Juliana Prado Teixeira',
        registration: 'MAT-81904',
        department: 'Jurídico & Compliance',
        email: 'juliana.teixeira@empresa.com.br',
        phone: '(31) 99601-8832',
      },
    },
    {
      slotIdx: 214,
      status: 'Aprovada',
      pin: '204855',
      pickupOffset: 45,
      dueOffset: 300,
      requester: {
        fullName: 'Bruno César Carvalho',
        registration: 'MAT-54120',
        department: 'Diretoria Executiva',
        email: 'bruno.carvalho@empresa.com.br',
        phone: '(31) 99923-7740',
      },
    },
    {
      slotIdx: 7,
      status: 'Em Uso',
      pin: '318492',
      pickupOffset: -90,
      dueOffset: 90,
      requester: {
        fullName: 'Rafael Mendes Vasconcelos',
        registration: 'MAT-44812',
        department: 'Operações de Frota',
        email: 'rafael.vasconcelos@empresa.com.br',
        phone: '(31) 99842-1190',
      },
    },
    {
      slotIdx: 54,
      status: 'Em Uso',
      pin: '842019',
      pickupOffset: -45,
      dueOffset: 135,
      requester: {
        fullName: 'Beatriz Lima Alencar',
        registration: 'MAT-90315',
        department: 'Facilities',
        email: 'beatriz.alencar@empresa.com.br',
        phone: '(31) 99511-3044',
      },
    },
    {
      slotIdx: 139,
      status: 'Em Uso',
      pin: '991240',
      pickupOffset: -120,
      dueOffset: 60,
      requester: {
        fullName: 'Gustavo Henrique Pires',
        registration: 'MAT-39201',
        department: 'Infraestrutura TI',
        email: 'gustavo.pires@empresa.com.br',
        phone: '(31) 99402-6619',
      },
    },
    {
      slotIdx: 229,
      status: 'Em Uso',
      pin: '537104',
      pickupOffset: -60,
      dueOffset: 180,
      requester: {
        fullName: 'Patrícia Gomes Martins',
        registration: 'MAT-71048',
        department: 'Controladoria',
        email: 'patricia.martins@empresa.com.br',
        phone: '(31) 99730-5521',
      },
    },
  ];

  const reservations: KeyReservation[] = [];
  const auditLogs: AuditLogEntry[] = [];

  seedCheckouts.forEach((item, idx) => {
    const key = keys[item.slotIdx];
    key.status = item.status === 'Aprovada' ? 'Reservada' : 'Em Uso';

    const res: KeyReservation = {
      id: `res-seed-${idx + 1}`,
      keyId: key.id,
      pin: item.pin,
      requester: item.requester,
      pickupAt: iso(item.pickupOffset),
      dueAt: iso(item.dueOffset),
      actualPickupAt: item.status === 'Em Uso' ? iso(item.pickupOffset) : undefined,
      status: item.status,
      chargeCount: 0,
      createdAt: iso(item.pickupOffset - 60),
    };
    reservations.push(res);

    auditLogs.push({
      id: `aud-seed-${idx + 1}`,
      timestamp: iso(item.pickupOffset),
      action: item.status === 'Aprovada' ? 'RESERVA' : 'LIBERAÇÃO',
      keyCode: key.code,
      slotFormatted: key.slotFormatted,
      actorName: item.status === 'Aprovada' ? 'Autoatendimento' : 'Lucas Henrique Barbosa (OP-2087)',
      requesterName: `${item.requester.fullName} (${item.requester.registration})`,
      details:
        item.status === 'Aprovada'
          ? `Reserva aprovada automaticamente para ${key.floor} · ${key.name} (PIN ${item.pin}).`
          : `Chave liberada no Gabinete ${key.cabinet} · Slot ${key.slotFormatted}.`,
    });
  });

  const lossHistory: LossReplacementRecord[] = [];

  return {
    keys,
    reservations,
    lossHistory,
    operators,
    auditLogs,
    highlightedSlotId: null,
    overdueToleranceMinutes: 15,
    companyLogo: null,
    companyName: '',
    showCompanyName: false,
    themePalette: DEFAULT_THEME_PALETTE,
    logoExtractedColors: [],
    structureConfig: DEFAULT_STRUCTURE_CONFIG,
    requireQrCodeForMovement: true,
    operatorCanAccessDashboard: false,
    operatorCanAccessRequester: false,
    notificationServers: DEFAULT_NOTIFICATION_SERVERS_CONFIG,
    physicalTrainingAcks: [],
    lgpdSettings: {
      retentionDays: DEFAULT_LGPD_RETENTION_DAYS,
      policyVersion: LGPD_POLICY_VERSION,
    },
    reservationFormConfig: DEFAULT_RESERVATION_FORM_CONFIG,
    technicians: DEFAULT_TECHNICIANS,
  };
}

type Listener = (state: KeyVaultState) => void;

function isSafeRasterDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=]+$/i.test(value.trim());
}

function generateSecureSixDigitPin(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

class KeyVaultEngine {
  private state: KeyVaultState;
  private listeners = new Set<Listener>();
  private remoteSyncTimer: number | null = null;
  private remoteSyncEnabled = false;
  private isHydratingRemote = false;
  private isPushingRemote = false;
  private broadcastChannel: BroadcastChannel | null = null;

  constructor() {
    this.state = this.loadState();
    this.syncOverdueStatuses();
    if (typeof window !== 'undefined') {
      void this.bootstrapFromServer();
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          this.broadcastChannel = new BroadcastChannel('clavitech_vault_sync');
          this.broadcastChannel.onmessage = (event) => {
            const incoming = event.data?.state as KeyVaultState | undefined;
            if (!incoming || !Array.isArray(incoming.keys) || !Array.isArray(incoming.reservations)) {
              return;
            }
            this.isHydratingRemote = true;
            try {
              this.state = {
                ...this.state,
                ...incoming,
              };
              this.syncOverdueStatuses();
              this.persist();
              const snapshot = this.getState();
              this.listeners.forEach((fn) => fn(snapshot));
            } finally {
              this.isHydratingRemote = false;
            }
          };
        } catch {
          this.broadcastChannel = null;
        }
      }
      window.addEventListener('storage', (event) => {
        if (event.key !== STORAGE_KEY || !event.newValue) return;
        try {
          const incoming = JSON.parse(event.newValue) as KeyVaultState;
          if (!incoming || !Array.isArray(incoming.keys) || !Array.isArray(incoming.reservations)) {
            return;
          }
          this.isHydratingRemote = true;
          this.state = {
            ...this.state,
            ...incoming,
          };
          this.syncOverdueStatuses();
          const snapshot = this.getState();
          this.listeners.forEach((fn) => fn(snapshot));
        } catch {
          // Ignore malformed storage payload
        } finally {
          this.isHydratingRemote = false;
        }
      });

      window.setInterval(() => {
        void this.refreshFromServerIfIdle();
      }, 4000);

      window.addEventListener('focus', () => {
        void this.refreshFromServerIfIdle();
      });
    }
  }

  private async refreshFromServerIfIdle(): Promise<void> {
    if (
      this.remoteSyncTimer !== null ||
      this.isHydratingRemote ||
      this.isPushingRemote ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      return;
    }
    try {
      const response = await fetch('/api/vault/state', { method: 'GET' });
      if (!response.ok) return;
      const data = (await response.json()) as {
        ok?: boolean;
        configured?: boolean;
        hasData?: boolean;
        state?: Partial<KeyVaultState> | null;
      };
      if (!data.ok || !data.configured) return;
      this.remoteSyncEnabled = true;
      if (!data.hasData || !data.state) return;

      const nextReservations = Array.isArray(data.state.reservations)
        ? data.state.reservations
        : this.state.reservations;
      const nextKeys = Array.isArray(data.state.keys) ? data.state.keys : this.state.keys;
      const nextOperators = Array.isArray(data.state.operators)
        ? data.state.operators
        : this.state.operators;

      const changed =
        JSON.stringify(nextReservations) !== JSON.stringify(this.state.reservations) ||
        JSON.stringify(nextKeys) !== JSON.stringify(this.state.keys) ||
        JSON.stringify(nextOperators) !== JSON.stringify(this.state.operators);

      if (!changed) return;

      this.isHydratingRemote = true;
      this.state = {
        ...this.state,
        ...data.state,
        keys: nextKeys,
        reservations: nextReservations,
        operators: Array.isArray(data.state.operators)
          ? data.state.operators
          : this.state.operators,
        auditLogs: Array.isArray(data.state.auditLogs)
          ? data.state.auditLogs
          : this.state.auditLogs,
        lossHistory: Array.isArray(data.state.lossHistory)
          ? data.state.lossHistory
          : this.state.lossHistory,
      };
      this.syncOverdueStatuses();
      this.persist();
      const snapshot = this.getState();
      this.listeners.forEach((fn) => fn(snapshot));
      this.isHydratingRemote = false;
    } catch {
      this.isHydratingRemote = false;
    }
  }

  private async bootstrapFromServer(): Promise<void> {
    try {
      const response = await fetch('/api/vault/state', { method: 'GET' });
      if (!response.ok) return;
      const data = (await response.json()) as {
        ok?: boolean;
        configured?: boolean;
        hasData?: boolean;
        state?: Partial<KeyVaultState> | null;
      };

      if (!data.ok || !data.configured) return;
      this.remoteSyncEnabled = true;

      if (data.hasData && data.state) {
        this.isHydratingRemote = true;
        this.state = {
          ...this.state,
          ...data.state,
          keys: Array.isArray(data.state.keys) ? data.state.keys : this.state.keys,
          operators: Array.isArray(data.state.operators)
            ? data.state.operators
            : this.state.operators,
          reservations: Array.isArray(data.state.reservations)
            ? data.state.reservations
            : this.state.reservations,
          auditLogs: Array.isArray(data.state.auditLogs)
            ? data.state.auditLogs
            : this.state.auditLogs,
          lossHistory: Array.isArray(data.state.lossHistory)
            ? data.state.lossHistory
            : this.state.lossHistory,
          physicalTrainingAcks: Array.isArray(data.state.physicalTrainingAcks)
            ? data.state.physicalTrainingAcks
            : this.state.physicalTrainingAcks,
        };
        this.syncOverdueStatuses();
        this.persist();
        const snapshot = this.getState();
        this.listeners.forEach((fn) => fn(snapshot));
        this.isHydratingRemote = false;
      } else {
        await this.pushStateToServer(this.state);
      }
    } catch {
      // Offline or server unavailable; continue using localStorage cache
    } finally {
      this.isHydratingRemote = false;
    }
  }

  private async pushStateToServer(snapshot: KeyVaultState): Promise<void> {
    this.isPushingRemote = true;
    try {
      await fetch('/api/vault/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: snapshot }),
      });
    } catch {
      // Offline fallback preserved in localStorage
    } finally {
      this.isPushingRemote = false;
    }
  }

  private scheduleRemoteSync(): void {
    if (typeof window === 'undefined' || !this.remoteSyncEnabled || this.isHydratingRemote) {
      return;
    }
    if (this.remoteSyncTimer !== null) {
      window.clearTimeout(this.remoteSyncTimer);
    }
    this.remoteSyncTimer = window.setTimeout(() => {
      this.remoteSyncTimer = null;
      void this.pushStateToServer(this.state);
    }, 350);
  }

  private loadState(): KeyVaultState {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as KeyVaultState;
          if (parsed && Array.isArray(parsed.keys) && Array.isArray(parsed.operators)) {
            const rawStruct = parsed.structureConfig as Partial<BuildingStructureConfig> | undefined;
            const needsGarageMigration =
              !rawStruct || typeof rawStruct.garageFloorCount !== 'number';

            const rawPlazaLabel =
              rawStruct?.garagePlazaLabel === 'Praça · Jardins e Eventos'
                ? 'Praça'
                : rawStruct?.garagePlazaLabel;
            const needsPlazaMigration =
              rawStruct?.garagePlazaLabel === 'Praça · Jardins e Eventos' ||
              parsed.keys.some((k) => k.floor.includes('Praça · Jardins e Eventos'));

            const structureConfig: BuildingStructureConfig = needsGarageMigration
              ? {
                  ...DEFAULT_STRUCTURE_CONFIG,
                  cabinetCount: rawStruct?.cabinetCount ?? DEFAULT_STRUCTURE_CONFIG.cabinetCount,
                  slotsPerCabinet:
                    rawStruct?.slotsPerCabinet ?? DEFAULT_STRUCTURE_CONFIG.slotsPerCabinet,
                }
              : {
                  floorCount: rawStruct.floorCount ?? DEFAULT_STRUCTURE_CONFIG.floorCount,
                  includeGroundFloor:
                    rawStruct.includeGroundFloor ?? DEFAULT_STRUCTURE_CONFIG.includeGroundFloor,
                  garageEnabled: rawStruct.garageEnabled ?? DEFAULT_STRUCTURE_CONFIG.garageEnabled,
                  garageFloorCount:
                    rawStruct.garageFloorCount ?? DEFAULT_STRUCTURE_CONFIG.garageFloorCount,
                  garageTopIsPlaza:
                    rawStruct.garageTopIsPlaza ?? DEFAULT_STRUCTURE_CONFIG.garageTopIsPlaza,
                  garagePlazaLabel: rawPlazaLabel ?? DEFAULT_STRUCTURE_CONFIG.garagePlazaLabel,
                  cabinetCount: rawStruct.cabinetCount ?? DEFAULT_STRUCTURE_CONFIG.cabinetCount,
                  slotsPerCabinet:
                    rawStruct.slotsPerCabinet ?? DEFAULT_STRUCTURE_CONFIG.slotsPerCabinet,
                };

            let hydratedKeys = parsed.keys;
            if (needsGarageMigration) {
              const { allFloors } = buildBuildingFloors(structureConfig);
              const total = Math.max(1, parsed.keys.length);
              hydratedKeys = parsed.keys.map((k) => {
                const mappedFloor = getFloorBySlot(k.slot, total, allFloors);
                const template = getTemplateForFloor(k.slot, mappedFloor, allFloors);
                return {
                  ...k,
                  floor: mappedFloor,
                  name: isGarageFloor(mappedFloor) ? template.name : k.name,
                  sector: isGarageFloor(mappedFloor) ? template.sector : k.sector,
                };
              });
            } else if (needsPlazaMigration) {
              hydratedKeys = parsed.keys.map((k) =>
                k.floor.includes('Praça · Jardins e Eventos')
                  ? { ...k, floor: k.floor.replace('Praça · Jardins e Eventos', 'Praça') }
                  : k,
              );
            }

            const needsCriticalMigration = !hydratedKeys.some(
              (k) => typeof k.isCritical === 'boolean',
            );
            if (needsCriticalMigration) {
              hydratedKeys = hydratedKeys.map((k) => ({
                ...k,
                isCritical: isDefaultCriticalRoom(k.name),
              }));
            }

            const defaultInitial = createInitialState();
            const rawOperators =
              Array.isArray(parsed.operators) &&
              parsed.operators.some((o) => o.role === 'Administrador' && o.active)
                ? parsed.operators
                : defaultInitial.operators;

            const safeOperators: OperatorUser[] = rawOperators.map((op) => {
              const ws = op.workSchedule
                ? sanitizeWorkSchedule(op.workSchedule)
                : buildDefaultScheduleFromLegacyShift(op.shift);
              return {
                ...op,
                workSchedule: ws,
                shift: op.workSchedule ? formatScheduleSummary(ws, op.shift) : op.shift || formatScheduleSummary(ws),
              };
            });

            const hydratedState: KeyVaultState = {
              ...parsed,
              keys: hydratedKeys,
              reservations: Array.isArray(parsed.reservations) ? parsed.reservations : [],
              lossHistory: Array.isArray(parsed.lossHistory) ? parsed.lossHistory : [],
              operators: safeOperators,
              auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
              overdueToleranceMinutes:
                typeof parsed.overdueToleranceMinutes === 'number'
                  ? Math.max(0, Math.min(43200, parsed.overdueToleranceMinutes))
                  : 15,
              companyLogo: isSafeRasterDataUrl(parsed.companyLogo) ? parsed.companyLogo : null,
              companyName: typeof parsed.companyName === 'string' ? parsed.companyName : '',
              showCompanyName: Boolean(parsed.showCompanyName),
              themePalette: parsed.themePalette ?? DEFAULT_THEME_PALETTE,
              logoExtractedColors: Array.isArray(parsed.logoExtractedColors)
                ? parsed.logoExtractedColors
                : [],
              structureConfig,
              requireQrCodeForMovement: parsed.requireQrCodeForMovement ?? true,
              operatorCanAccessDashboard: Boolean(parsed.operatorCanAccessDashboard),
              operatorCanAccessRequester: Boolean(parsed.operatorCanAccessRequester),
              notificationServers: sanitizeNotificationServersConfig(parsed.notificationServers),
              physicalTrainingAcks: Array.isArray(parsed.physicalTrainingAcks)
                ? parsed.physicalTrainingAcks.filter(
                    (a): a is PhysicalOrgTrainingAck =>
                      Boolean(a && typeof a.operatorId === 'string' && typeof a.acknowledgedAt === 'string'),
                  )
                : [],
            };

            if (needsGarageMigration || needsPlazaMigration) {
              try {
                window.localStorage.setItem(STORAGE_KEY, JSON.stringify(hydratedState));
              } catch {
                // Ignore quota failures
              }
            }

            return hydratedState;
          }
        }
      } catch {
        // Fallback
      }
    }
    return createInitialState();
  }

  private persist(): void {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore quota failures
      }
    }
  }

  private notify(): void {
    this.persist();
    this.scheduleRemoteSync();
    const snapshot = this.getState();
    if (!this.isHydratingRemote && this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage({ state: snapshot });
      } catch {
        // Ignore broadcast errors
      }
    }
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): KeyVaultState {
    return this.state;
  }

  public resetDemoData(): void {
    this.state = createInitialState();
    this.notify();
  }

  public setHighlightedSlot(keyId: string | null): void {
    this.state = { ...this.state, highlightedSlotId: keyId };
    this.notify();
  }

  public syncOverdueStatuses(): boolean {
    const now = Date.now();
    let changed = false;
    const newLogs: AuditLogEntry[] = [];

    const expireMs = RESERVATION_AUTO_EXPIRE_MINUTES * 60_000;
    const toleranceMinutes = this.state.overdueToleranceMinutes ?? 15;
    const toleranceMs = toleranceMinutes * 60_000;

    const updatedReservations = this.state.reservations.map((res) => {
      if (
        res.status === 'Aprovada' &&
        new Date(res.pickupAt).getTime() + expireMs < now
      ) {
        changed = true;
        const key = this.state.keys.find((k) => k.id === res.keyId);
        if (key) {
          newLogs.push({
            id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: new Date().toISOString(),
            action: 'CANCELAMENTO',
            keyCode: key.code,
            slotFormatted: key.slotFormatted,
            actorName: `Expiração Automática (${RESERVATION_AUTO_EXPIRE_MINUTES} min)`,
            requesterName: `${res.requester.fullName} (${res.requester.registration})`,
            details: `Reserva cancelada automaticamente após ${RESERVATION_AUTO_EXPIRE_MINUTES} minutos sem retirada (PIN ${res.pin}). Chave ${key.code} liberada no claviculário.`,
          });
        }
        return { ...res, status: 'Cancelada' as const };
      }

      if (res.status === 'Em Uso' && new Date(res.dueAt).getTime() + toleranceMs < now) {
        changed = true;
        const key = this.state.keys.find((k) => k.id === res.keyId);
        if (key) {
          newLogs.push({
            id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: new Date().toISOString(),
            action: 'ATRASO',
            keyCode: key.code,
            slotFormatted: key.slotFormatted,
            actorName: 'Monitoramento Automático',
            requesterName: `${res.requester.fullName} (${res.requester.registration})`,
            details: `Prazo de devolução expirado (com tolerância de ${toleranceMinutes} min) para ${key.name} (${key.floor}).`,
          });
        }
        return { ...res, status: 'Atrasada' as const };
      }
      return res;
    });

    if (!changed) return false;

    const overdueKeyIds = new Set(
      updatedReservations.filter((r) => r.status === 'Atrasada').map((r) => r.keyId),
    );
    const inUseKeyIds = new Set(
      updatedReservations.filter((r) => r.status === 'Em Uso').map((r) => r.keyId),
    );
    const reservedKeyIds = new Set(
      updatedReservations.filter((r) => r.status === 'Aprovada').map((r) => r.keyId),
    );

    const updatedKeys = this.state.keys.map((k) => {
      if (k.status === 'Substituída/Perdida') return k;
      if (overdueKeyIds.has(k.id)) return { ...k, status: 'Atrasada' as const };
      if (inUseKeyIds.has(k.id)) return { ...k, status: 'Em Uso' as const };
      if (reservedKeyIds.has(k.id)) return { ...k, status: 'Reservada' as const };
      if (k.status === 'Reservada') return { ...k, status: 'Disponível' as const };
      return k;
    });

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: updatedReservations,
      auditLogs: [...newLogs, ...this.state.auditLogs],
    };
    this.notify();
    return true;
  }

  private checkCriticalKeyAccess(
    key: VaultKey,
    person: { fullName?: string; registration?: string },
  ): { allowed: boolean; reason?: string } {
    if (!key.isCritical || !key.restrictedAccessMode || key.restrictedAccessMode === 'all') {
      return { allowed: true };
    }

    const normReg = (person.registration ?? '').trim().toUpperCase();
    const normName = (person.fullName ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

    if (key.restrictedAccessMode === 'technicians_only') {
      const techs = (this.state.technicians ?? DEFAULT_TECHNICIANS).filter((t) => t.active);
      const matched = techs.some((t) => {
        const tReg = t.registration.trim().toUpperCase();
        const tName = t.fullName
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/\s+/g, ' ')
          .trim();
        return (normReg && tReg === normReg) || (normName && tName === normName);
      });
      if (!matched) {
        return {
          allowed: false,
          reason: `A chave ${key.code} tem acesso restrito: retirada permitida apenas para técnicos cadastrados.`,
        };
      }
      return { allowed: true };
    }

    if (key.restrictedAccessMode === 'authorized_list') {
      const authorized = key.authorizedPeople ?? [];
      const matched = authorized.some((p) => {
        const pReg = (p.registration ?? '').trim().toUpperCase();
        const pName = p.fullName
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/\s+/g, ' ')
          .trim();
        return (normReg && pReg && pReg === normReg) || (normName && pName && pName === normName);
      });
      if (!matched) {
        return {
          allowed: false,
          reason: `A chave ${key.code} tem acesso restrito: solicitante não consta na lista de pessoas autorizadas para reservar ou retirar esta chave.`,
        };
      }
      return { allowed: true };
    }

    return { allowed: true };
  }

  public requestReservation(params: {
    keyId: string;
    requester: RequesterInfo;
    pickupAt: string;
    dueAt: string;
    lgpdConsentAt?: string;
    lgpdPolicyVersion?: string;
  }): BookingValidationResult {
    const key = this.state.keys.find((k) => k.id === params.keyId);
    if (!key) {
      return { approved: false, reason: 'Chave não localizada no sistema.' };
    }

    const requesterValidation = validateRequesterInfo(
      params.requester,
      this.state.reservationFormConfig,
    );
    if (!requesterValidation.valid) {
      return {
        approved: false,
        key,
        reason: requesterValidation.firstError ?? 'Verifique os dados informados.',
      };
    }

    const accessCheck = this.checkCriticalKeyAccess(key, {
      fullName: params.requester.fullName,
      registration: params.requester.registration,
    });
    if (!accessCheck.allowed) {
      return {
        approved: false,
        restrictedAccessDenied: true,
        key,
        reason: accessCheck.reason ?? 'Solicitante não autorizado para esta chave restrita.',
      };
    }

    const reqStart = new Date(params.pickupAt).getTime();
    const reqEnd = new Date(params.dueAt).getTime();

    if (Number.isNaN(reqStart) || Number.isNaN(reqEnd) || reqEnd <= reqStart) {
      return {
        approved: false,
        key,
        reason: 'A data/hora de devolução deve ser posterior à data/hora de retirada.',
      };
    }

    if (reqStart < Date.now() - 30 * 60_000) {
      return {
        approved: false,
        key,
        reason: 'Não é possível agendar retirada para um horário que já passou.',
      };
    }

    const activeConflicts = this.state.reservations.filter((res) => {
      if (res.keyId !== key.id) return false;
      if (res.status !== 'Aprovada' && res.status !== 'Em Uso' && res.status !== 'Atrasada') {
        return false;
      }
      if (res.status === 'Atrasada') return true;
      const resStart = new Date(res.pickupAt).getTime();
      const resEnd = new Date(res.dueAt).getTime();
      return reqStart < resEnd && reqEnd > resStart;
    });

    const isPhysicallyUnavailable =
      key.status === 'Substituída/Perdida' ||
      key.status === 'Atrasada' ||
      activeConflicts.length > 0;

    if (isPhysicallyUnavailable) {
      const latestConflictEnd = activeConflicts.reduce((max, r) => {
        const end = r.status === 'Atrasada' ? Date.now() + 60 * 60_000 : new Date(r.dueAt).getTime();
        return Math.max(max, end);
      }, Date.now() + 60 * 60_000);

      const baseTime = new Date(latestConflictEnd + 15 * 60_000);
      baseTime.setSeconds(0, 0);

      const durationMs = Math.max(60 * 60_000, Math.min(4 * 60 * 60_000, reqEnd - reqStart));
      const suggestedTimeSlots: SuggestedTimeSlot[] = [0, 120, 240].map((offsetMins) => {
        const s = new Date(baseTime.getTime() + offsetMins * 60_000);
        const e = new Date(s.getTime() + durationMs);
        return {
          pickupAt: toLocalDateTimeInput(s),
          dueAt: toLocalDateTimeInput(e),
          label: `${s.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} – ${e.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} (${s.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})`,
        };
      });

      const sameFloorAlternatives = this.state.keys
        .filter((k) => k.id !== key.id && k.floor === key.floor && k.status === 'Disponível')
        .slice(0, 4);

      const reason =
        key.status === 'Atrasada'
          ? `A chave ${key.code} (${key.name}) está com devolução em atraso no momento.`
          : key.status === 'Substituída/Perdida'
            ? `Esta chave foi substituída por extravio. Selecione uma alternativa disponível.`
            : `A chave ${key.code} já possui reserva ou uso ativo na janela selecionada.`;

      return {
        approved: false,
        key,
        reason,
        conflictUntil: new Date(latestConflictEnd).toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
        suggestedTimeSlots,
        sameFloorAlternatives,
      };
    }

    const normalizedRequester: RequesterInfo = {
      fullName: params.requester.fullName.trim().replace(/\s+/g, ' '),
      registration: params.requester.registration.trim().toUpperCase(),
      department: params.requester.department.trim().replace(/\s+/g, ' '),
      email: params.requester.email.trim().toLowerCase(),
      phone: params.requester.phone.trim() ? formatBrazilianPhone(params.requester.phone) : '',
    };

    const pin = generateSecureSixDigitPin();
    const reservation: KeyReservation = {
      id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      keyId: key.id,
      pin,
      requester: normalizedRequester,
      pickupAt: new Date(params.pickupAt).toISOString(),
      dueAt: new Date(params.dueAt).toISOString(),
      status: 'Aprovada',
      chargeCount: 0,
      lgpdConsentAt: params.lgpdConsentAt ?? new Date().toISOString(),
      lgpdPolicyVersion: params.lgpdPolicyVersion ?? LGPD_POLICY_VERSION,
      createdAt: new Date().toISOString(),
    };

    // Preserve Em Uso / Atrasada status when scheduling a non-overlapping future slot
    const nextKeyStatus = key.status === 'Disponível' ? ('Reservada' as const) : key.status;
    const updatedKeys = this.state.keys.map((k) =>
      k.id === key.id ? { ...k, status: nextKeyStatus } : k,
    );

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'RESERVA',
      keyCode: key.code,
      slotFormatted: key.slotFormatted,
      actorName: 'Aprovação Automática',
      requesterName: `${normalizedRequester.fullName} (${normalizedRequester.registration})`,
      details: `Reserva aprovada automaticamente para ${key.floor} · ${key.name} · Gabinete ${key.cabinet} Slot ${key.slotFormatted} (PIN ${pin}).`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: [reservation, ...this.state.reservations],
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: key.id,
    };
    this.notify();

    return {
      approved: true,
      reservation,
      key: { ...key, status: nextKeyStatus },
    };
  }

  public cancelReservation(reservationId: string, actorName = 'Solicitante'): boolean {
    const res = this.state.reservations.find((r) => r.id === reservationId);
    if (!res || res.status !== 'Aprovada') return false;

    const key = this.state.keys.find((k) => k.id === res.keyId);
    const updatedReservations = this.state.reservations.map((r) =>
      r.id === reservationId ? { ...r, status: 'Cancelada' as const } : r,
    );

    const hasOtherActive = updatedReservations.some(
      (r) =>
        r.keyId === res.keyId &&
        (r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada'),
    );

    const updatedKeys = this.state.keys.map((k) =>
      k.id === res.keyId && !hasOtherActive ? { ...k, status: 'Disponível' as const } : k,
    );

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'CANCELAMENTO',
      keyCode: key?.code ?? res.keyId,
      slotFormatted: key?.slotFormatted ?? '---',
      actorName,
      requesterName: `${res.requester.fullName} (${res.requester.registration})`,
      details: `Agendamento cancelado antes da retirada (PIN ${res.pin}).`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: updatedReservations,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return true;
  }

  public releaseKey(
    reservationId: string,
    pinInput: string,
    operatorName: string,
    options?: {
      verifiedViaQr?: boolean;
      viaQuickBar?: boolean;
      quickBarMethod?: string;
      justification?: string;
      badgeVerified?: boolean;
    },
  ): {
    ok: boolean;
    message: string;
    key?: VaultKey;
    reservation?: KeyReservation;
    requiresJustification?: boolean;
  } {
    const requireQr = this.state.requireQrCodeForMovement ?? true;
    if (requireQr && !options?.verifiedViaQr && !options?.viaQuickBar && !options?.badgeVerified) {
      return {
        ok: false,
        message:
          'A leitura obrigatória do QR Code da chave está ativada. Escaneie o QR Code anexado à chave para confirmar a retirada.',
      };
    }

    const res = this.state.reservations.find((r) => r.id === reservationId);
    if (!res || res.status !== 'Aprovada') {
      return { ok: false, message: 'Reserva não está mais disponível para liberação.' };
    }

    if (!options?.badgeVerified) {
      const normalizedInput = pinInput.replace(/\s+/g, '').trim();
      if (!normalizedInput) {
        return {
          ok: false,
          message: 'Informe o PIN de 6 dígitos do solicitante para confirmar a retirada.',
        };
      }
      if (normalizedInput !== res.pin) {
        return { ok: false, message: 'PIN inválido. Verifique o código de 6 dígitos do solicitante.' };
      }
    }

    const key = this.state.keys.find((k) => k.id === res.keyId);
    if (!key) return { ok: false, message: 'Chave não encontrada.' };

    const accessCheck = this.checkCriticalKeyAccess(key, {
      fullName: res.requester.fullName,
      registration: res.requester.registration,
    });
    if (!accessCheck.allowed) {
      return {
        ok: false,
        key,
        reservation: res,
        message: accessCheck.reason ?? 'Solicitante não autorizado para retirar esta chave restrita.',
      };
    }

    const activeLoanConflict = this.state.reservations.some(
      (r) =>
        r.id !== res.id &&
        r.keyId === key.id &&
        (r.status === 'Em Uso' || r.status === 'Atrasada'),
    );
    if (
      activeLoanConflict ||
      key.status === 'Em Uso' ||
      key.status === 'Atrasada' ||
      key.status === 'Substituída/Perdida'
    ) {
      return {
        ok: false,
        message: `A chave ${key.code} ainda não foi devolvida ou está bloqueada no claviculário (status: ${key.status}).`,
      };
    }

    const cleanJustification = options?.justification?.trim().replace(/\s+/g, ' ') ?? '';
    const requiresJustification =
      key.isCritical && (!key.restrictedAccessMode || key.restrictedAccessMode === 'all');
    if (requiresJustification && cleanJustification.length < 3) {
      return {
        ok: false,
        requiresJustification: true,
        key,
        reservation: res,
        message: `A chave ${key.code} possui acesso restrito. Informe o Motivo / Ordem de Serviço antes de concluir a liberação.`,
      };
    }

    const nowIso = new Date().toISOString();
    const updatedReservations = this.state.reservations.map((r) =>
      r.id === reservationId
        ? {
            ...r,
            status: 'Em Uso' as const,
            actualPickupAt: nowIso,
            ...(cleanJustification ? { releaseJustification: cleanJustification } : {}),
          }
        : r,
    );

    const updatedKeys = this.state.keys.map((k) =>
      k.id === key.id ? { ...k, status: 'Em Uso' as const } : k,
    );

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'LIBERAÇÃO',
      keyCode: key.code,
      slotFormatted: key.slotFormatted,
      actorName: operatorName,
      requesterName: `${res.requester.fullName} (${res.requester.registration})`,
      details: `Chave liberada${
        options?.badgeVerified
          ? ' via conferência de crachá'
          : options?.viaQuickBar
            ? ` via Leitura Rápida (${options.quickBarMethod ?? 'Código'})`
            : options?.verifiedViaQr
              ? ' via leitura de QR Code'
              : ''
      }${options?.badgeVerified ? '' : ` (PIN ${res.pin})`}.${
        cleanJustification ? ` Acesso Restrito · Motivo / OS: "${cleanJustification}".` : ''
      } LED verde ativado no Gabinete ${key.cabinet} · Slot ${key.slotFormatted}.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: updatedReservations,
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: key.id,
    };
    this.notify();

    return {
      ok: true,
      message: `Chave ${key.code} liberada! LED verde aceso no Gabinete ${key.cabinet} · Slot ${key.slotFormatted}.`,
      key: { ...key, status: 'Em Uso' },
    };
  }

  public expressMaintenanceCheckout(params: {
    keyId: string;
    technicianName: string;
    technicianRegistration: string;
    technicianDepartment?: string;
    technicianEmail?: string;
    technicianPhone?: string;
    operatorName: string;
    durationMinutes?: number;
    justification?: string;
    retroactiveAudit?: boolean;
  }): {
    ok: boolean;
    message: string;
    key?: VaultKey;
    reservation?: KeyReservation;
  } {
    const key = this.state.keys.find((k) => k.id === params.keyId);
    if (!key) {
      return { ok: false, message: 'Chave não localizada no claviculário.' };
    }

    if (key.status !== 'Disponível') {
      return {
        ok: false,
        message: `A chave ${key.code} não está livre no claviculário (status atual: ${key.status}).`,
      };
    }

    const cleanName = params.technicianName.trim().replace(/\s+/g, ' ');
    const cleanReg = params.technicianRegistration.trim().toUpperCase();

    const accessCheck = this.checkCriticalKeyAccess(key, {
      fullName: cleanName,
      registration: cleanReg,
    });
    if (!accessCheck.allowed) {
      return {
        ok: false,
        key,
        message: accessCheck.reason ?? 'Técnico não autorizado para retirar esta chave restrita.',
      };
    }
    if (cleanName.length < 3) {
      return { ok: false, message: 'Selecione ou informe o técnico/operador responsável.' };
    }
    if (cleanReg.length < 2) {
      return { ok: false, message: 'Informe a matrícula ou crachá do técnico.' };
    }

    const cleanJustification = params.justification?.trim().replace(/\s+/g, ' ') ?? '';
    const requiresJustification =
      key.isCritical && (!key.restrictedAccessMode || key.restrictedAccessMode === 'all');
    if (requiresJustification && cleanJustification.length < 3) {
      return {
        ok: false,
        message: `A chave ${key.code} é restrita. Informe o Motivo / Ordem de Serviço antes de confirmar a retirada.`,
      };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const durationMins = Math.max(30, Math.min(720, params.durationMinutes ?? 240));
    const dueIso = new Date(now.getTime() + durationMins * 60_000).toISOString();

    const normName = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

    const activeTechs = (this.state.technicians ?? DEFAULT_TECHNICIANS).filter((t) => t.active);
    const isRegisteredTechnician = activeTechs.some(
      (t) =>
        (cleanReg && t.registration.trim().toUpperCase() === cleanReg) ||
        (cleanName && normName(t.fullName) === normName(cleanName)),
    );

    const reservation: KeyReservation = {
      id: `res-maint-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      keyId: key.id,
      pin: 'EXPRESS',
      requester: {
        fullName: cleanName,
        registration: cleanReg,
        department:
          params.technicianDepartment?.trim() ||
          (isRegisteredTechnician ? 'Manutenção / Equipe Técnica' : 'Acesso Autorizado'),
        email: params.technicianEmail?.trim().toLowerCase() || 'manutencao@empresa.com.br',
        phone: params.technicianPhone?.trim() || '(31) 3100-1042',
      },
      pickupAt: nowIso,
      dueAt: dueIso,
      actualPickupAt: nowIso,
      status: 'Em Uso',
      chargeCount: 0,
      isInternalMaintenance: isRegisteredTechnician,
      retroactiveAudit: Boolean(params.retroactiveAudit),
      ...(cleanJustification ? { releaseJustification: cleanJustification } : {}),
      createdAt: nowIso,
    };

    const updatedKeys = this.state.keys.map((k) =>
      k.id === key.id ? { ...k, status: 'Em Uso' as const } : k,
    );

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: params.retroactiveAudit ? 'AUDITORIA_FISICA' : 'LIBERAÇÃO',
      keyCode: key.code,
      slotFormatted: key.slotFormatted,
      actorName: params.operatorName,
      requesterName: `${cleanName} (${cleanReg})`,
      details: params.retroactiveAudit
        ? `Regularização retroativa via Auditoria Física: chave atribuída à Equipe Técnica (${cleanName} · ${cleanReg}) em status Em Uso (Manutenção).${cleanJustification ? ` Obs./OS: "${cleanJustification}".` : ''} LED ativado no Gabinete ${key.cabinet} · Slot ${key.slotFormatted}.`
        : `Retirada Expressa (1 Clique · Equipe Técnica / Manutenção) concluída sem reserva prévia para ${cleanName} (${cleanReg}).${cleanJustification ? ` Motivo / OS: "${cleanJustification}".` : ''} LED ativado no Gabinete ${key.cabinet} · Slot ${key.slotFormatted}.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: [reservation, ...this.state.reservations],
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: key.id,
    };
    this.notify();

    return {
      ok: true,
      message: params.retroactiveAudit
        ? `Chave ${key.code} regularizada retroativamente para ${cleanName} (Em Uso · Manutenção).`
        : `Retirada Expressa confirmada! ${key.code} em posse de ${cleanName} (Manutenção) · LED ativo no Slot ${key.slotFormatted}.`,
      key: { ...key, status: 'Em Uso' },
      reservation,
    };
  }

  public recordPhysicalAuditDiscrepancy(params: {
    keys: VaultKey[];
    operatorName: string;
    notes?: string;
  }): { ok: boolean; message: string; entries: AuditLogEntry[] } {
    if (params.keys.length === 0) {
      return { ok: false, message: 'Nenhuma divergência selecionada para registro.', entries: [] };
    }

    const nowIso = new Date().toISOString();
    const cleanNotes = params.notes?.trim().replace(/\s+/g, ' ') ?? '';
    const entries: AuditLogEntry[] = params.keys.map((key, idx) => ({
      id: `aud-phys-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: nowIso,
      action: 'AUDITORIA_FISICA',
      keyCode: key.code,
      slotFormatted: key.slotFormatted,
      actorName: params.operatorName,
      requesterName: 'Conferência Física (Gancho Vazio)',
      details: `Divergência detectada na Auditoria Física: chave ${key.code} (${key.name} · Gabinete ${key.cabinet} Slot ${key.slotFormatted}) constava como Livre no sistema, porém faltando no gancho.${cleanNotes ? ` Ocorrência: "${cleanNotes}".` : ''}`,
    }));

    this.state = {
      ...this.state,
      auditLogs: [...entries, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      entries,
      message:
        params.keys.length === 1
          ? `Ocorrência de auditoria física registrada para a chave ${params.keys[0].code}.`
          : `${params.keys.length} ocorrência(s) de divergência física registrada(s) na auditoria.`,
    };
  }

  public returnKey(
    reservationId: string,
    returnedBy: ReturnCourierInfo,
    operatorName: string,
    options?: { verifiedViaQr?: boolean; viaQuickBar?: boolean; quickBarMethod?: string },
  ): { ok: boolean; message: string; key?: VaultKey } {
    const requireQr = this.state.requireQrCodeForMovement ?? true;
    if (requireQr && !options?.verifiedViaQr && !options?.viaQuickBar) {
      return {
        ok: false,
        message:
          'A leitura obrigatória do QR Code da chave está ativada. Escaneie o QR Code anexado à chave para confirmar a devolução.',
      };
    }

    if (returnedBy.isThirdParty) {
      const nameCheck = validateFullName(returnedBy.fullName);
      if (!nameCheck.valid) return { ok: false, message: nameCheck.message };
      const regCheck = validateRegistration(returnedBy.registration);
      if (!regCheck.valid) return { ok: false, message: regCheck.message };
      if (returnedBy.relation && returnedBy.relation.trim() && returnedBy.relation.trim() !== 'Terceiro') {
        const relCheck = validateDepartment(returnedBy.relation);
        if (!relCheck.valid) return { ok: false, message: relCheck.message };
      }
    }

    const res = this.state.reservations.find((r) => r.id === reservationId);
    if (!res || (res.status !== 'Em Uso' && res.status !== 'Atrasada')) {
      return { ok: false, message: 'Empréstimo não está ativo para devolução.' };
    }

    const key = this.state.keys.find((k) => k.id === res.keyId);
    if (!key) return { ok: false, message: 'Chave não encontrada.' };

    const nowIso = new Date().toISOString();
    const updatedReservations = this.state.reservations.map((r) =>
      r.id === reservationId
        ? {
            ...r,
            status: 'Devolvida' as const,
            returnedAt: nowIso,
            returnedBy,
          }
        : r,
    );

    const hasUpcomingApproved = updatedReservations.some(
      (r) => r.keyId === key.id && r.status === 'Aprovada',
    );

    const nextKeyStatus = hasUpcomingApproved ? ('Reservada' as const) : ('Disponível' as const);
    const updatedKeys = this.state.keys.map((k) =>
      k.id === key.id ? { ...k, status: nextKeyStatus } : k,
    );

    const courierDesc = returnedBy.isThirdParty
      ? `Devolvida por terceiro: ${returnedBy.fullName} (${returnedBy.registration}${returnedBy.relation ? ` · ${returnedBy.relation}` : ''}). Retirada original por ${res.requester.fullName}.`
      : `Devolvida pelo próprio solicitante ${res.requester.fullName} (${res.requester.registration}).`;

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'DEVOLUÇÃO',
      keyCode: key.code,
      slotFormatted: key.slotFormatted,
      actorName: operatorName,
      requesterName: `${res.requester.fullName} (${res.requester.registration})`,
      details: `${courierDesc}${
        options?.viaQuickBar
          ? ` Confirmação via Leitura Rápida (${options.quickBarMethod ?? 'Código'}).`
          : options?.verifiedViaQr
            ? ' Confirmação via leitura de QR Code.'
            : ''
      } Encaixe confirmado no Gabinete ${key.cabinet} · Slot ${key.slotFormatted}.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: updatedReservations,
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: key.id,
    };
    this.notify();

    return {
      ok: true,
      message: `Devolução confirmada! Encaixe a chave no Gabinete ${key.cabinet} · Slot ${key.slotFormatted}.`,
      key: { ...key, status: nextKeyStatus },
    };
  }

  public extendReservationDueAt(
    reservationId: string,
    extraMinutes: number,
    operatorName: string,
  ): { ok: boolean; message: string } {
    const res = this.state.reservations.find((r) => r.id === reservationId);
    if (!res || (res.status !== 'Em Uso' && res.status !== 'Atrasada')) {
      return { ok: false, message: 'Empréstimo não está ativo para prorrogação.' };
    }

    const key = this.state.keys.find((k) => k.id === res.keyId);
    if (!key) return { ok: false, message: 'Chave não encontrada.' };

    const safeMinutes = Math.max(15, Math.min(1440, Math.round(extraMinutes)));
    const baseTime = Math.max(Date.now(), new Date(res.dueAt).getTime());
    const nextDueMs = baseTime + safeMinutes * 60_000;
    const nextDueIso = new Date(nextDueMs).toISOString();

    const conflictNext = this.state.reservations.find(
      (other) =>
        other.id !== res.id &&
        other.keyId === res.keyId &&
        other.status === 'Aprovada' &&
        nextDueMs > new Date(other.pickupAt).getTime(),
    );

    if (conflictNext) {
      const nextTime = new Date(conflictNext.pickupAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return {
        ok: false,
        message: `Conflito de agenda: há uma reserva aprovada para ${conflictNext.requester.fullName} às ${nextTime}.`,
      };
    }

    const toleranceMs = (this.state.overdueToleranceMinutes ?? 15) * 60_000;
    const isStillOverdue = nextDueMs + toleranceMs < Date.now();
    const nextResStatus = isStillOverdue ? ('Atrasada' as const) : ('Em Uso' as const);

    const updatedReservations = this.state.reservations.map((r) =>
      r.id === reservationId ? { ...r, dueAt: nextDueIso, status: nextResStatus } : r,
    );

    const updatedKeys = this.state.keys.map((k) =>
      k.id === key.id ? { ...k, status: nextResStatus } : k,
    );

    const formattedNewDue = new Date(nextDueIso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'PRORROGAÇÃO',
      keyCode: key.code,
      slotFormatted: key.slotFormatted,
      actorName: operatorName,
      requesterName: `${res.requester.fullName} (${res.requester.registration})`,
      details: `Prazo de devolução prorrogado em +${safeMinutes} min. Novo vencimento: ${formattedNewDue}.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: updatedReservations,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: `Prazo da chave ${key.code} prorrogado até ${formattedNewDue}.`,
    };
  }

  public chargeOverdueRequester(reservationId: string, operatorName: string): KeyReservation | null {
    const res = this.state.reservations.find((r) => r.id === reservationId);
    if (!res) return null;
    const key = this.state.keys.find((k) => k.id === res.keyId);
    const nowIso = new Date().toISOString();

    let updatedRes: KeyReservation | null = null;
    const updatedReservations = this.state.reservations.map((r) => {
      if (r.id === reservationId) {
        const nextHistory = [
          {
            id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: nowIso,
            operatorName,
            summary: `Cobrança #${r.chargeCount + 1} registrada para ${res.requester.phone}`,
          },
          ...(r.chargeHistory ?? []),
        ];
        updatedRes = {
          ...r,
          lastChargedAt: nowIso,
          chargeCount: r.chargeCount + 1,
          chargeHistory: nextHistory,
        };
        return updatedRes;
      }
      return r;
    });

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'COBRANÇA',
      keyCode: key?.code ?? res.keyId,
      slotFormatted: key?.slotFormatted ?? '---',
      actorName: operatorName,
      requesterName: `${res.requester.fullName} (${res.requester.registration})`,
      details: `Cobrança prioritária enviada para ${res.requester.phone} e ${res.requester.email} referente ao atraso da chave ${key?.code ?? ''}.`,
    };

    this.state = {
      ...this.state,
      reservations: updatedReservations,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return updatedRes;
  }

  public reportLossAndReplace(params: {
    keyId: string;
    newCode: string;
    newRfidTag: string;
    responsiblePerson: RequesterInfo;
    reason: string;
    recordedBy: string;
    promotedFromSpareVault?: boolean;
  }): { ok: boolean; message: string; record?: LossReplacementRecord } {
    const targetKey = this.state.keys.find((k) => k.id === params.keyId);
    if (!targetKey) {
      return { ok: false, message: 'Chave selecionada não encontrada.' };
    }

    const codeCheck = validateKeyCode(params.newCode);
    if (!codeCheck.valid) return { ok: false, message: codeCheck.message };
    const rfidCheck = validateRfidTag(params.newRfidTag);
    if (!rfidCheck.valid) return { ok: false, message: rfidCheck.message };
    const nameCheck = validateFullName(params.responsiblePerson.fullName);
    if (!nameCheck.valid) return { ok: false, message: nameCheck.message };
    const regCheck = validateRegistration(params.responsiblePerson.registration);
    if (!regCheck.valid) return { ok: false, message: regCheck.message };
    const deptCheck = validateDepartment(params.responsiblePerson.department);
    if (!deptCheck.valid) return { ok: false, message: deptCheck.message };
    const rawPhone = (params.responsiblePerson.phone ?? '').trim();
    const normalizedPhone = rawPhone === '(31) 99000-0000' ? '' : rawPhone;
    if (normalizedPhone) {
      const phoneCheck = validatePhone(normalizedPhone);
      if (!phoneCheck.valid) return { ok: false, message: phoneCheck.message };
    }
    if (params.responsiblePerson.email.trim()) {
      const emailCheck = validateEmail(params.responsiblePerson.email);
      if (!emailCheck.valid) return { ok: false, message: emailCheck.message };
    }
    const reasonCheck = validateOccurrenceReason(params.reason);
    if (!reasonCheck.valid) return { ok: false, message: reasonCheck.message };

    const normNewCode = params.newCode.trim().toUpperCase();
    const normNewRfid = params.newRfidTag.trim().toUpperCase();
    if (this.state.keys.some((k) => k.id !== targetKey.id && k.code.toUpperCase() === normNewCode)) {
      return { ok: false, message: `O código ${normNewCode} já pertence a outra chave.` };
    }
    if (this.state.keys.some((k) => k.id !== targetKey.id && k.rfidTag.toUpperCase() === normNewRfid)) {
      return { ok: false, message: `A Tag RFID ${normNewRfid} já pertence a outra chave.` };
    }

    const canPromoteSpare = Boolean(
      params.promotedFromSpareVault &&
        targetKey.hasSpareKey &&
        targetKey.spareKeyStatus !== 'Em Uso (Emergência)',
    );
    const oldVaultLocation = targetKey.spareVaultLocation?.trim() || 'Cofre';

    const nowIso = new Date().toISOString();
    const oldKeyCode = targetKey.code;
    const oldRfidTag = targetKey.rfidTag;

    const updatedReservations = this.state.reservations.map((r) =>
      r.keyId === targetKey.id &&
      (r.status === 'Em Uso' || r.status === 'Atrasada' || r.status === 'Aprovada')
        ? { ...r, status: 'Perdida' as const }
        : r,
    );

    const newKeyId = `key-${targetKey.slotFormatted}-v${Date.now().toString().slice(-4)}`;

    const updatedKeys = this.state.keys.map((k) =>
      k.id === targetKey.id
        ? {
            ...k,
            code: params.newCode.trim().toUpperCase(),
            rfidTag: params.newRfidTag.trim().toUpperCase(),
            status: 'Disponível' as const,
            ...(canPromoteSpare
              ? {
                  hasSpareKey: false,
                  spareKeyStatus: undefined,
                  spareVaultLocation: undefined,
                  spareHolderName: undefined,
                  spareHolderRegistration: undefined,
                  spareHolderPhone: undefined,
                  spareReason: undefined,
                  spareCheckoutAt: undefined,
                  spareCheckedOutBy: undefined,
                }
              : {}),
          }
        : k,
    );

    const record: LossReplacementRecord = {
      id: `loss-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      oldKeyId: targetKey.id,
      oldKeyCode,
      oldRfidTag,
      newKeyId,
      newKeyCode: params.newCode.trim().toUpperCase(),
      newRfidTag: params.newRfidTag.trim().toUpperCase(),
      keyName: targetKey.name,
      cabinet: targetKey.cabinet,
      slotFormatted: targetKey.slotFormatted,
      floor: targetKey.floor,
      sector: targetKey.sector,
      recordedAt: nowIso,
      responsiblePerson: { ...params.responsiblePerson, phone: normalizedPhone },
      reason: params.reason.trim(),
      recordedBy: params.recordedBy,
      promotedFromSpareVault: canPromoteSpare || undefined,
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'PERDA_SUBSTITUIÇÃO',
      keyCode: `${oldKeyCode} → ${record.newKeyCode}`,
      slotFormatted: targetKey.slotFormatted,
      actorName: params.recordedBy,
      requesterName: `${params.responsiblePerson.fullName} (${params.responsiblePerson.registration})`,
      details: canPromoteSpare
        ? `Perda registrada (${params.reason.trim()}). Chave reserva retirada do ${oldVaultLocation} e promovida para o Gabinete ${targetKey.cabinet} · Slot ${targetKey.slotFormatted} como ${record.newKeyCode} (${record.newRfidTag}).`
        : `Perda registrada (${params.reason.trim()}). Nova chave ${record.newKeyCode} (${record.newRfidTag}) vinculada ao Gabinete ${targetKey.cabinet} · Slot ${targetKey.slotFormatted}.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: updatedReservations,
      lossHistory: [record, ...this.state.lossHistory],
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: targetKey.id,
    };
    this.notify();

    return {
      ok: true,
      message: canPromoteSpare
        ? `Perda registrada e chave reserva do ${oldVaultLocation} promovida como ${record.newKeyCode} no Slot ${targetKey.slotFormatted}.`
        : `Perda registrada e chave substituta ${record.newKeyCode} ativada no Slot ${targetKey.slotFormatted}.`,
      record,
    };
  }

  public updateLossRecord(params: {
    lossId: string;
    responsibleFullName: string;
    responsibleRegistration: string;
    responsiblePhone: string;
    reason: string;
    newRfidTag: string;
    recordedAt: string;
    adminName: string;
  }): { ok: boolean; message: string; record?: LossReplacementRecord } {
    const target = this.state.lossHistory.find((l) => l.id === params.lossId);
    if (!target) {
      return { ok: false, message: 'Registro de chave perdida não encontrado.' };
    }

    const nameCheck = validateFullName(params.responsibleFullName);
    if (!nameCheck.valid) return { ok: false, message: nameCheck.message };
    const regCheck = validateRegistration(params.responsibleRegistration);
    if (!regCheck.valid) return { ok: false, message: regCheck.message };
    const rawPhone = params.responsiblePhone.trim();
    const normalizedPhone = rawPhone === '(31) 99000-0000' ? '' : rawPhone;
    if (normalizedPhone) {
      const phoneCheck = validatePhone(normalizedPhone);
      if (!phoneCheck.valid) return { ok: false, message: phoneCheck.message };
    }
    const reasonCheck = validateOccurrenceReason(params.reason);
    if (!reasonCheck.valid) return { ok: false, message: reasonCheck.message };
    const rfidCheck = validateRfidTag(params.newRfidTag);
    if (!rfidCheck.valid) return { ok: false, message: rfidCheck.message };

    const parsedDate = new Date(params.recordedAt);
    if (!params.recordedAt.trim() || Number.isNaN(parsedDate.getTime())) {
      return { ok: false, message: 'Informe uma data e hora válidas para o registro da perda.' };
    }

    const normNewRfid = params.newRfidTag.trim().toUpperCase();
    const linkedKey = this.state.keys.find(
      (k) =>
        k.id === target.oldKeyId ||
        k.code.toUpperCase() === target.newKeyCode.toUpperCase(),
    );
    if (
      this.state.keys.some(
        (k) => k.id !== linkedKey?.id && k.rfidTag.toUpperCase() === normNewRfid,
      )
    ) {
      return { ok: false, message: `A Tag RFID ${normNewRfid} já pertence a outra chave.` };
    }

    const updatedRecord: LossReplacementRecord = {
      ...target,
      newRfidTag: normNewRfid,
      recordedAt: parsedDate.toISOString(),
      reason: params.reason.trim(),
      responsiblePerson: {
        ...target.responsiblePerson,
        fullName: params.responsibleFullName.trim(),
        registration: params.responsibleRegistration.trim().toUpperCase(),
        phone: normalizedPhone,
      },
    };

    const updatedKeys =
      linkedKey && linkedKey.rfidTag !== normNewRfid
        ? this.state.keys.map((k) =>
            k.id === linkedKey.id ? { ...k, rfidTag: normNewRfid } : k,
          )
        : this.state.keys;

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'PERDA_SUBSTITUIÇÃO',
      keyCode: `${target.oldKeyCode} → ${target.newKeyCode}`,
      slotFormatted: target.slotFormatted,
      actorName: params.adminName,
      requesterName: `${updatedRecord.responsiblePerson.fullName} (${updatedRecord.responsiblePerson.registration})`,
      details: `Registro de perda editado pelo administrador (${params.adminName}). Motivo: ${updatedRecord.reason}. Nova Tag: ${updatedRecord.newRfidTag}.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      lossHistory: this.state.lossHistory.map((l) =>
        l.id === target.id ? updatedRecord : l,
      ),
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: `Registro de perda (${target.oldKeyCode} → ${target.newKeyCode}) atualizado com sucesso.`,
      record: updatedRecord,
    };
  }

  public deleteLossRecord(
    lossId: string,
    adminName: string,
  ): { ok: boolean; message: string } {
    const target = this.state.lossHistory.find((l) => l.id === lossId);
    if (!target) {
      return { ok: false, message: 'Registro de chave perdida não encontrado.' };
    }

    const linkedKey = this.state.keys.find(
      (k) =>
        k.id === target.oldKeyId ||
        k.code.toUpperCase() === target.newKeyCode.toUpperCase(),
    );

    if (linkedKey) {
      const hasActiveRes = this.state.reservations.some(
        (r) =>
          r.keyId === linkedKey.id &&
          (r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada'),
      );
      if (
        hasActiveRes ||
        linkedKey.status === 'Em Uso' ||
        linkedKey.status === 'Atrasada' ||
        linkedKey.status === 'Reservada'
      ) {
        return {
          ok: false,
          message:
            'Não é possível excluir e reverter a chave enquanto a chave substituta estiver em uso, reservada ou em atraso.',
        };
      }

      if (
        this.state.keys.some(
          (k) =>
            k.id !== linkedKey.id &&
            (k.code.toUpperCase() === target.oldKeyCode.toUpperCase() ||
              (target.oldRfidTag && k.rfidTag.toUpperCase() === target.oldRfidTag.toUpperCase())),
        )
      ) {
        return {
          ok: false,
          message: `Não é possível reverter para ${target.oldKeyCode} pois o código ou a Tag RFID original já está em uso por outra chave.`,
        };
      }
    }

    const updatedKeys = linkedKey
      ? this.state.keys.map((k) =>
          k.id === linkedKey.id
            ? {
                ...k,
                code: target.oldKeyCode,
                rfidTag: target.oldRfidTag || k.rfidTag,
                status: 'Disponível' as const,
                ...(target.promotedFromSpareVault
                  ? {
                      hasSpareKey: true,
                      spareKeyStatus: 'No Cofre' as const,
                    }
                  : {}),
              }
            : k,
        )
      : this.state.keys;

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'PERDA_SUBSTITUIÇÃO',
      keyCode: `${target.newKeyCode} → ${target.oldKeyCode}`,
      slotFormatted: target.slotFormatted,
      actorName: adminName,
      requesterName: `${target.responsiblePerson.fullName} (${target.responsiblePerson.registration})`,
      details: linkedKey
        ? `Registro de perda excluído pelo administrador (${adminName}). Chave no Gabinete ${target.cabinet} · Slot ${target.slotFormatted} revertida de ${target.newKeyCode} para ${target.oldKeyCode} (${target.oldRfidTag || linkedKey.rfidTag}).`
        : `Registro de perda excluído pelo administrador (${adminName}). Chave original ${target.oldKeyCode} não localizada no inventário para reversão.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      lossHistory: this.state.lossHistory.filter((l) => l.id !== target.id),
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: linkedKey ? linkedKey.id : this.state.highlightedSlotId,
    };
    this.notify();
    return {
      ok: true,
      message: linkedKey
        ? `Registro de perda excluído e chave revertida para ${target.oldKeyCode}.`
        : `Registro de perda ${target.oldKeyCode} → ${target.newKeyCode} excluído.`,
    };
  }

  public updateLgpdRetentionDays(
    days: number,
    adminName: string,
  ): { ok: boolean; message: string } {
    const clamped = Math.max(30, Math.min(3650, Math.round(days)));
    const prev = this.state.lgpdSettings ?? {
      retentionDays: DEFAULT_LGPD_RETENTION_DAYS,
      policyVersion: LGPD_POLICY_VERSION,
    };
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'BACKUP_SISTEMA',
      keyCode: 'LGPD',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: '—',
      details: `Política de retenção LGPD atualizada pelo administrador (${adminName}) para ${clamped} dias.`,
    };
    this.state = {
      ...this.state,
      lgpdSettings: {
        ...prev,
        retentionDays: clamped,
        policyVersion: LGPD_POLICY_VERSION,
      },
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: `Prazo de retenção LGPD definido para ${clamped} dias.`,
    };
  }

  public anonymizeExpiredReservations(adminName: string): {
    ok: boolean;
    message: string;
    count: number;
  } {
    const settings = this.state.lgpdSettings ?? {
      retentionDays: DEFAULT_LGPD_RETENTION_DAYS,
      policyVersion: LGPD_POLICY_VERSION,
    };
    const cutoffMs = Date.now() - settings.retentionDays * 24 * 60 * 60_000;
    let count = 0;

    const updatedReservations = this.state.reservations.map((r) => {
      const isClosed =
        r.status === 'Devolvida' || r.status === 'Cancelada' || r.status === 'Perdida';
      const refTime = new Date(r.returnedAt ?? r.dueAt ?? r.createdAt).getTime();
      const alreadyAnon = r.requester.fullName === ANONYMIZED_PLACEHOLDER;
      if (!isClosed || alreadyAnon || Number.isNaN(refTime) || refTime >= cutoffMs) {
        return r;
      }
      count += 1;
      const anonTag = `ANON-${r.id.slice(-4).toUpperCase()}`;
      return {
        ...r,
        requester: {
          fullName: ANONYMIZED_PLACEHOLDER,
          registration: anonTag,
          department: 'Anonimizado',
          email: 'anonimizado@lgpd.local',
          phone: '',
        },
        returnedBy: r.returnedBy
          ? {
              ...r.returnedBy,
              fullName: ANONYMIZED_PLACEHOLDER,
              registration: anonTag,
            }
          : undefined,
      };
    });

    if (count === 0) {
      return {
        ok: false,
        count: 0,
        message: `Nenhuma reserva encerrada há mais de ${settings.retentionDays} dias pendente de anonimização.`,
      };
    }

    const nowIso = new Date().toISOString();
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'BACKUP_SISTEMA',
      keyCode: 'LGPD',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: '—',
      details: `Anonimização em lote LGPD executada por ${adminName}: ${count} reserva(s) encerrada(s) há mais de ${settings.retentionDays} dias anonimizada(s).`,
    };

    this.state = {
      ...this.state,
      reservations: updatedReservations,
      lgpdSettings: {
        ...settings,
        lastRetentionCleanupAt: nowIso,
      },
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      count,
      message: `${count} reserva(s) encerrada(s) anonimizada(s) conforme política LGPD (${settings.retentionDays} dias).`,
    };
  }

  public exportDataSubjectReport(
    query: string,
    adminName: string,
  ): { ok: boolean; message: string; reportJson?: string; matchCount?: number } {
    const q = query.trim().toLowerCase();
    if (q.length < 3) {
      return {
        ok: false,
        message: 'Informe ao menos 3 caracteres da matrícula ou e-mail do titular.',
      };
    }

    const matchesPerson = (p: RequesterInfo) =>
      p.registration.toLowerCase() === q ||
      p.email.toLowerCase() === q ||
      p.registration.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q);

    const reservations = this.state.reservations.filter((r) => matchesPerson(r.requester));
    const losses = this.state.lossHistory.filter((l) => matchesPerson(l.responsiblePerson));
    const operators = this.state.operators
      .filter(
        (o) =>
          o.registration.toLowerCase() === q ||
          o.email.toLowerCase() === q ||
          o.registration.toLowerCase().includes(q) ||
          o.email.toLowerCase().includes(q),
      )
      .map(({ pin: _pin, ...rest }) => rest);

    const total = reservations.length + losses.length + operators.length;
    if (total === 0) {
      return {
        ok: false,
        message: `Nenhum registro encontrado para o titular "${query.trim()}".`,
      };
    }

    const nowIso = new Date().toISOString();
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'BACKUP_SISTEMA',
      keyCode: 'LGPD-DSAR',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: query.trim(),
      details: `Exportação de dados do titular (Art. 18 LGPD) realizada por ${adminName} para "${query.trim()}" (${total} registro(s)).`,
    };

    this.state = {
      ...this.state,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    const payload = {
      exportedAt: nowIso,
      policyVersion: this.state.lgpdSettings?.policyVersion ?? LGPD_POLICY_VERSION,
      query: query.trim(),
      reservations,
      lossHistory: losses,
      operators,
    };

    return {
      ok: true,
      matchCount: total,
      message: `Relatório LGPD gerado com ${total} registro(s) para "${query.trim()}".`,
      reportJson: JSON.stringify(payload, null, 2),
    };
  }

  public anonymizeDataSubject(
    query: string,
    adminName: string,
  ): { ok: boolean; message: string; count?: number } {
    const q = query.trim().toLowerCase();
    if (q.length < 3) {
      return {
        ok: false,
        message: 'Informe ao menos 3 caracteres da matrícula ou e-mail do titular.',
      };
    }

    const matchesPerson = (p: RequesterInfo) =>
      p.registration.toLowerCase() === q ||
      p.email.toLowerCase() === q ||
      p.registration.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q);

    const hasActiveLoan = this.state.reservations.some(
      (r) =>
        matchesPerson(r.requester) &&
        (r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada'),
    );
    if (hasActiveLoan) {
      return {
        ok: false,
        message:
          'Não é possível anonimizar este titular enquanto houver reserva aprovada, chave em uso ou devolução em atraso.',
      };
    }

    let count = 0;
    const anonSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const anonPerson = (): RequesterInfo => ({
      fullName: ANONYMIZED_PLACEHOLDER,
      registration: `ANON-${anonSuffix}`,
      department: 'Anonimizado',
      email: 'anonimizado@lgpd.local',
      phone: '',
    });

    const updatedReservations = this.state.reservations.map((r) => {
      if (!matchesPerson(r.requester) || r.requester.fullName === ANONYMIZED_PLACEHOLDER) {
        return r;
      }
      count += 1;
      return {
        ...r,
        requester: anonPerson(),
        returnedBy: r.returnedBy
          ? {
              ...r.returnedBy,
              fullName: ANONYMIZED_PLACEHOLDER,
              registration: `ANON-${anonSuffix}`,
            }
          : undefined,
      };
    });

    const updatedLossHistory = this.state.lossHistory.map((l) => {
      if (
        !matchesPerson(l.responsiblePerson) ||
        l.responsiblePerson.fullName === ANONYMIZED_PLACEHOLDER
      ) {
        return l;
      }
      count += 1;
      return {
        ...l,
        responsiblePerson: anonPerson(),
      };
    });

    if (count === 0) {
      return {
        ok: false,
        message: `Nenhum registro elegível para anonimização encontrado para "${query.trim()}".`,
      };
    }

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'BACKUP_SISTEMA',
      keyCode: 'LGPD-DSAR',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `ANON-${anonSuffix}`,
      details: `Anonimização sob demanda (Art. 18 LGPD) executada por ${adminName} para "${query.trim()}": ${count} registro(s) anonimizado(s).`,
    };

    this.state = {
      ...this.state,
      reservations: updatedReservations,
      lossHistory: updatedLossHistory,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      count,
      message: `${count} registro(s) do titular anonimizado(s) com sucesso (Art. 18 LGPD).`,
    };
  }

  public updateReservationFormConfig(
    config: ReservationFormConfig,
    adminName: string,
  ): { ok: boolean; message: string } {
    const normalized: ReservationFormConfig = {
      showTeams: Boolean(config.showTeams),
      showPhone: Boolean(config.showPhone),
      showDepartment: Boolean(config.showDepartment),
      showRegistration: Boolean(config.showRegistration),
    };

    const hiddenLabels = [
      !normalized.showTeams && 'Teams',
      !normalized.showPhone && 'Telefone',
      !normalized.showDepartment && 'Área/Departamento',
      !normalized.showRegistration && 'Matrícula',
    ].filter(Boolean);

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'BACKUP_SISTEMA',
      keyCode: 'FORM-RESERVA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: '—',
      details:
        hiddenLabels.length > 0
          ? `Campos do formulário de reserva atualizados por ${adminName}. Ocultos: ${hiddenLabels.join(', ')}. (Nome sempre obrigatório.)`
          : `Todos os campos do formulário de reserva habilitados por ${adminName}.`,
    };

    this.state = {
      ...this.state,
      reservationFormConfig: normalized,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: 'Configuração de campos do formulário de reserva atualizada com sucesso.',
    };
  }

  public addTechnician(params: {
    fullName: string;
    registration: string;
    roleTitle: string;
    adminName: string;
  }): { ok: boolean; message: string; technician?: TechnicianProfile } {
    const nameCheck = validateFullName(params.fullName);
    if (!nameCheck.valid) return { ok: false, message: nameCheck.message };
    const regCheck = validateRegistration(params.registration);
    if (!regCheck.valid) return { ok: false, message: regCheck.message };
    const roleClean = params.roleTitle.trim().replace(/\s+/g, ' ');
    if (roleClean.length < 2) {
      return { ok: false, message: 'Informe a função do técnico (mínimo 2 caracteres).' };
    }

    const currentList = this.state.technicians ?? DEFAULT_TECHNICIANS;
    const normReg = params.registration.trim().toUpperCase();
    if (currentList.some((t) => t.registration.toUpperCase() === normReg)) {
      return { ok: false, message: `Já existe um técnico cadastrado com a matrícula ${normReg}.` };
    }

    const tech: TechnicianProfile = {
      id: `tech-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fullName: params.fullName.trim().replace(/\s+/g, ' '),
      registration: normReg,
      roleTitle: roleClean,
      active: true,
      createdAt: new Date().toISOString(),
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: tech.createdAt,
      action: 'GESTÃO_OPERADOR',
      keyCode: tech.registration,
      slotFormatted: '—',
      actorName: params.adminName,
      requesterName: `${tech.fullName} (${tech.registration})`,
      details: `Técnico sem login cadastrado por ${params.adminName}: ${tech.fullName} · ${tech.registration} · Função: ${tech.roleTitle}.`,
    };

    this.state = {
      ...this.state,
      technicians: [tech, ...currentList],
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: `Técnico ${tech.fullName} (${tech.registration}) cadastrado com sucesso.`,
      technician: tech,
    };
  }

  public updateTechnician(params: {
    id: string;
    fullName: string;
    registration: string;
    roleTitle: string;
    active: boolean;
    adminName: string;
  }): { ok: boolean; message: string } {
    const currentList = this.state.technicians ?? DEFAULT_TECHNICIANS;
    const existing = currentList.find((t) => t.id === params.id);
    if (!existing) {
      return { ok: false, message: 'Técnico não encontrado.' };
    }

    const nameCheck = validateFullName(params.fullName);
    if (!nameCheck.valid) return { ok: false, message: nameCheck.message };
    const regCheck = validateRegistration(params.registration);
    if (!regCheck.valid) return { ok: false, message: regCheck.message };
    const roleClean = params.roleTitle.trim().replace(/\s+/g, ' ');
    if (roleClean.length < 2) {
      return { ok: false, message: 'Informe a função do técnico (mínimo 2 caracteres).' };
    }

    const normReg = params.registration.trim().toUpperCase();
    if (currentList.some((t) => t.id !== params.id && t.registration.toUpperCase() === normReg)) {
      return { ok: false, message: `Já existe outro técnico com a matrícula ${normReg}.` };
    }

    const updated: TechnicianProfile = {
      ...existing,
      fullName: params.fullName.trim().replace(/\s+/g, ' '),
      registration: normReg,
      roleTitle: roleClean,
      active: Boolean(params.active),
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: updated.registration,
      slotFormatted: '—',
      actorName: params.adminName,
      requesterName: `${updated.fullName} (${updated.registration})`,
      details: `Técnico atualizado por ${params.adminName}: ${updated.fullName} · ${updated.registration} · Função: ${updated.roleTitle} (${updated.active ? 'Ativo' : 'Inativo'}).`,
    };

    this.state = {
      ...this.state,
      technicians: currentList.map((t) => (t.id === params.id ? updated : t)),
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: `Cadastro do técnico ${updated.fullName} atualizado.`,
    };
  }

  public deleteTechnician(id: string, adminName: string): { ok: boolean; message: string } {
    const currentList = this.state.technicians ?? DEFAULT_TECHNICIANS;
    const target = currentList.find((t) => t.id === id);
    if (!target) {
      return { ok: false, message: 'Técnico não encontrado.' };
    }

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: target.registration,
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `${target.fullName} (${target.registration})`,
      details: `Técnico ${target.fullName} (${target.registration} · ${target.roleTitle}) removido por ${adminName}.`,
    };

    this.state = {
      ...this.state,
      technicians: currentList.filter((t) => t.id !== id),
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: `Técnico ${target.fullName} removido com sucesso.`,
    };
  }

  public previewImportTechniciansFromRows(rows: ImportableTechnicianRow[]): {
    validRows: ImportableTechnicianRow[];
    warningRows: {
      row: ImportableTechnicianRow;
      rowNumber: number;
      fullName: string;
      registration: string;
      roleTitle: string;
      reasons: string[];
    }[];
    skippedDuplicates: string[];
  } {
    const validRows: ImportableTechnicianRow[] = [];
    const warningRows: {
      row: ImportableTechnicianRow;
      rowNumber: number;
      fullName: string;
      registration: string;
      roleTitle: string;
      reasons: string[];
    }[] = [];
    const skippedDuplicates: string[] = [];

    if (!Array.isArray(rows) || rows.length === 0) {
      return { validRows, warningRows, skippedDuplicates };
    }

    const currentList = this.state.technicians ?? DEFAULT_TECHNICIANS;
    const existingRegs = new Set(currentList.map((t) => t.registration.trim().toUpperCase()));

    rows.forEach((row) => {
      const fullName = formatProperCase(row.fullName ?? '');
      const registration = (row.registration ?? '').trim().toUpperCase();
      const roleTitle = (row.roleTitle ?? '').trim().replace(/\s+/g, ' ');

      if (!fullName && !registration && !roleTitle) return;

      if (registration && existingRegs.has(registration)) {
        skippedDuplicates.push(registration);
        return;
      }

      if (registration) existingRegs.add(registration);

      const reasons: string[] = [];
      const nameCheck = validateFullName(fullName);
      if (!nameCheck.valid && nameCheck.message) reasons.push(nameCheck.message);
      const regCheck = validateRegistration(registration);
      if (!regCheck.valid && regCheck.message) reasons.push(regCheck.message);
      if (!roleTitle || roleTitle.length < 2) {
        reasons.push('Informe a função do técnico (mínimo 2 caracteres).');
      }

      if (reasons.length > 0) {
        warningRows.push({
          row,
          rowNumber: row.rowNumber,
          fullName,
          registration,
          roleTitle,
          reasons,
        });
      } else {
        validRows.push(row);
      }
    });

    return { validRows, warningRows, skippedDuplicates };
  }

  public importTechniciansFromRows(
    rows: ImportableTechnicianRow[],
    adminName: string,
    sourceLabel: 'Excel' | 'CSV' = 'Excel',
    options?: { allowValidationWarnings?: boolean },
  ): {
    ok: boolean;
    addedCount: number;
    skippedDuplicates: string[];
    errors: string[];
    message: string;
  } {
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates: [],
        errors: [`Nenhuma linha válida encontrada na planilha ${sourceLabel}.`],
        message: `Nenhuma linha válida encontrada na planilha ${sourceLabel}.`,
      };
    }

    const allowWarnings = Boolean(options?.allowValidationWarnings);
    const currentList = this.state.technicians ?? DEFAULT_TECHNICIANS;
    const existingByReg = new Map(
      currentList.map((t) => [t.registration.trim().toUpperCase(), t]),
    );
    const seenInBatch = new Set<string>();
    const roleTitleUpdatesByReg = new Map<string, string>();
    const createdTechnicians: TechnicianProfile[] = [];
    const skippedDuplicates: string[] = [];
    const errors: string[] = [];
    const nowIso = new Date().toISOString();

    const normalizeActive = (raw: string): boolean => {
      const norm = raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      if (['nao', 'n', 'false', '0', 'no', 'inativo'].includes(norm)) return false;
      return true;
    };

    rows.forEach((row, idx) => {
      const rawName = formatProperCase(row.fullName ?? '');
      const rawReg = (row.registration ?? '').trim().toUpperCase();
      const rawRoleTitle = (row.roleTitle ?? '').trim().replace(/\s+/g, ' ');

      if (!rawName && !rawReg && !rawRoleTitle) return;

      const resolvedName = rawName || (allowWarnings ? `Técnico ${row.rowNumber}` : '');
      const resolvedReg = rawReg || (allowWarnings ? `TEC-${row.rowNumber}` : '');
      const resolvedRoleTitle = rawRoleTitle || (allowWarnings ? 'Manutenção' : '');

      if (seenInBatch.has(resolvedReg)) {
        skippedDuplicates.push(resolvedReg);
        return;
      }

      const existingTech = existingByReg.get(resolvedReg);
      if (existingTech) {
        seenInBatch.add(resolvedReg);
        if (resolvedRoleTitle && resolvedRoleTitle !== existingTech.roleTitle.trim()) {
          roleTitleUpdatesByReg.set(resolvedReg, resolvedRoleTitle);
        } else {
          skippedDuplicates.push(resolvedReg);
        }
        return;
      }

      if (!allowWarnings) {
        const nameCheck = validateFullName(resolvedName);
        if (!nameCheck.valid) {
          errors.push(`Linha ${row.rowNumber} (${resolvedReg || 'sem matrícula'}): ${nameCheck.message}`);
          return;
        }
        const regCheck = validateRegistration(resolvedReg);
        if (!regCheck.valid) {
          errors.push(`Linha ${row.rowNumber} (${resolvedName}): ${regCheck.message}`);
          return;
        }
        if (resolvedRoleTitle.length < 2) {
          errors.push(
            `Linha ${row.rowNumber} (${resolvedReg}): Informe a função do técnico (mínimo 2 caracteres).`,
          );
          return;
        }
      }

      seenInBatch.add(resolvedReg);
      createdTechnicians.push({
        id: `tech-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        fullName: resolvedName,
        registration: resolvedReg,
        roleTitle: resolvedRoleTitle,
        active: normalizeActive(row.activeRaw || ''),
        createdAt: nowIso,
      });
    });

    const updatedRoleCount = roleTitleUpdatesByReg.size;

    if (createdTechnicians.length === 0 && updatedRoleCount === 0) {
      const msg =
        skippedDuplicates.length > 0 && errors.length === 0
          ? `Nenhum técnico novo importado: ${skippedDuplicates.length} matrícula(s) já existiam.`
          : errors[0] ?? 'Nenhum técnico válido encontrado para importação.';
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates,
        errors,
        message: msg,
      };
    }

    const updatedExisting =
      updatedRoleCount > 0
        ? currentList.map((tech) => {
            const nextRoleTitle = roleTitleUpdatesByReg.get(tech.registration.trim().toUpperCase());
            return nextRoleTitle ? { ...tech, roleTitle: nextRoleTitle } : tech;
          })
        : currentList;

    const sampleRegs = [
      ...createdTechnicians.map((t) => t.registration),
      ...Array.from(roleTitleUpdatesByReg.keys()),
    ]
      .slice(0, 5)
      .join(', ');

    const totalAffected = createdTechnicians.length + updatedRoleCount;
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      action: 'GESTÃO_OPERADOR',
      keyCode: 'TECNICOS',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `Importação ${sourceLabel} (${totalAffected})`,
      details: `Cadastro em lote de técnicos via ${sourceLabel}: ${createdTechnicians.length} técnico(s) adicionado(s)${updatedRoleCount > 0 ? `, ${updatedRoleCount} função(ões) atualizada(s)` : ''} (${sampleRegs}${totalAffected > 5 ? '...' : ''})${skippedDuplicates.length > 0 ? ` · ${skippedDuplicates.length} matrícula(s) duplicada(s) ignorada(s)` : ''}.`,
    };

    this.state = {
      ...this.state,
      technicians: [...createdTechnicians, ...updatedExisting],
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    const parts: string[] = [];
    if (createdTechnicians.length > 0) {
      parts.push(`${createdTechnicians.length} técnico(s) cadastrado(s) via ${sourceLabel} com sucesso`);
    }
    if (updatedRoleCount > 0) {
      parts.push(`${updatedRoleCount} técnico(s) atualizado(s) com a função da planilha`);
    }
    if (skippedDuplicates.length > 0) {
      parts.push(`${skippedDuplicates.length} matrícula(s) duplicada(s) ignorada(s)`);
    }
    if (errors.length > 0) {
      parts.push(`${errors.length} linha(s) com erro`);
    }

    return {
      ok: true,
      addedCount: createdTechnicians.length,
      skippedDuplicates,
      errors,
      message: `${parts.join(' · ')}.`,
    };
  }

  public checkoutSpareKeyFromVault(params: {
    keyId: string;
    holderName: string;
    holderRegistration?: string;
    holderPhone?: string;
    reason: string;
    operatorName: string;
  }): { ok: boolean; message: string; key?: VaultKey } {
    const targetKey = this.state.keys.find((k) => k.id === params.keyId);
    if (!targetKey) {
      return { ok: false, message: 'Chave não encontrada.' };
    }
    if (!targetKey.hasSpareKey) {
      return { ok: false, message: `A chave ${targetKey.code} não possui cópia reserva cadastrada no Cofre.` };
    }
    if (targetKey.spareKeyStatus === 'Em Uso (Emergência)') {
      return {
        ok: false,
        message: `A cópia reserva de ${targetKey.code} já está em uso emergencial com ${targetKey.spareHolderName ?? 'outro responsável'}.`,
      };
    }

    const nameCheck = validateFullName(params.holderName);
    if (!nameCheck.valid) return { ok: false, message: nameCheck.message };
    const reasonCheck = validateOccurrenceReason(params.reason);
    if (!reasonCheck.valid) return { ok: false, message: reasonCheck.message };
    const cleanPhone = (params.holderPhone ?? '').trim();
    if (cleanPhone) {
      const phoneCheck = validatePhone(cleanPhone);
      if (!phoneCheck.valid) return { ok: false, message: phoneCheck.message };
    }

    const cleanName = params.holderName.trim().replace(/\s+/g, ' ');
    const cleanReg = (params.holderRegistration ?? '').trim().toUpperCase() || 'EMERGÊNCIA';
    const cleanReason = params.reason.trim();
    const vaultLocation = targetKey.spareVaultLocation?.trim() || 'Cofre';
    const nowIso = new Date().toISOString();

    const updatedKey: VaultKey = {
      ...targetKey,
      spareKeyStatus: 'Em Uso (Emergência)',
      spareHolderName: cleanName,
      spareHolderRegistration: cleanReg,
      spareHolderPhone: cleanPhone || undefined,
      spareReason: cleanReason,
      spareCheckoutAt: nowIso,
      spareCheckedOutBy: params.operatorName,
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'CHAVE_RESERVA',
      keyCode: targetKey.code,
      slotFormatted: targetKey.slotFormatted,
      actorName: params.operatorName,
      requesterName: `${cleanName} (${cleanReg})`,
      details: `Cópia reserva retirada do ${vaultLocation} para uso emergencial (${cleanReason}). Chave principal permanece como ${targetKey.status}.`,
    };

    this.state = {
      ...this.state,
      keys: this.state.keys.map((k) => (k.id === targetKey.id ? updatedKey : k)),
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: `Chave reserva de ${targetKey.code} retirada do ${vaultLocation} para ${cleanName}.`,
      key: updatedKey,
    };
  }

  public returnSpareKeyToVault(
    keyId: string,
    operatorName: string,
  ): { ok: boolean; message: string; key?: VaultKey } {
    const targetKey = this.state.keys.find((k) => k.id === keyId);
    if (!targetKey) {
      return { ok: false, message: 'Chave não encontrada.' };
    }
    if (!targetKey.hasSpareKey || targetKey.spareKeyStatus !== 'Em Uso (Emergência)') {
      return { ok: false, message: `A chave reserva de ${targetKey.code} não está em uso emergencial.` };
    }

    const vaultLocation = targetKey.spareVaultLocation?.trim() || 'Cofre';
    const previousHolder = targetKey.spareHolderName ?? 'Responsável';
    const previousReg = targetKey.spareHolderRegistration ?? '—';
    const nowIso = new Date().toISOString();

    const updatedKey: VaultKey = {
      ...targetKey,
      spareKeyStatus: 'No Cofre',
      spareHolderName: undefined,
      spareHolderRegistration: undefined,
      spareHolderPhone: undefined,
      spareReason: undefined,
      spareCheckoutAt: undefined,
      spareCheckedOutBy: undefined,
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'CHAVE_RESERVA',
      keyCode: targetKey.code,
      slotFormatted: targetKey.slotFormatted,
      actorName: operatorName,
      requesterName: `${previousHolder} (${previousReg})`,
      details: `Cópia reserva devolvida e guardada novamente no ${vaultLocation} após uso emergencial.`,
    };

    this.state = {
      ...this.state,
      keys: this.state.keys.map((k) => (k.id === targetKey.id ? updatedKey : k)),
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: `Chave reserva de ${targetKey.code} devolvida ao ${vaultLocation}.`,
      key: updatedKey,
    };
  }

  public simulateOverdueAlert(): { reservation: KeyReservation; key: VaultKey } {
    const now = Date.now();
    let targetRes = this.state.reservations.find((r) => r.status === 'Em Uso');
    let targetKey = targetRes
      ? this.state.keys.find((k) => k.id === targetRes!.keyId)
      : undefined;

    const toleranceMs = (this.state.overdueToleranceMinutes ?? 15) * 60_000;

    if (targetRes && targetKey) {
      const overdueDueAt = new Date(now - toleranceMs - 60_000).toISOString();
      const updatedReservations = this.state.reservations.map((r) =>
        r.id === targetRes!.id ? { ...r, status: 'Atrasada' as const, dueAt: overdueDueAt } : r,
      );
      const updatedKeys = this.state.keys.map((k) =>
        k.id === targetKey!.id ? { ...k, status: 'Atrasada' as const } : k,
      );
      const updatedRes = updatedReservations.find((r) => r.id === targetRes!.id)!;

      const auditEntry: AuditLogEntry = {
        id: `aud-sim-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: 'ATRASO',
        keyCode: targetKey.code,
        slotFormatted: targetKey.slotFormatted,
        actorName: 'Simulação de Alerta Crítico',
        requesterName: `${updatedRes.requester.fullName} (${updatedRes.requester.registration})`,
        details: `Simulação ativada ultrapassando a tolerância de ${this.state.overdueToleranceMinutes ?? 15} min para ${targetKey.name}.`,
      };

      this.state = {
        ...this.state,
        keys: updatedKeys,
        reservations: updatedReservations,
        auditLogs: [auditEntry, ...this.state.auditLogs],
        highlightedSlotId: targetKey.id,
      };
      this.notify();
      return { reservation: updatedRes, key: { ...targetKey, status: 'Atrasada' } };
    }

    targetKey =
      this.state.keys.find((k) => k.status === 'Disponível') ?? this.state.keys[0];

    const newRes: KeyReservation = {
      id: `res-sim-${Date.now()}`,
      keyId: targetKey.id,
      pin: String(Math.floor(100000 + Math.random() * 900000)),
      requester: {
        fullName: 'Marcos Vinícius Almeida',
        registration: 'MAT-62018',
        department: 'Engenharia de Campo',
        email: 'marcos.almeida@empresa.com.br',
        phone: '(31) 99908-4512',
      },
      pickupAt: new Date(now - 240 * 60_000).toISOString(),
      dueAt: new Date(now - toleranceMs - 45_000).toISOString(),
      actualPickupAt: new Date(now - 235 * 60_000).toISOString(),
      status: 'Atrasada',
      chargeCount: 0,
      createdAt: new Date(now - 260 * 60_000).toISOString(),
    };

    const updatedKeys = this.state.keys.map((k) =>
      k.id === targetKey!.id ? { ...k, status: 'Atrasada' as const } : k,
    );

    const auditEntry: AuditLogEntry = {
      id: `aud-sim-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'ATRASO',
      keyCode: targetKey.code,
      slotFormatted: targetKey.slotFormatted,
      actorName: 'Simulação de Alerta Crítico',
      requesterName: `${newRes.requester.fullName} (${newRes.requester.registration})`,
      details: `Simulação ativada: chave ${targetKey.code} em atraso crítico.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: [newRes, ...this.state.reservations],
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: targetKey.id,
    };
    this.notify();
    return { reservation: newRes, key: { ...targetKey, status: 'Atrasada' } };
  }

  public clearSimulatedOverdueAlerts(actorName: string): {
    ok: boolean;
    count: number;
    message: string;
  } {
    const simReservations = this.state.reservations.filter((r) => r.id.startsWith('res-sim-'));
    if (simReservations.length === 0) {
      return {
        ok: false,
        count: 0,
        message: 'Nenhum teste de alerta simulado encontrado para exclusão.',
      };
    }

    const simKeyIds = new Set(simReservations.map((r) => r.keyId));
    const remainingReservations = this.state.reservations.filter(
      (r) => !r.id.startsWith('res-sim-'),
    );

    const updatedKeys = this.state.keys.map((k) => {
      if (!simKeyIds.has(k.id)) return k;
      const stillOverdue = remainingReservations.some(
        (r) => r.keyId === k.id && r.status === 'Atrasada',
      );
      if (stillOverdue) return { ...k, status: 'Atrasada' as const };
      const stillInUse = remainingReservations.some(
        (r) => r.keyId === k.id && r.status === 'Em Uso',
      );
      if (stillInUse) return { ...k, status: 'Em Uso' as const };
      const stillReserved = remainingReservations.some(
        (r) => r.keyId === k.id && r.status === 'Aprovada',
      );
      if (stillReserved) return { ...k, status: 'Reservada' as const };
      return { ...k, status: 'Disponível' as const };
    });

    const remainingAuditLogs = this.state.auditLogs.filter(
      (a) => !a.id.startsWith('aud-sim-'),
    );

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      action: 'CANCELAMENTO',
      keyCode: 'TESTE-ALERTA',
      slotFormatted: '—',
      actorName,
      requesterName: '—',
      details: `${simReservations.length} teste(s) de alerta de atraso excluído(s) por ${actorName}.`,
    };

    this.state = {
      ...this.state,
      keys: updatedKeys,
      reservations: remainingReservations,
      auditLogs: [auditEntry, ...remainingAuditLogs],
      highlightedSlotId: null,
    };
    this.notify();
    return {
      ok: true,
      count: simReservations.length,
      message: `${simReservations.length} teste(s) de alerta excluído(s) com sucesso.`,
    };
  }

  public addKey(
    params: {
      code: string;
      rfidTag: string;
      cabinet: CabinetId;
      slot: number;
      name: string;
      floor: FloorName;
      sector: string;
      isCritical?: boolean;
      restrictedAccessMode?: RestrictedAccessMode;
      authorizedPeople?: AuthorizedKeyPerson[];
      hasSpareKey?: boolean;
      spareVaultLocation?: string;
      bundleKeys?: string[];
    },
    adminName: string,
  ): { ok: boolean; message: string } {
    const codeCheck = validateKeyCode(params.code);
    if (!codeCheck.valid) return { ok: false, message: codeCheck.message };
    const rfidCheck = validateRfidTag(params.rfidTag);
    if (!rfidCheck.valid) return { ok: false, message: rfidCheck.message };
    const roomCheck = validateRoomName(params.name);
    if (!roomCheck.valid) return { ok: false, message: roomCheck.message };
    const sectorCheck = validateDepartment(params.sector);
    if (!sectorCheck.valid) return { ok: false, message: sectorCheck.message };

    if (!Number.isInteger(params.slot) || params.slot < 1 || params.slot > 2000) {
      return { ok: false, message: 'Número de slot inválido (use entre 1 e 2000).' };
    }

    const normCode = params.code.trim().toUpperCase();
    const normRfid = params.rfidTag.trim().toUpperCase();
    const slotFormatted = formatSlot(params.slot);
    if (this.state.keys.some((k) => k.slot === params.slot)) {
      return { ok: false, message: `O Slot ${slotFormatted} já está ocupado por outra chave.` };
    }
    if (this.state.keys.some((k) => k.code.toUpperCase() === normCode)) {
      return { ok: false, message: `O código ${normCode} já existe no inventário.` };
    }
    if (this.state.keys.some((k) => k.rfidTag.toUpperCase() === normRfid)) {
      return { ok: false, message: `A Tag RFID ${normRfid} já está vinculada a outra chave.` };
    }

    const isCritical = Boolean(params.isCritical);
    const restrictedAccessMode: RestrictedAccessMode | undefined = isCritical
      ? params.restrictedAccessMode ?? 'all'
      : undefined;
    const authorizedPeople: AuthorizedKeyPerson[] | undefined =
      isCritical && restrictedAccessMode === 'authorized_list'
        ? (params.authorizedPeople ?? []).filter((p) => p.fullName.trim().length >= 2)
        : undefined;
    if (isCritical && restrictedAccessMode === 'authorized_list' && (!authorizedPeople || authorizedPeople.length === 0)) {
      return {
        ok: false,
        message: 'Adicione pelo menos 1 pessoa autorizada ou altere a regra de acesso restrito.',
      };
    }
    const hasSpareKey = Boolean(params.hasSpareKey);
    const spareVaultLocation = hasSpareKey
      ? params.spareVaultLocation?.trim().replace(/\s+/g, ' ') || 'Cofre'
      : undefined;
    const bundleKeys = normalizeBundleKeys(params.bundleKeys);
    const newKey: VaultKey = {
      id: `key-${Date.now()}`,
      code: normCode,
      rfidTag: normRfid,
      cabinet: params.cabinet,
      slot: params.slot,
      slotFormatted,
      name: params.name.trim().replace(/\s+/g, ' '),
      floor: params.floor,
      sector: params.sector.trim().replace(/\s+/g, ' '),
      status: 'Disponível',
      isCritical,
      restrictedAccessMode,
      authorizedPeople,
      hasSpareKey,
      spareKeyStatus: hasSpareKey ? 'No Cofre' : undefined,
      spareVaultLocation,
      bundleKeys,
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'CADASTRO_CHAVE',
      keyCode: newKey.code,
      slotFormatted: newKey.slotFormatted,
      actorName: adminName,
      requesterName: '—',
      details: `Nova chave cadastrada: ${newKey.name} (${newKey.floor} · ${newKey.sector}) no Gabinete ${newKey.cabinet} · Slot ${newKey.slotFormatted}${isCritical ? ' · [Chave Crítica / Acesso Restrito]' : ''}${hasSpareKey ? ` · [Reserva no ${spareVaultLocation}]` : ''}${bundleKeys ? ` · [Molho: ${bundleKeys.length} chaves]` : ''}.`,
    };

    this.state = {
      ...this.state,
      keys: [...this.state.keys, newKey].sort((a, b) => a.slot - b.slot),
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: newKey.id,
    };
    this.notify();
    return { ok: true, message: `Chave ${newKey.code} cadastrada no Slot ${slotFormatted}.` };
  }

  public updateKey(
    params: {
      id: string;
      code: string;
      rfidTag: string;
      name: string;
      floor: FloorName;
      sector: string;
      isCritical?: boolean;
      restrictedAccessMode?: RestrictedAccessMode;
      authorizedPeople?: AuthorizedKeyPerson[];
      hasSpareKey?: boolean;
      spareVaultLocation?: string;
      bundleKeys?: string[];
    },
    adminName: string,
  ): { ok: boolean; message: string } {
    const existing = this.state.keys.find((k) => k.id === params.id);
    if (!existing) return { ok: false, message: 'Chave não encontrada.' };

    const codeCheck = validateKeyCode(params.code);
    if (!codeCheck.valid) return { ok: false, message: codeCheck.message };
    const rfidCheck = validateRfidTag(params.rfidTag);
    if (!rfidCheck.valid) return { ok: false, message: rfidCheck.message };
    const roomCheck = validateRoomName(params.name);
    if (!roomCheck.valid) return { ok: false, message: roomCheck.message };
    const sectorCheck = validateDepartment(params.sector);
    if (!sectorCheck.valid) return { ok: false, message: sectorCheck.message };

    const normCode = params.code.trim().toUpperCase();
    const normRfid = params.rfidTag.trim().toUpperCase();
    if (this.state.keys.some((k) => k.id !== existing.id && k.code.toUpperCase() === normCode)) {
      return { ok: false, message: `O código ${normCode} já pertence a outra chave.` };
    }
    if (this.state.keys.some((k) => k.id !== existing.id && k.rfidTag.toUpperCase() === normRfid)) {
      return { ok: false, message: `A Tag RFID ${normRfid} já está vinculada a outra chave.` };
    }

    const nextCritical =
      typeof params.isCritical === 'boolean' ? params.isCritical : Boolean(existing.isCritical);
    const nextRestrictedMode: RestrictedAccessMode | undefined = nextCritical
      ? params.restrictedAccessMode ?? existing.restrictedAccessMode ?? 'all'
      : undefined;
    const nextAuthorizedPeople: AuthorizedKeyPerson[] | undefined =
      nextCritical && nextRestrictedMode === 'authorized_list'
        ? (params.authorizedPeople ?? existing.authorizedPeople ?? []).filter(
            (p) => p.fullName.trim().length >= 2,
          )
        : undefined;
    if (
      nextCritical &&
      nextRestrictedMode === 'authorized_list' &&
      (!nextAuthorizedPeople || nextAuthorizedPeople.length === 0)
    ) {
      return {
        ok: false,
        message: 'Adicione pelo menos 1 pessoa autorizada ou altere a regra de acesso restrito.',
      };
    }
    const nextHasSpare =
      typeof params.hasSpareKey === 'boolean' ? params.hasSpareKey : Boolean(existing.hasSpareKey);
    const nextSpareLocation = nextHasSpare
      ? params.spareVaultLocation?.trim().replace(/\s+/g, ' ') ||
        existing.spareVaultLocation ||
        'Cofre'
      : undefined;
    const nextBundleKeys =
      params.bundleKeys !== undefined
        ? normalizeBundleKeys(params.bundleKeys)
        : existing.bundleKeys;

    const updatedKey: VaultKey = {
      ...existing,
      code: normCode,
      rfidTag: normRfid,
      name: params.name.trim().replace(/\s+/g, ' '),
      floor: params.floor,
      sector: params.sector.trim().replace(/\s+/g, ' '),
      isCritical: nextCritical,
      restrictedAccessMode: nextRestrictedMode,
      authorizedPeople: nextAuthorizedPeople,
      hasSpareKey: nextHasSpare,
      spareKeyStatus: nextHasSpare ? existing.spareKeyStatus ?? 'No Cofre' : undefined,
      spareVaultLocation: nextSpareLocation,
      bundleKeys: nextBundleKeys,
      ...(nextHasSpare
        ? {}
        : {
            spareHolderName: undefined,
            spareHolderRegistration: undefined,
            spareHolderPhone: undefined,
            spareReason: undefined,
            spareCheckoutAt: undefined,
            spareCheckedOutBy: undefined,
          }),
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'EDIÇÃO_CHAVE',
      keyCode: updatedKey.code,
      slotFormatted: updatedKey.slotFormatted,
      actorName: adminName,
      requesterName: '—',
      details: `Dados da chave atualizados: ${updatedKey.code} (${updatedKey.name} · ${updatedKey.floor} · ${updatedKey.sector})${nextCritical ? ' · [Chave Crítica / Acesso Restrito]' : ''}${nextHasSpare ? ` · [Reserva no ${nextSpareLocation}]` : ''}${nextBundleKeys ? ` · [Molho: ${nextBundleKeys.length} chaves]` : ''}.`,
    };

    this.state = {
      ...this.state,
      keys: this.state.keys.map((k) => (k.id === existing.id ? updatedKey : k)),
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: updatedKey.id,
    };
    this.notify();
    return { ok: true, message: `Chave ${updatedKey.code} atualizada com sucesso.` };
  }

  public deleteKey(keyId: string, adminName: string): { ok: boolean; message: string } {
    const target = this.state.keys.find((k) => k.id === keyId);
    if (!target) return { ok: false, message: 'Chave não encontrada.' };
    const hasActiveRes = this.state.reservations.some(
      (r) =>
        r.keyId === keyId &&
        (r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada'),
    );
    if (
      hasActiveRes ||
      target.status === 'Em Uso' ||
      target.status === 'Atrasada' ||
      target.status === 'Reservada'
    ) {
      return {
        ok: false,
        message:
          'Não é possível excluir uma chave que possui reserva ativa, está em uso ou em atraso.',
      };
    }

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'EXCLUSÃO_CHAVE',
      keyCode: target.code,
      slotFormatted: target.slotFormatted,
      actorName: adminName,
      requesterName: '—',
      details: `Chave ${target.code} (${target.name} · ${target.floor}) removida do inventário pelo administrador.`,
    };

    this.state = {
      ...this.state,
      keys: this.state.keys.filter((k) => k.id !== keyId),
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId:
        this.state.highlightedSlotId === keyId ? null : this.state.highlightedSlotId,
    };
    this.notify();
    return { ok: true, message: `Chave ${target.code} removida com sucesso.` };
  }

  public deleteAllKeys(adminName: string): {
    ok: boolean;
    deletedCount: number;
    canceledReservationsCount: number;
    message: string;
  } {
    const deletedCount = this.state.keys.length;
    if (deletedCount === 0) {
      return {
        ok: false,
        deletedCount: 0,
        canceledReservationsCount: 0,
        message: 'Não há chaves cadastradas no claviculário para excluir.',
      };
    }

    const deletedIds = new Set(this.state.keys.map((k) => k.id));
    const now = new Date().toISOString();
    let canceledReservationsCount = 0;

    const updatedReservations = this.state.reservations.map((res) => {
      const isOpen =
        res.status === 'Aprovada' ||
        res.status === 'Em Uso' ||
        res.status === 'Atrasada';
      if (isOpen && deletedIds.has(res.keyId)) {
        canceledReservationsCount += 1;
        return {
          ...res,
          status: 'Cancelada' as const,
          returnedAt: res.returnedAt ?? now,
        };
      }
      return res;
    });

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: now,
      action: 'EXCLUSÃO_CHAVE',
      keyCode: 'LOTE-TODAS',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Exclusão em Lote',
      details: `Exclusão total do inventário: ${deletedCount} chave(s) removida(s)${
        canceledReservationsCount > 0
          ? ` e ${canceledReservationsCount} reserva(s)/empréstimo(s) ativo(s) encerrado(s)`
          : ''
      }.`,
    };

    this.state = {
      ...this.state,
      keys: [],
      reservations: updatedReservations,
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: null,
    };
    this.notify();

    return {
      ok: true,
      deletedCount,
      canceledReservationsCount,
      message: `${deletedCount} chave(s) excluída(s) com sucesso${
        canceledReservationsCount > 0
          ? ` (${canceledReservationsCount} reserva(s)/empréstimo(s) ativo(s) encerrado(s))`
          : ''
      }.`,
    };
  }

  public clearMovementHistory(_adminName: string): {
    ok: boolean;
    clearedAuditCount: number;
    clearedReservationCount: number;
    message: string;
  } {
    const clearedAuditCount = this.state.auditLogs.length;
    const activeReservations = this.state.reservations.filter(
      (r) => r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada',
    );
    const clearedReservationCount = this.state.reservations.length - activeReservations.length;

    if (clearedAuditCount === 0 && clearedReservationCount === 0) {
      return {
        ok: false,
        clearedAuditCount: 0,
        clearedReservationCount: 0,
        message: 'Não há histórico de movimentações para limpar.',
      };
    }

    this.state = {
      ...this.state,
      auditLogs: [],
      reservations: activeReservations,
    };
    this.notify();

    return {
      ok: true,
      clearedAuditCount,
      clearedReservationCount,
      message: `Histórico limpo: ${clearedAuditCount} registro(s) de auditoria e ${clearedReservationCount} movimentação(ões) encerrada(s) removida(s).`,
    };
  }

  public upsertOperator(
    operator: Omit<OperatorUser, 'id' | 'createdAt'> & { id?: string },
    adminName: string,
  ): { ok: boolean; message: string } {
    const resolvedPassword =
      operator.pin.trim() || (!operator.id ? generateOperatorPassword() : '');
    const nameCheck = validateFullName(operator.fullName);
    if (!nameCheck.valid) return { ok: false, message: nameCheck.message };
    const regCheck = validateRegistration(operator.registration);
    if (!regCheck.valid) return { ok: false, message: regCheck.message };
    const pinCheck = validateOperatorPassword(resolvedPassword);
    if (!pinCheck.valid) return { ok: false, message: pinCheck.message };
    if (operator.email.trim()) {
      const emailCheck = validateEmail(operator.email);
      if (!emailCheck.valid) return { ok: false, message: emailCheck.message };
    }

    const sanitizedSchedule = operator.workSchedule
      ? sanitizeWorkSchedule(operator.workSchedule)
      : buildDefaultScheduleFromLegacyShift(operator.shift);
    const scheduleValidation = validateWorkSchedule(sanitizedSchedule);
    if (!scheduleValidation.valid) {
      return { ok: false, message: scheduleValidation.message ?? 'Escala de trabalho inválida.' };
    }
    const derivedShift = formatScheduleSummary(sanitizedSchedule, operator.shift);

    const isEdit = Boolean(operator.id);
    const duplicateReg = this.state.operators.some(
      (o) =>
        o.registration.toUpperCase() === operator.registration.trim().toUpperCase() &&
        o.id !== operator.id,
    );
    if (duplicateReg) {
      return { ok: false, message: 'Já existe um operador cadastrado com esta matrícula.' };
    }

    if (isEdit) {
      const otherActiveAdmins = this.state.operators.filter(
        (o) => o.id !== operator.id && o.role === 'Administrador' && o.active,
      ).length;
      const keepsActiveAdmin = operator.role === 'Administrador' && operator.active;
      if (otherActiveAdmins === 0 && !keepsActiveAdmin) {
        return {
          ok: false,
          message:
            'É obrigatório manter pelo menos 1 Administrador ativo no sistema para evitar bloqueio de acesso.',
        };
      }
    }

    const cleanFullName = formatProperCase(operator.fullName);
    const cleanRoleTitle = (operator.roleTitle ?? '').trim().replace(/\s+/g, ' ');
    if (cleanRoleTitle && cleanRoleTitle.length < 2) {
      return { ok: false, message: 'Informe uma função válida (mínimo 2 caracteres).' };
    }

    const nowIso = new Date().toISOString();
    let updatedOperators: OperatorUser[];

    if (isEdit) {
      updatedOperators = this.state.operators.map((o) =>
        o.id === operator.id
          ? {
              ...o,
              fullName: cleanFullName,
              registration: operator.registration.trim().toUpperCase(),
              email: operator.email.trim(),
              shift: derivedShift,
              workSchedule: sanitizedSchedule,
              role: operator.role,
              roleTitle: cleanRoleTitle || undefined,
              pin: resolvedPassword,
              active: operator.active,
            }
          : o,
      );
    } else {
      const created: OperatorUser = {
        id: `op-${Date.now()}`,
        fullName: cleanFullName,
        registration: operator.registration.trim().toUpperCase(),
        email: operator.email.trim(),
        shift: derivedShift,
        workSchedule: sanitizedSchedule,
        role: operator.role,
        roleTitle: cleanRoleTitle || undefined,
        pin: resolvedPassword,
        active: operator.active,
        createdAt: nowIso,
      };
      updatedOperators = [created, ...this.state.operators];
    }

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `${cleanFullName} (${operator.registration.trim().toUpperCase()})`,
      details: isEdit
        ? `Dados e escala do operador atualizados (${operator.role} · ${derivedShift}).`
        : `Novo operador cadastrado (${operator.role} · ${derivedShift}).`,
    };

    this.state = {
      ...this.state,
      operators: updatedOperators,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: isEdit ? 'Operador atualizado com sucesso.' : 'Novo operador cadastrado com sucesso.',
    };
  }

  public previewImportOperatorsFromRows(rows: ImportableOperatorRow[]): {
    validRows: ImportableOperatorRow[];
    warningRows: {
      row: ImportableOperatorRow;
      rowNumber: number;
      fullName: string;
      registration: string;
      roleTitle: string;
      email: string;
      pin: string;
      reasons: string[];
    }[];
    skippedDuplicates: string[];
  } {
    const validRows: ImportableOperatorRow[] = [];
    const warningRows: {
      row: ImportableOperatorRow;
      rowNumber: number;
      fullName: string;
      registration: string;
      roleTitle: string;
      email: string;
      pin: string;
      reasons: string[];
    }[] = [];
    const skippedDuplicates: string[] = [];

    if (!Array.isArray(rows) || rows.length === 0) {
      return { validRows, warningRows, skippedDuplicates };
    }

    const existingRegs = new Set(
      this.state.operators.map((o) => o.registration.trim().toUpperCase()),
    );

    rows.forEach((row) => {
      const fullName = (row.fullName ?? '').trim().replace(/\s+/g, ' ');
      const registration = (row.registration ?? '').trim().toUpperCase();
      const roleTitle = (row.roleTitle ?? '').trim().replace(/\s+/g, ' ');
      const email = (row.email ?? '').trim();
      const pin = (row.pin ?? '').trim();

      if (!fullName && !registration && !email && !pin) return;

      if (registration && existingRegs.has(registration)) {
        skippedDuplicates.push(registration);
        return;
      }

      if (registration) existingRegs.add(registration);

      const reasons: string[] = [];
      const nameCheck = validateFullName(fullName);
      if (!nameCheck.valid && nameCheck.message) reasons.push(nameCheck.message);
      const regCheck = validateRegistration(registration);
      if (!regCheck.valid && regCheck.message) reasons.push(regCheck.message);
      if (email) {
        const emailCheck = validateEmail(email);
        if (!emailCheck.valid && emailCheck.message) reasons.push(emailCheck.message);
      }
      if (pin) {
        const pinCheck = validateOperatorPassword(pin);
        if (!pinCheck.valid && pinCheck.message) reasons.push(pinCheck.message);
      }

      if (reasons.length > 0) {
        warningRows.push({
          row,
          rowNumber: row.rowNumber,
          fullName,
          registration,
          roleTitle,
          email,
          pin,
          reasons,
        });
      } else {
        validRows.push(row);
      }
    });

    return { validRows, warningRows, skippedDuplicates };
  }

  public importOperatorsFromRows(
    rows: ImportableOperatorRow[],
    adminName: string,
    sourceLabel: 'Excel' | 'CSV' = 'Excel',
    options?: { allowValidationWarnings?: boolean },
  ): {
    ok: boolean;
    addedCount: number;
    skippedDuplicates: string[];
    errors: string[];
    message: string;
  } {
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates: [],
        errors: [`Nenhuma linha válida encontrada na planilha ${sourceLabel}.`],
        message: `Nenhuma linha válida encontrada na planilha ${sourceLabel}.`,
      };
    }

    const allowWarnings = Boolean(options?.allowValidationWarnings);
    const existingOperatorByReg = new Map(
      this.state.operators.map((o) => [o.registration.trim().toUpperCase(), o]),
    );
    const seenInBatch = new Set<string>();
    const roleTitleUpdatesByReg = new Map<string, string>();
    const createdOperators: OperatorUser[] = [];
    const skippedDuplicates: string[] = [];
    const errors: string[] = [];
    const nowIso = new Date().toISOString();

    const normalizeRole = (raw: string): OperatorAccessRole => {
      const norm = raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      if (norm.includes('admin') || norm === 'adm') return 'Administrador';
      return 'Operador';
    };

    const normalizeShift = (raw: string): OperatorShift => {
      const norm = raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      if (norm.includes('noturno') || norm.includes('22')) return 'Noturno (22h-06h)';
      if (norm.includes('tarde') || norm.includes('14') || norm.includes('vespertino')) {
        return 'Tarde (14h-22h)';
      }
      if (norm.includes('manha') || norm.includes('06')) return 'Manhã (06h-14h)';
      return 'Comercial (08h-17h)';
    };

    const normalizeActive = (raw: string): boolean => {
      const norm = raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      if (['nao', 'n', 'false', '0', 'no', 'inativo'].includes(norm)) return false;
      return true;
    };

    rows.forEach((row, idx) => {
      const rawName = formatProperCase(row.fullName ?? '');
      const rawReg = (row.registration ?? '').trim().toUpperCase();
      const rawEmail = (row.email ?? '').trim();
      const rawPin = (row.pin ?? '').trim();
      const rawRoleTitle = (row.roleTitle ?? '').trim().replace(/\s+/g, ' ');

      if (!rawName && !rawReg && !rawEmail && !rawPin) return;

      const resolvedName = rawName || (allowWarnings ? `Operador ${row.rowNumber}` : '');
      const resolvedReg = rawReg || (allowWarnings ? `OP-${row.rowNumber}` : '');
      const resolvedEmail = rawEmail;
      const resolvedPin = rawPin || generateOperatorPassword();

      if (seenInBatch.has(resolvedReg)) {
        skippedDuplicates.push(resolvedReg);
        return;
      }

      const existingOp = existingOperatorByReg.get(resolvedReg);
      if (existingOp) {
        seenInBatch.add(resolvedReg);
        if (rawRoleTitle && rawRoleTitle !== (existingOp.roleTitle ?? '').trim()) {
          roleTitleUpdatesByReg.set(resolvedReg, rawRoleTitle);
        } else {
          skippedDuplicates.push(resolvedReg);
        }
        return;
      }

      if (!allowWarnings) {
        const nameCheck = validateFullName(resolvedName);
        if (!nameCheck.valid) {
          errors.push(`Linha ${row.rowNumber} (${resolvedReg || 'sem matrícula'}): ${nameCheck.message}`);
          return;
        }
        const regCheck = validateRegistration(resolvedReg);
        if (!regCheck.valid) {
          errors.push(`Linha ${row.rowNumber} (${resolvedName}): ${regCheck.message}`);
          return;
        }
        if (resolvedEmail) {
          const emailCheck = validateEmail(resolvedEmail);
          if (!emailCheck.valid) {
            errors.push(`Linha ${row.rowNumber} (${resolvedReg}): ${emailCheck.message}`);
            return;
          }
        }
        const pinCheck = validateOperatorPassword(resolvedPin);
        if (!pinCheck.valid) {
          errors.push(`Linha ${row.rowNumber} (${resolvedReg}): ${pinCheck.message}`);
          return;
        }
      }

      seenInBatch.add(resolvedReg);
      const baseShift = normalizeShift(row.shiftRaw || '');
      const workSchedule = sanitizeWorkSchedule(buildDefaultScheduleFromLegacyShift(baseShift));
      const derivedShift = formatScheduleSummary(workSchedule, baseShift);

      createdOperators.push({
        id: `op-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        fullName: resolvedName,
        registration: resolvedReg,
        email: resolvedEmail,
        shift: derivedShift,
        workSchedule,
        role: normalizeRole(row.roleRaw || ''),
        roleTitle: rawRoleTitle || undefined,
        pin: resolvedPin,
        active: normalizeActive(row.activeRaw || ''),
        createdAt: nowIso,
      });
    });

    const updatedRoleCount = roleTitleUpdatesByReg.size;

    if (createdOperators.length === 0 && updatedRoleCount === 0) {
      const msg =
        skippedDuplicates.length > 0 && errors.length === 0
          ? `Nenhum operador novo importado: ${skippedDuplicates.length} matrícula(s) já existiam.`
          : errors[0] ?? 'Nenhum operador válido encontrado para importação.';
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates,
        errors,
        message: msg,
      };
    }

    const updatedExistingOperators =
      updatedRoleCount > 0
        ? this.state.operators.map((op) => {
            const nextRoleTitle = roleTitleUpdatesByReg.get(op.registration.trim().toUpperCase());
            return nextRoleTitle ? { ...op, roleTitle: nextRoleTitle } : op;
          })
        : this.state.operators;

    const sampleRegs = [
      ...createdOperators.map((o) => o.registration),
      ...Array.from(roleTitleUpdatesByReg.keys()),
    ]
      .slice(0, 5)
      .join(', ');

    const totalAffected = createdOperators.length + updatedRoleCount;
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `Importação ${sourceLabel} (${totalAffected})`,
      details: `Cadastro em lote via ${sourceLabel}: ${createdOperators.length} operador(es) adicionado(s)${updatedRoleCount > 0 ? `, ${updatedRoleCount} função(ões) atualizada(s)` : ''} (${sampleRegs}${totalAffected > 5 ? '...' : ''})${skippedDuplicates.length > 0 ? ` · ${skippedDuplicates.length} matrícula(s) duplicada(s) ignorada(s)` : ''}.`,
    };

    this.state = {
      ...this.state,
      operators: [...createdOperators, ...updatedExistingOperators],
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    const parts: string[] = [];
    if (createdOperators.length > 0) {
      parts.push(`${createdOperators.length} operador(es) cadastrado(s) via ${sourceLabel} com sucesso`);
    }
    if (updatedRoleCount > 0) {
      parts.push(`${updatedRoleCount} operador(es) atualizado(s) com a função da planilha`);
    }
    if (skippedDuplicates.length > 0) {
      parts.push(`${skippedDuplicates.length} matrícula(s) duplicada(s) ignorada(s)`);
    }
    if (errors.length > 0) {
      parts.push(`${errors.length} linha(s) com erro`);
    }

    return {
      ok: true,
      addedCount: createdOperators.length,
      skippedDuplicates,
      errors,
      message: `${parts.join(' · ')}.`,
    };
  }

  public updateOperatorSchedule(
    operatorId: string,
    schedule: OperatorWorkSchedule,
    adminName: string,
  ): { ok: boolean; message: string } {
    const target = this.state.operators.find((o) => o.id === operatorId);
    if (!target) return { ok: false, message: 'Operador não encontrado.' };

    const sanitized = sanitizeWorkSchedule(schedule);
    const check = validateWorkSchedule(sanitized);
    if (!check.valid) {
      return { ok: false, message: check.message ?? 'Configuração de escala inválida.' };
    }

    const nextShiftLabel = formatScheduleSummary(sanitized);
    const updatedOperators = this.state.operators.map((o) =>
      o.id === operatorId
        ? { ...o, workSchedule: sanitized, shift: nextShiftLabel }
        : o,
    );

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `${target.fullName} (${target.registration})`,
      details: `Horário/Escala configurado para ${nextShiftLabel}${
        sanitized.restrictAccessOutsideSchedule ? ' (acesso restrito ao turno)' : ''
      }.`,
    };

    this.state = {
      ...this.state,
      operators: updatedOperators,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: `Escala de ${target.fullName} atualizada: ${nextShiftLabel}.`,
    };
  }

  public bulkApplyOperatorSchedule(
    operatorIds: string[],
    schedule: OperatorWorkSchedule,
    adminName: string,
  ): { ok: boolean; message: string } {
    const idSet = new Set(operatorIds);
    if (idSet.size === 0) {
      return { ok: false, message: 'Selecione ao menos um operador para aplicar a escala.' };
    }

    const sanitized = sanitizeWorkSchedule(schedule);
    const check = validateWorkSchedule(sanitized);
    if (!check.valid) {
      return { ok: false, message: check.message ?? 'Configuração de escala inválida.' };
    }

    const nextShiftLabel = formatScheduleSummary(sanitized);
    const updatedNames: string[] = [];
    const updatedOperators = this.state.operators.map((o) => {
      if (!idSet.has(o.id)) return o;
      updatedNames.push(o.fullName);
      return { ...o, workSchedule: sanitized, shift: nextShiftLabel };
    });

    if (updatedNames.length === 0) {
      return { ok: false, message: 'Nenhum operador selecionado foi encontrado.' };
    }

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `${updatedNames.length} operador(es)`,
      details: `Escala em lote aplicada (${nextShiftLabel}) para: ${updatedNames.join(', ')}.`,
    };

    this.state = {
      ...this.state,
      operators: updatedOperators,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: `Escala "${nextShiftLabel}" aplicada a ${updatedNames.length} operador(es).`,
    };
  }

  public deleteOperator(operatorId: string, adminName: string): { ok: boolean; message: string } {
    const target = this.state.operators.find((o) => o.id === operatorId);
    if (!target) return { ok: false, message: 'Operador não encontrado.' };

    const remainingActiveAdmins = this.state.operators.filter(
      (o) => o.id !== operatorId && o.role === 'Administrador' && o.active,
    ).length;
    if (remainingActiveAdmins < 1) {
      return {
        ok: false,
        message: 'É obrigatório manter pelo menos 1 Administrador ativo no sistema.',
      };
    }

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `${target.fullName} (${target.registration})`,
      details: `Operador removido do controle de acesso.`,
    };

    this.state = {
      ...this.state,
      operators: this.state.operators.filter((o) => o.id !== operatorId),
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return { ok: true, message: `Operador ${target.fullName} removido.` };
  }

  public updateOverdueTolerance(minutes: number, adminName: string): { ok: boolean; message: string } {
    const validMins = Math.max(0, Math.min(180, minutes));
    const nowIso = new Date().toISOString();

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Configuração de Tolerância',
      details: `Tolerância de atraso alterada para ${validMins} minutos.`,
    };

    this.state = {
      ...this.state,
      overdueToleranceMinutes: validMins,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return { ok: true, message: `Tolerância de atraso atualizada para ${validMins} minutos.` };
  }

  public updateQrRequirement(
    required: boolean,
    adminName: string,
  ): { ok: boolean; message: string } {
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Política de QR Code',
      details: `Leitura obrigatória do QR Code na retirada e devolução ${
        required ? 'ativada' : 'desativada'
      } pelo administrador.`,
    };

    this.state = {
      ...this.state,
      requireQrCodeForMovement: required,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: required
        ? 'Leitura obrigatória do QR Code ativada para retiradas e recebimentos.'
        : 'Leitura obrigatória do QR Code desativada. Movimentações diretas liberadas.',
    };
  }

  public updateOperatorPortalVisibility(
    config: { showDashboard: boolean; showRequester: boolean },
    adminName: string,
  ): { ok: boolean; message: string } {
    const showDashboard = Boolean(config.showDashboard);
    const showRequester = Boolean(config.showRequester);

    const enabledLabels: string[] = [];
    if (showDashboard) enabledLabels.push('Dashboard');
    if (showRequester) enabledLabels.push('Solicitante');

    const statusSummary =
      enabledLabels.length > 0
        ? `Liberado para operadores: ${enabledLabels.join(' e ')}.`
        : 'Dashboard e Solicitante ocultos para operadores (somente Operador ativo).';

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Permissões de Páginas dos Operadores',
      details: `Dashboard: ${showDashboard ? 'Habilitado' : 'Desabilitado'} · Solicitante: ${
        showRequester ? 'Habilitado' : 'Desabilitado'
      }.`,
    };

    this.state = {
      ...this.state,
      operatorCanAccessDashboard: showDashboard,
      operatorCanAccessRequester: showRequester,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: `Permissões de acesso atualizadas. ${statusSummary}`,
    };
  }

  public updateNotificationServersConfig(
    config: NotificationServersConfig,
    adminName: string,
  ): { ok: boolean; message: string } {
    const validation = validateNotificationServersConfig(config);
    if (!validation.valid) {
      return {
        ok: false,
        message: validation.firstError ?? 'Verifique os campos de configuração dos servidores.',
      };
    }

    const sanitized = sanitizeNotificationServersConfig(config);
    const activeChannels: string[] = [];
    if (sanitized.smtp.enabled) activeChannels.push('E-mail (SMTP)');
    if (sanitized.whatsapp.enabled) activeChannels.push('WhatsApp API');
    if (sanitized.webhook.enabled) activeChannels.push('Webhook HTTP');
    if (sanitized.sms.enabled) activeChannels.push('Gateway SMS');

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Servidores de Cobrança',
      details:
        activeChannels.length > 0
          ? `Servidores de cobrança atualizados (${activeChannels.join(', ')} · Disparo automático: ${
              sanitized.policy.autoSendOnOverdue ? 'Ativo' : 'Manual'
            }).`
          : 'Configurações dos servidores de cobrança salvas (nenhum canal externo ativo no momento).',
    };

    this.state = {
      ...this.state,
      notificationServers: sanitized,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message:
        activeChannels.length > 0
          ? `Configurações de servidores salvas (${activeChannels.join(', ')}).`
          : 'Preferências dos servidores salvas.',
    };
  }

  public updateCompanyLogo(
    logoDataUrl: string | null,
    adminName: string,
    extractedColors: string[] = [],
  ): { ok: boolean; message: string } {
    const nowIso = new Date().toISOString();
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Identidade Visual',
      details: logoDataUrl
        ? 'Logotipo corporativo atualizado pelo administrador.'
        : 'Logotipo corporativo restaurado para o padrão do sistema.',
    };

    this.state = {
      ...this.state,
      companyLogo: logoDataUrl,
      logoExtractedColors: logoDataUrl ? extractedColors : [],
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: logoDataUrl
        ? 'Logotipo salvo e aplicado em todo o sistema.'
        : 'Logotipo removido com sucesso.',
    };
  }

  public updateCompanyIdentity(
    params: { companyName: string; showCompanyName: boolean },
    adminName: string,
  ): { ok: boolean; message: string } {
    const cleanName = params.companyName.trim().replace(/\s+/g, ' ');
    if (cleanName) {
      const companyCheck = validateCompanyName(cleanName);
      if (!companyCheck.valid) return { ok: false, message: companyCheck.message };
    }
    const showCompanyName = Boolean(params.showCompanyName && cleanName);

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Identidade Visual',
      details: showCompanyName
        ? `Exibição do nome da empresa ativada: "${cleanName}".`
        : 'Exibição do nome da empresa desativada (somente ClaviTech).',
    };

    this.state = {
      ...this.state,
      companyName: cleanName,
      showCompanyName,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: showCompanyName
        ? `Nome da empresa "${cleanName}" salvo e exibido no sistema.`
        : 'Preferência salva: apenas a marca ClaviTech será exibida.',
    };
  }

  public updateLogoExtractedColors(colors: string[]): void {
    this.state = {
      ...this.state,
      logoExtractedColors: colors,
    };
    this.notify();
  }

  public updateThemePalette(palette: ThemePalette, adminName: string): { ok: boolean; message: string } {
    const nowIso = new Date().toISOString();
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Paleta de Cores',
      details: `Paleta visual alterada para "${palette.name}" (${palette.primary}).`,
    };

    this.state = {
      ...this.state,
      themePalette: palette,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: `Paleta "${palette.name}" aplicada em todo o sistema.`,
    };
  }

  public updateStructureConfig(
    config: BuildingStructureConfig,
    adminName: string,
  ): { ok: boolean; message: string } {
    const floorCount = Math.max(1, Math.min(50, Math.round(config.floorCount)));
    const includeGroundFloor = Boolean(config.includeGroundFloor);
    const garageEnabled = Boolean(config.garageEnabled);
    const garageFloorCount = Math.max(1, Math.min(20, Math.round(config.garageFloorCount)));
    const garageTopIsPlaza = Boolean(config.garageTopIsPlaza);
    const garagePlazaLabel = config.garagePlazaLabel.trim() || 'Praça';
    const cabinetCount = Math.max(1, Math.min(10, Math.round(config.cabinetCount)));
    const slotsPerCabinet = Math.max(1, Math.min(500, Math.round(config.slotsPerCabinet)));
    const cabinetIds = buildCabinetIds(cabinetCount);
    const normalizedCabinetSlots: Record<string, number> = {};
    let hasCustomCabinetSlots = false;
    if (config.cabinetSlots) {
      for (const id of cabinetIds) {
        const val = config.cabinetSlots[id];
        if (typeof val === 'number' && Number.isFinite(val)) {
          const clamped = Math.max(1, Math.min(500, Math.round(val)));
          normalizedCabinetSlots[id] = clamped;
          if (clamped !== slotsPerCabinet) hasCustomCabinetSlots = true;
        }
      }
    }

    const prevConfig = this.state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
    const nextConfig: BuildingStructureConfig = {
      floorCount,
      includeGroundFloor,
      garageEnabled,
      garageFloorCount,
      garageTopIsPlaza,
      garagePlazaLabel,
      cabinetCount,
      slotsPerCabinet,
      ...(hasCustomCabinetSlots ? { cabinetSlots: normalizedCabinetSlots } : {}),
    };

    const { sedeFloors, garageFloors, allFloors: newFloors } = buildBuildingFloors(nextConfig);
    const targetCapacity = getTotalCapacity(nextConfig);
    const cabinetsChanged =
      cabinetCount !== prevConfig.cabinetCount ||
      slotsPerCabinet !== prevConfig.slotsPerCabinet ||
      JSON.stringify(nextConfig.cabinetSlots ?? {}) !==
        JSON.stringify(prevConfig.cabinetSlots ?? {});
    const floorsChanged =
      floorCount !== prevConfig.floorCount ||
      includeGroundFloor !== prevConfig.includeGroundFloor ||
      garageEnabled !== prevConfig.garageEnabled ||
      garageFloorCount !== prevConfig.garageFloorCount ||
      garageTopIsPlaza !== prevConfig.garageTopIsPlaza ||
      garagePlazaLabel !== prevConfig.garagePlazaLabel;

    if (cabinetsChanged) {
      const removedKeyIds = new Set(
        this.state.keys.filter((k) => k.slot > targetCapacity).map((k) => k.id),
      );

      const activeBlocking = this.state.reservations.filter(
        (r) =>
          removedKeyIds.has(r.keyId) &&
          (r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada'),
      );

      if (activeBlocking.length > 0) {
        return {
          ok: false,
          message: `Não foi possível reduzir para ${cabinetCount} gabinete(s): existem ${activeBlocking.length} chave(s) em uso ou reservadas nos slots removidos.`,
        };
      }
    }

    let nextKeys: VaultKey[];

    if (!cabinetsChanged) {
      const total = Math.max(1, this.state.keys.length);
      nextKeys = this.state.keys.map((k) => {
        const mappedFloor = floorsChanged
          ? getFloorBySlot(k.slot, total, newFloors)
          : newFloors.includes(k.floor)
            ? k.floor
            : getFloorBySlot(k.slot, total, newFloors);

        if (mappedFloor === k.floor) return k;
        const template = getTemplateForFloor(k.slot, mappedFloor, newFloors);
        return {
          ...k,
          floor: mappedFloor,
          name: isGarageFloor(mappedFloor) || isGarageFloor(k.floor) ? template.name : k.name,
          sector: isGarageFloor(mappedFloor) || isGarageFloor(k.floor) ? template.sector : k.sector,
        };
      });
    } else {
      const existingBySlot = new Map<number, VaultKey>();
      this.state.keys.forEach((k) => {
        if (k.slot <= targetCapacity) {
          const mappedFloor = floorsChanged
            ? getFloorBySlot(k.slot, targetCapacity, newFloors)
            : newFloors.includes(k.floor)
              ? k.floor
              : getFloorBySlot(k.slot, targetCapacity, newFloors);
          const template = getTemplateForFloor(k.slot, mappedFloor, newFloors);
          existingBySlot.set(k.slot, {
            ...k,
            cabinet: getCabinetBySlot(k.slot, nextConfig),
            floor: mappedFloor,
            name:
              mappedFloor !== k.floor && (isGarageFloor(mappedFloor) || isGarageFloor(k.floor))
                ? template.name
                : k.name,
            sector:
              mappedFloor !== k.floor && (isGarageFloor(mappedFloor) || isGarageFloor(k.floor))
                ? template.sector
                : k.sector,
          });
        }
      });

      nextKeys = [];
      for (let slot = 1; slot <= targetCapacity; slot++) {
        const existing = existingBySlot.get(slot);
        if (existing) {
          nextKeys.push(existing);
        } else {
          nextKeys.push(
            createKeyForSlot(slot, slotsPerCabinet, targetCapacity, newFloors),
          );
          nextKeys[nextKeys.length - 1].cabinet = getCabinetBySlot(slot, nextConfig);
        }
      }
    }

    const cabIds = buildCabinetIds(cabinetCount);
    const garageSummary = garageEnabled
      ? ` + Garagem: ${garageFloors.length} pav.${garageTopIsPlaza ? ` (${garagePlazaLabel})` : ''}`
      : ' (sem Garagem)';

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'GESTÃO_OPERADOR',
      keyCode: 'SISTEMA',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Estrutura Predial',
      details: `Estrutura atualizada: Sede ${sedeFloors.length} andar(es)${garageSummary} e ${cabinetCount} gabinete(s) (${cabIds.join(', ')}, ${nextKeys.length} chaves).`,
    };

    this.state = {
      ...this.state,
      keys: nextKeys,
      structureConfig: nextConfig,
      highlightedSlotId: null,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      message: `Configuração salva: Sede (${sedeFloors.length} andares)${garageEnabled ? ` + Garagem (${garageFloors.length} pavimentos)` : ''} e ${cabinetCount} gabinete(s).`,
    };
  }

  public executeQuickOperation(
    rawInput: string,
    operatorName: string,
    options?: { justification?: string },
  ): {
    ok: boolean;
    action?: 'release' | 'return';
    key?: VaultKey;
    reservation?: KeyReservation;
    requiresJustification?: boolean;
    message: string;
  } {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return {
        ok: false,
        message: 'Bipe o QR Code da chave ou digite um PIN de 6 dígitos.',
      };
    }

    if (/^\d{6}$/.test(trimmed)) {
      const activeLoanByPin = this.state.reservations.find(
        (r) => r.pin === trimmed && (r.status === 'Em Uso' || r.status === 'Atrasada'),
      );
      if (activeLoanByPin) {
        const key = this.state.keys.find((k) => k.id === activeLoanByPin.keyId);
        if (!key) return { ok: false, message: 'Chave vinculada ao PIN não encontrada.' };
        const result = this.returnKey(
          activeLoanByPin.id,
          {
            fullName: activeLoanByPin.requester.fullName,
            registration: activeLoanByPin.requester.registration,
            isThirdParty: false,
          },
          operatorName,
          { viaQuickBar: true, quickBarMethod: 'PIN' },
        );
        return {
          ok: result.ok,
          action: 'return',
          key: result.key ?? key,
          reservation: activeLoanByPin,
          message: result.ok
            ? `Devolução registrada: ${key.code} (${key.name}) — ${activeLoanByPin.requester.fullName}.`
            : result.message,
        };
      }

      const approvedByPin = this.state.reservations.find(
        (r) => r.pin === trimmed && r.status === 'Aprovada',
      );
      if (approvedByPin) {
        const key = this.state.keys.find((k) => k.id === approvedByPin.keyId);
        if (!key) return { ok: false, message: 'Chave vinculada ao PIN não encontrada.' };
        const result = this.releaseKey(approvedByPin.id, approvedByPin.pin, operatorName, {
          viaQuickBar: true,
          quickBarMethod: 'PIN',
          justification: options?.justification,
        });
        return {
          ok: result.ok,
          action: 'release',
          key: result.key ?? key,
          reservation: approvedByPin,
          requiresJustification: result.requiresJustification,
          message: result.ok
            ? `Liberação concluída: ${key.code} (${key.name}) para ${approvedByPin.requester.fullName}.`
            : result.message,
        };
      }

      const closedByPin = this.state.reservations.find((r) => r.pin === trimmed);
      if (closedByPin) {
        return {
          ok: false,
          message: `O PIN ${trimmed} refere-se a uma reserva já encerrada (${closedByPin.status}).`,
        };
      }
    }

    const resolved = resolveQrPayload(trimmed, this.state.keys, this.state.reservations);
    if (!resolved) {
      const badgeMatches = this.state.reservations.filter(
        (r) =>
          r.status === 'Aprovada' &&
          matchesTokensInText(
            trimmed,
            `${r.requester.fullName} ${r.requester.registration} ${r.requester.department}`,
          ),
      );
      if (badgeMatches.length === 1) {
        const targetRes = badgeMatches[0];
        const key = this.state.keys.find((k) => k.id === targetRes.keyId);
        if (key) {
          const result = this.releaseKey(targetRes.id, targetRes.pin, operatorName, {
            badgeVerified: true,
            viaQuickBar: true,
            quickBarMethod: 'Crachá',
            justification: options?.justification,
          });
          return {
            ok: result.ok,
            action: 'release',
            key: result.key ?? key,
            reservation: targetRes,
            requiresJustification: result.requiresJustification,
            message: result.ok
              ? `Liberação concluída via crachá: ${key.code} (${key.name}) para ${targetRes.requester.fullName}.`
              : result.message,
          };
        }
      }
      if (badgeMatches.length > 1) {
        return {
          ok: false,
          message: `Encontradas ${badgeMatches.length} reservas para "${trimmed}". Selecione a reserva desejada na lista abaixo ou na aba Liberar.`,
        };
      }
      return {
        ok: false,
        message: `Código, nome, matrícula ou PIN "${trimmed}" não localizado no sistema.`,
      };
    }

    const methodLabel = resolved.sourceType === 'code-lookup' ? 'Código/RFID' : 'QR Code';
    const verifiedQr = resolved.sourceType !== 'code-lookup';

    if (resolved.mode === 'return' && resolved.reservation) {
      const result = this.returnKey(
        resolved.reservation.id,
        {
          fullName: resolved.reservation.requester.fullName,
          registration: resolved.reservation.requester.registration,
          isThirdParty: false,
        },
        operatorName,
        { verifiedViaQr: verifiedQr, viaQuickBar: true, quickBarMethod: methodLabel },
      );
      return {
        ok: result.ok,
        action: 'return',
        key: result.key ?? resolved.key,
        reservation: resolved.reservation,
        message: result.ok
          ? `Devolução registrada: ${resolved.key.code} (${resolved.key.name}) — ${resolved.reservation.requester.fullName}.`
          : result.message,
      };
    }

    if (resolved.mode === 'release' && resolved.reservation) {
      const result = this.releaseKey(
        resolved.reservation.id,
        resolved.reservation.pin,
        operatorName,
        {
          verifiedViaQr: verifiedQr,
          viaQuickBar: true,
          quickBarMethod: methodLabel,
          justification: options?.justification,
        },
      );
      return {
        ok: result.ok,
        action: 'release',
        key: result.key ?? resolved.key,
        reservation: resolved.reservation,
        requiresJustification: result.requiresJustification,
        message: result.ok
          ? `Liberação concluída: ${resolved.key.code} (${resolved.key.name}) para ${resolved.reservation.requester.fullName}.`
          : result.message,
      };
    }

    if (resolved.mode === 'lost') {
      return {
        ok: false,
        key: resolved.key,
        message: `A chave ${resolved.key.code} (${resolved.key.name}) consta como Substituída/Perdida.`,
      };
    }

    return {
      ok: false,
      key: resolved.key,
      message: `A chave ${resolved.key.code} (${resolved.key.name}) está Disponível e não possui retirada ou devolução pendente.`,
    };
  }

  public confirmShiftHandover(params: {
    operatorName: string;
    registration: string;
    shift: string;
    keysOutCount: number;
    overdueCount: number;
    todayOccurrencesCount: number;
    notes?: string;
  }): { ok: boolean; entry: AuditLogEntry; message: string } {
    const nowIso = new Date().toISOString();
    const cleanNotes = params.notes?.trim() ?? '';
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'PASSAGEM_TURNO',
      keyCode: 'TURNO',
      slotFormatted: '—',
      actorName: `${params.operatorName} (${params.registration})`,
      requesterName: params.shift,
      details: `Recebimento de turno confirmado (${params.shift}): ${params.keysOutCount} chave(s) fora do claviculário, ${params.overdueCount} atraso(s) ativo(s), ${params.todayOccurrencesCount} ocorrência(s) hoje.${cleanNotes ? ` Obs.: ${cleanNotes}` : ''}`,
    };

    this.state = {
      ...this.state,
      auditLogs: [entry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      entry,
      message: `Passagem de turno confirmada por ${params.operatorName} às ${new Date(nowIso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`,
    };
  }

  public acknowledgePhysicalOrgTraining(params: {
    operatorId: string;
    pin?: string;
    skipPinCheck?: boolean;
    recordedBy?: string;
    checklistCompletedCount: number;
    checklistTotalCount: number;
  }): { ok: boolean; ack?: PhysicalOrgTrainingAck; message: string } {
    const target = this.state.operators.find((o) => o.id === params.operatorId);
    if (!target) {
      return { ok: false, message: 'Operador não localizado no cadastro do sistema.' };
    }
    if (!target.active) {
      return { ok: false, message: 'Este operador está inativo no sistema.' };
    }
    if (!params.skipPinCheck) {
      const cleanPin = (params.pin ?? '').trim();
      if (!cleanPin || cleanPin !== target.pin) {
        return {
          ok: false,
          message: `PIN incorreto para ${target.fullName}. Solicite que o operador digite seu PIN pessoal para confirmar a leitura.`,
        };
      }
    }

    const nowIso = new Date().toISOString();
    const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();
    const timePart = Date.now().toString(36).slice(-4).toUpperCase();
    const signatureCode = `TRN-${timePart}${randomPart}`;
    const recordedBy = params.recordedBy?.trim() || `${target.fullName} (Autoassinatura)`;

    const ack: PhysicalOrgTrainingAck = {
      id: `ack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      operatorId: target.id,
      operatorName: target.fullName,
      registration: target.registration,
      role: target.role,
      acknowledgedAt: nowIso,
      confirmedUnderstanding: true,
      checklistCompletedCount: Math.max(0, params.checklistCompletedCount),
      checklistTotalCount: Math.max(1, params.checklistTotalCount),
      trainingVersion: PHYSICAL_ORG_TRAINING_VERSION,
      recordedBy,
      signatureCode,
    };

    const existingAcks = Array.isArray(this.state.physicalTrainingAcks)
      ? this.state.physicalTrainingAcks
      : [];
    const nextAcks = [ack, ...existingAcks.filter((a) => a.operatorId !== target.id)];

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'TREINAMENTO_CLAVICULARIO',
      keyCode: 'TREINAMENTO',
      slotFormatted: '—',
      actorName: `${target.fullName} (${target.registration})`,
      requesterName: recordedBy,
      details: `Leitura e entendimento integral da organização física do claviculário confirmados (Versão ${PHYSICAL_ORG_TRAINING_VERSION} · Protocolo ${signatureCode} · ${ack.checklistCompletedCount}/${ack.checklistTotalCount} tópicos concluídos).`,
    };

    this.state = {
      ...this.state,
      physicalTrainingAcks: nextAcks,
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();

    return {
      ok: true,
      ack,
      message: `Leitura comprovada registrada para ${target.fullName} (Protocolo ${signatureCode}).`,
    };
  }

  public resetPhysicalOrgTrainingAcks(adminName: string): { ok: boolean; message: string } {
    const nowIso = new Date().toISOString();
    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      action: 'TREINAMENTO_CLAVICULARIO',
      keyCode: 'TREINAMENTO',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: 'Reciclagem de Treinamento',
      details: `Registros de comprovação de leitura reiniciados para nova rodada de confirmação da equipe (Versão ${PHYSICAL_ORG_TRAINING_VERSION}).`,
    };
    this.state = {
      ...this.state,
      physicalTrainingAcks: [],
      auditLogs: [auditEntry, ...this.state.auditLogs],
    };
    this.notify();
    return {
      ok: true,
      message: 'Nova rodada de comprovação de leitura iniciada para todos os operadores.',
    };
  }

  public exportAuditCsv(): string {
    return this.exportFilteredReportCsv({ period: 'all', isAdmin: true }).csvContent;
  }

  public exportFilteredReportCsv(options: {
    period?: 'today' | '24h' | '7d' | 'all';
    buildingScope?: 'todos' | 'sede' | 'garagem';
    searchQuery?: string;
    actionFilter?: AuditActionType | 'TODAS';
    isAdmin?: boolean;
  }): { csvContent: string; rowCount: number } {
    const period = options.period ?? 'all';
    const buildingScope = options.buildingScope ?? 'todos';
    const searchQuery = (options.searchQuery ?? '').trim();
    const actionFilter = options.actionFilter ?? 'TODAS';
    const isAdmin = options.isAdmin ?? true;

    const nowMs = Date.now();
    let periodStartMs = 0;
    if (period === 'today') {
      const start = new Date(nowMs);
      start.setHours(0, 0, 0, 0);
      periodStartMs = start.getTime();
    } else if (period === '24h') {
      periodStartMs = nowMs - 24 * 60 * 60_000;
    } else if (period === '7d') {
      periodStartMs = nowMs - 7 * 24 * 60 * 60_000;
    }

    const sensitiveActions = new Set<AuditActionType>([
      'GESTÃO_OPERADOR',
      'BACKUP_SISTEMA',
      'COBRANÇA',
      'PERDA_SUBSTITUIÇÃO',
      'CADASTRO_CHAVE',
      'EDIÇÃO_CHAVE',
      'EXCLUSÃO_CHAVE',
    ]);

    const keyByCode = new Map<string, VaultKey>();
    this.state.keys.forEach((k) => keyByCode.set(k.code.toUpperCase(), k));

    const filteredLogs = this.state.auditLogs.filter((log) => {
      if (new Date(log.timestamp).getTime() < periodStartMs) return false;
      if (actionFilter !== 'TODAS' && log.action !== actionFilter) return false;
      if (!isAdmin && sensitiveActions.has(log.action)) return false;

      if (buildingScope !== 'todos') {
        const matchedKey = keyByCode.get(log.keyCode.toUpperCase());
        if (!matchedKey) return false;
        const garage = isGarageFloor(matchedKey.floor);
        if (buildingScope === 'garagem' && !garage) return false;
        if (buildingScope === 'sede' && garage) return false;
      }

      if (searchQuery) {
        const hay = isAdmin
          ? `${log.keyCode} ${log.action} ${log.actorName} ${log.requesterName} ${log.details}`
          : `${log.keyCode} ${log.action}`;
        if (!matchesTokensInText(hay, searchQuery)) return false;
      }
      return true;
    });

    const headers = [
      'Data/Hora',
      'Ação',
      'Código da Chave',
      'Andar / Setor',
      'Slot',
      'Responsável / Operador',
      'Solicitante / Turno',
      'Detalhes',
    ];
    const escapeCell = (val: string) => {
      const raw = String(val ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };

    const rows = filteredLogs.map((log) => {
      const matchedKey = keyByCode.get(log.keyCode.toUpperCase());
      const locationLabel = matchedKey ? `${matchedKey.floor} · ${matchedKey.sector}` : 'Sistema';
      const safeActor = isAdmin
        ? log.actorName
        : log.action === 'PASSAGEM_TURNO'
          ? log.actorName
          : 'Operação ClaviTech';
      const safeRequester = isAdmin
        ? log.requesterName
        : log.action === 'PASSAGEM_TURNO'
          ? log.requesterName
          : 'Identificação protegida';
      const safeDetails = isAdmin
        ? log.details
        : log.action === 'PASSAGEM_TURNO'
          ? log.details
          : `Evento ${log.action} registrado (Slot ${log.slotFormatted}).`;

      return [
        new Date(log.timestamp).toLocaleString('pt-BR'),
        log.action,
        log.keyCode,
        locationLabel,
        log.slotFormatted,
        safeActor,
        safeRequester,
        safeDetails,
      ];
    });

    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCell).join(';')).join('\n');
    return { csvContent, rowCount: filteredLogs.length };
  }

  public getKeysCsvTemplate(): string {
    const floors = buildBuildingFloors(this.state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG).allFloors;
    const sampleFloor1 = floors[1] ?? floors[0] ?? 'Térreo';
    const sampleFloor2 = floors[2] ?? floors[0] ?? 'Térreo';
    const sampleFloor3 = floors[0] ?? 'Térreo';

    const rows = [
      ['Código', 'Sala', 'Andar', 'Setor', 'Crítica'],
      ['CH-901', 'Sala de Reunião Executiva Norte', sampleFloor1, 'Diretoria', 'Não'],
      ['CH-902', 'Cofre Principal de Contratos', sampleFloor2, 'Jurídico & Compliance', 'Sim'],
      ['CH-903', 'Subestação Técnica Principal', sampleFloor3, 'Facilities', 'Sim'],
    ];

    return '\uFEFF' + rows.map((row) => row.join(';')).join('\n');
  }

  public previewImportKeysFromRows(rows: ImportableKeyRow[]): {
    validRows: ImportableKeyRow[];
    warningRows: {
      row: ImportableKeyRow;
      rowNumber: number;
      rawCode: string;
      rawRoom: string;
      rawSector: string;
      reasons: string[];
    }[];
    skippedDuplicates: string[];
    blockingErrors: string[];
  } {
    const validRows: ImportableKeyRow[] = [];
    const warningRows: {
      row: ImportableKeyRow;
      rowNumber: number;
      rawCode: string;
      rawRoom: string;
      rawSector: string;
      reasons: string[];
    }[] = [];
    const skippedDuplicates: string[] = [];
    const blockingErrors: string[] = [];

    if (!Array.isArray(rows) || rows.length === 0) {
      return { validRows, warningRows, skippedDuplicates, blockingErrors };
    }

    const normalizeHeader = (text: string) =>
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const structure = this.state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
    const cabinetMeta = buildCabinetMetaList(structure, []);
    const cabinetIds = cabinetMeta.map((c) => c.id);
    const maxCapacity = Math.max(
      2000,
      cabinetMeta.reduce((max, c) => Math.max(max, c.endSlot), 0),
    );

    const existingCodes = new Set(this.state.keys.map((k) => k.code.trim().toUpperCase()));
    const occupiedSlots = new Set(this.state.keys.map((k) => k.slot));

    const resolveCabinetIndex = (rawCab?: string): number => {
      if (!rawCab) return -1;
      const clean = normalizeHeader(rawCab).replace(/^gab\.?\s*/, '').trim();
      const idx = cabinetIds.findIndex((cab) => {
        const normCab = normalizeHeader(cab);
        return normCab === clean || normCab.replace('gabinete ', '') === clean;
      });
      if (idx >= 0) return idx;
      if (/^[a-z]$/.test(clean)) {
        const alphaIdx = clean.charCodeAt(0) - 97;
        if (alphaIdx >= 0 && alphaIdx < cabinetIds.length) return alphaIdx;
      }
      const num = Number(clean);
      if (Number.isInteger(num) && num >= 1 && num <= cabinetIds.length) return num - 1;
      return -1;
    };

    const findNextFreeSlot = (preferredCabinetIdx: number): number | null => {
      if (preferredCabinetIdx >= 0 && cabinetMeta[preferredCabinetIdx]) {
        const startSlot = cabinetMeta[preferredCabinetIdx].startSlot;
        const endSlot = cabinetMeta[preferredCabinetIdx].endSlot;
        for (let s = startSlot; s <= endSlot; s += 1) {
          if (!occupiedSlots.has(s)) {
            occupiedSlots.add(s);
            return s;
          }
        }
        return null;
      }
      for (let s = 1; s <= maxCapacity; s += 1) {
        if (!occupiedSlots.has(s)) {
          occupiedSlots.add(s);
          return s;
        }
      }
      return null;
    };

    const inferSlotFromKeyCode = (code: string): number | null => {
      const match = /^(?:CH-)?(\d+)$/i.exec(code.trim());
      if (!match) return null;
      const num = Number.parseInt(match[1], 10);
      return Number.isFinite(num) && num >= 1 && num <= maxCapacity ? num : null;
    };

    rows.forEach((row) => {
      const rawCode = (row.code ?? '').trim().toUpperCase();
      const rawRoom = (row.name ?? '').trim().replace(/\s+/g, ' ');
      const rawSector = (row.sector ?? '').trim().replace(/\s+/g, ' ') || 'Corporativo';

      if (!rawCode && !rawRoom && !(typeof row.slot === 'number' && row.slot > 0)) return;

      if (isVacantRoomValue(rawRoom)) {
        const targetSlot =
          typeof row.slot === 'number' && Number.isFinite(row.slot) && row.slot > 0
            ? Math.floor(row.slot)
            : inferSlotFromKeyCode(rawCode);
        if (targetSlot !== null) {
          occupiedSlots.delete(targetSlot);
          const existingAtSlot = this.state.keys.find((k) => k.slot === targetSlot);
          if (existingAtSlot) existingCodes.delete(existingAtSlot.code.trim().toUpperCase());
        } else if (rawCode && existingCodes.has(rawCode)) {
          const existingByCode = this.state.keys.find(
            (k) => k.code.trim().toUpperCase() === rawCode,
          );
          if (existingByCode) {
            occupiedSlots.delete(existingByCode.slot);
            existingCodes.delete(rawCode);
          }
        }
        return;
      }

      if (rawCode && existingCodes.has(rawCode)) {
        skippedDuplicates.push(rawCode);
        return;
      }

      if (typeof row.slot === 'number' && Number.isFinite(row.slot) && row.slot > 0) {
        const requestedSlot = Math.floor(row.slot);
        if (occupiedSlots.has(requestedSlot)) {
          blockingErrors.push(
            `Linha ${row.rowNumber} (${rawCode || 'sem código'}): Slot ${formatSlot(requestedSlot)} já está ocupado por outra chave.`,
          );
          return;
        }
        occupiedSlots.add(requestedSlot);
      } else {
        const cabIdx = resolveCabinetIndex(row.cabinet);
        if (row.cabinet && cabIdx === -1) {
          blockingErrors.push(
            `Linha ${row.rowNumber} (${rawCode || 'sem código'}): Gabinete "${row.cabinet}" não existe na estrutura atual.`,
          );
          return;
        }
        const inferredSlot = inferSlotFromKeyCode(rawCode);
        const fitsCabinet =
          inferredSlot !== null &&
          (cabIdx < 0 ||
            (cabinetMeta[cabIdx] &&
              inferredSlot >= cabinetMeta[cabIdx].startSlot &&
              inferredSlot <= cabinetMeta[cabIdx].endSlot));
        if (inferredSlot !== null && fitsCabinet && !occupiedSlots.has(inferredSlot)) {
          occupiedSlots.add(inferredSlot);
        } else {
          const assignedSlot = findNextFreeSlot(cabIdx);
          if (assignedSlot === null) {
            blockingErrors.push(
              row.cabinet
                ? `Linha ${row.rowNumber} (${rawCode || 'sem código'}): Sem ganchos livres no ${cabinetIds[cabIdx]}.`
                : `Linha ${row.rowNumber} (${rawCode || 'sem código'}): Capacidade máxima de ${maxCapacity} slots atingida.`,
            );
            return;
          }
        }
      }

      if (rawCode) existingCodes.add(rawCode);

      const reasons: string[] = [];
      const codeCheck = validateKeyCode(rawCode);
      if (!codeCheck.valid && codeCheck.message) reasons.push(codeCheck.message);
      const roomCheck = validateRoomName(rawRoom);
      if (!roomCheck.valid && roomCheck.message) reasons.push(roomCheck.message);
      const sectorCheck = validateDepartment(rawSector);
      if (!sectorCheck.valid && sectorCheck.message) reasons.push(sectorCheck.message);

      if (reasons.length > 0) {
        warningRows.push({
          row,
          rowNumber: row.rowNumber,
          rawCode,
          rawRoom,
          rawSector,
          reasons,
        });
      } else {
        validRows.push(row);
      }
    });

    return { validRows, warningRows, skippedDuplicates, blockingErrors };
  }

  public importKeysFromRows(
    rows: ImportableKeyRow[],
    adminName: string,
    sourceLabel: 'Excel' | 'CSV' = 'Excel',
    options?: { allowValidationWarnings?: boolean },
  ): {
    ok: boolean;
    addedCount: number;
    skippedDuplicates: string[];
    errors: string[];
    message: string;
  } {
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates: [],
        errors: [`Nenhuma linha válida encontrada na planilha ${sourceLabel}.`],
        message: `Nenhuma linha válida encontrada na planilha ${sourceLabel}.`,
      };
    }

    const normalizeHeader = (text: string) =>
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const structure = this.state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
    const cabinetMeta = buildCabinetMetaList(structure, []);
    const cabinetIds = cabinetMeta.map((c) => c.id);
    const maxCapacity = Math.max(
      2000,
      cabinetMeta.reduce((max, c) => Math.max(max, c.endSlot), 0),
    );
    const validFloors = buildBuildingFloors(structure).allFloors;
    const floorLookup = new Map<string, FloorName>(
      validFloors.map((fl) => [normalizeHeader(fl), fl]),
    );
    const fallbackFloor = validFloors[0] ?? 'Térreo';

    const existingCodes = new Set(this.state.keys.map((k) => k.code.trim().toUpperCase()));
    const occupiedSlots = new Set(this.state.keys.map((k) => k.slot));
    const existingRfids = new Set(this.state.keys.map((k) => k.rfidTag.trim().toUpperCase()));

    const resolveCabinetIndex = (rawCab?: string): number => {
      if (!rawCab) return -1;
      const clean = normalizeHeader(rawCab).replace(/^gab\.?\s*/, '').trim();
      const idx = cabinetIds.findIndex((cab) => {
        const cabClean = normalizeHeader(cab).replace(/^gab\.?\s*/, '').trim();
        return normalizeHeader(cab) === normalizeHeader(rawCab) || cabClean === clean;
      });
      return idx;
    };

    const findNextFreeSlot = (preferredCabinetIdx = -1): number | null => {
      if (preferredCabinetIdx >= 0 && cabinetMeta[preferredCabinetIdx]) {
        const start = cabinetMeta[preferredCabinetIdx].startSlot;
        const end = cabinetMeta[preferredCabinetIdx].endSlot;
        for (let s = start; s <= end; s += 1) {
          if (!occupiedSlots.has(s)) {
            occupiedSlots.add(s);
            return s;
          }
        }
        return null;
      }
      for (let s = 1; s <= maxCapacity; s += 1) {
        if (!occupiedSlots.has(s)) {
          occupiedSlots.add(s);
          return s;
        }
      }
      return null;
    };

    const generateUniqueRfid = (slot: number): string => {
      const seed = 0x884000 + slot * 37;
      for (let attempt = 0; attempt < 50; attempt += 1) {
        const candidate = `RF-${(seed + attempt * 13).toString(16).toUpperCase()}`;
        if (!existingRfids.has(candidate)) {
          existingRfids.add(candidate);
          return candidate;
        }
      }
      const fallback = `RF-${Date.now().toString(16).slice(-6).toUpperCase()}`;
      existingRfids.add(fallback);
      return fallback;
    };

    const newKeys: VaultKey[] = [];
    const vacatedKeyIds = new Set<string>();
    const vacatedSlots: number[] = [];
    let vacantRowsCount = 0;
    const skippedDuplicates: string[] = [];
    const errors: string[] = [];

    const inferSlotFromKeyCode = (code: string): number | null => {
      const match = /^(?:CH-)?(\d+)$/i.exec(code.trim());
      if (!match) return null;
      const num = Number.parseInt(match[1], 10);
      return Number.isFinite(num) && num >= 1 && num <= maxCapacity ? num : null;
    };

    rows.forEach((row, idx) => {
      const rawCode = (row.code ?? '').trim().toUpperCase();
      const rawRoom = (row.name ?? '').trim().replace(/\s+/g, ' ');
      const rawFloor = (row.floor ?? '').trim();
      const rawSector = (row.sector ?? '').trim().replace(/\s+/g, ' ') || 'Corporativo';
      const rawCritical = normalizeHeader(row.criticalRaw ?? '');
      const rawSpare = normalizeHeader(row.hasSpareKeyRaw ?? '');
      const rawSpareLocation = (row.spareVaultLocation ?? '').trim().replace(/\s+/g, ' ');

      if (!rawCode && !rawRoom && !(typeof row.slot === 'number' && row.slot > 0)) return;

      if (isVacantRoomValue(rawRoom)) {
        vacantRowsCount += 1;
        const targetSlot =
          typeof row.slot === 'number' && Number.isFinite(row.slot) && row.slot > 0
            ? Math.floor(row.slot)
            : inferSlotFromKeyCode(rawCode);
        if (targetSlot !== null) {
          const existingAtSlot = this.state.keys.find(
            (k) => k.slot === targetSlot && !vacatedKeyIds.has(k.id),
          );
          if (
            existingAtSlot &&
            existingAtSlot.status !== 'Em Uso' &&
            existingAtSlot.status !== 'Atrasada'
          ) {
            vacatedKeyIds.add(existingAtSlot.id);
            vacatedSlots.push(targetSlot);
            occupiedSlots.delete(targetSlot);
            existingCodes.delete(existingAtSlot.code.trim().toUpperCase());
          }
        } else if (rawCode) {
          const existingByCode = this.state.keys.find(
            (k) => k.code.trim().toUpperCase() === rawCode && !vacatedKeyIds.has(k.id),
          );
          if (
            existingByCode &&
            existingByCode.status !== 'Em Uso' &&
            existingByCode.status !== 'Atrasada'
          ) {
            vacatedKeyIds.add(existingByCode.id);
            vacatedSlots.push(existingByCode.slot);
            occupiedSlots.delete(existingByCode.slot);
            existingCodes.delete(rawCode);
          }
        }
        return;
      }

      const allowWarnings = Boolean(options?.allowValidationWarnings);
      const resolvedCode = rawCode || (allowWarnings ? `CH-IMP-${row.rowNumber}` : '');
      const resolvedRoom = rawRoom || (allowWarnings ? `Chave ${resolvedCode || row.rowNumber}` : '');

      if (existingCodes.has(resolvedCode)) {
        skippedDuplicates.push(resolvedCode);
        return;
      }

      if (!allowWarnings) {
        const codeCheck = validateKeyCode(resolvedCode);
        if (!codeCheck.valid) {
          errors.push(`Linha ${row.rowNumber} (${resolvedCode || 'sem código'}): ${codeCheck.message}`);
          return;
        }

        const roomCheck = validateRoomName(resolvedRoom);
        if (!roomCheck.valid) {
          errors.push(`Linha ${row.rowNumber} (${resolvedCode}): ${roomCheck.message}`);
          return;
        }

        const sectorCheck = validateDepartment(rawSector);
        if (!sectorCheck.valid) {
          errors.push(`Linha ${row.rowNumber} (${resolvedCode}): ${sectorCheck.message}`);
          return;
        }
      }

      let assignedSlot: number | null = null;
      if (typeof row.slot === 'number' && Number.isFinite(row.slot) && row.slot > 0) {
        const requestedSlot = Math.floor(row.slot);
        if (occupiedSlots.has(requestedSlot)) {
          errors.push(
            `Linha ${row.rowNumber} (${rawCode}): Slot ${formatSlot(requestedSlot)} já está ocupado por outra chave.`,
          );
          return;
        }
        occupiedSlots.add(requestedSlot);
        assignedSlot = requestedSlot;
      } else {
        const cabIdx = resolveCabinetIndex(row.cabinet);
        if (row.cabinet && cabIdx === -1) {
          errors.push(
            `Linha ${row.rowNumber} (${rawCode}): Gabinete "${row.cabinet}" não existe na estrutura atual.`,
          );
          return;
        }
        const inferredSlot = inferSlotFromKeyCode(resolvedCode);
        const fitsCabinet =
          inferredSlot !== null &&
          (cabIdx < 0 ||
            (cabinetMeta[cabIdx] &&
              inferredSlot >= cabinetMeta[cabIdx].startSlot &&
              inferredSlot <= cabinetMeta[cabIdx].endSlot));
        if (inferredSlot !== null && fitsCabinet && !occupiedSlots.has(inferredSlot)) {
          occupiedSlots.add(inferredSlot);
          assignedSlot = inferredSlot;
        } else {
          assignedSlot = findNextFreeSlot(cabIdx);
          if (assignedSlot === null) {
            errors.push(
              row.cabinet
                ? `Linha ${row.rowNumber} (${rawCode}): Sem ganchos livres no ${cabinetIds[cabIdx]}.`
                : `Linha ${row.rowNumber} (${rawCode}): Capacidade máxima de ${maxCapacity} slots atingida.`,
            );
            return;
          }
        }
      }

      const resolvedFloor =
        (rawFloor ? floorLookup.get(normalizeHeader(rawFloor)) : undefined) ??
        (rawFloor || fallbackFloor);

      const isCritical = ['sim', 's', 'true', '1', 'yes', 'y', 'critica', 'restrita', 'x'].includes(
        rawCritical,
      );
      const hasSpareKey =
        ['sim', 's', 'true', '1', 'yes', 'y', 'reserva', 'cofre', 'x'].includes(rawSpare) ||
        Boolean(rawSpareLocation);
      const spareVaultLocation = hasSpareKey ? rawSpareLocation || 'Cofre' : undefined;
      const bundleKeys = parseBundleKeysInput(row.bundleKeysRaw);

      existingCodes.add(resolvedCode);
      const rfidTag = generateUniqueRfid(assignedSlot);
      const cabinet = getCabinetBySlot(assignedSlot, structure);
      const slotFormatted = formatSlot(assignedSlot);

      newKeys.push({
        id: `key-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        code: resolvedCode,
        rfidTag,
        cabinet,
        slot: assignedSlot,
        slotFormatted,
        name: resolvedRoom,
        floor: resolvedFloor,
        sector: rawSector,
        status: 'Disponível',
        isCritical,
        hasSpareKey,
        spareKeyStatus: hasSpareKey ? 'No Cofre' : undefined,
        spareVaultLocation,
        bundleKeys,
      });
    });

    if (newKeys.length === 0 && vacatedKeyIds.size === 0) {
      if (vacantRowsCount > 0 && errors.length === 0) {
        return {
          ok: true,
          addedCount: 0,
          skippedDuplicates,
          errors,
          message: `${vacantRowsCount} slot(s) identificado(s) como vazio(s) e mantido(s) desocupado(s).`,
        };
      }
      const msg =
        skippedDuplicates.length > 0 && errors.length === 0
          ? `Nenhuma chave nova importada: ${skippedDuplicates.length} código(s) já existiam no inventário.`
          : errors[0] ?? 'Nenhuma chave válida encontrada para importação.';
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates,
        errors,
        message: msg,
      };
    }

    const sampleCodes = newKeys
      .slice(0, 6)
      .map((k) => k.code)
      .join(', ');
    const remainingKeys =
      vacatedKeyIds.size > 0
        ? this.state.keys.filter((k) => !vacatedKeyIds.has(k.id))
        : this.state.keys;

    const auditParts: string[] = [];
    if (newKeys.length > 0) {
      auditParts.push(
        `${newKeys.length} chave(s) adicionada(s) (${sampleCodes}${newKeys.length > 6 ? '...' : ''})`,
      );
    }
    if (vacantRowsCount > 0) {
      auditParts.push(
        `${vacantRowsCount} slot(s) marcado(s) como vazio(s)${vacatedSlots.length > 0 ? ` (${vacatedSlots.length} desocupado(s))` : ''}`,
      );
    }
    if (skippedDuplicates.length > 0) {
      auditParts.push(`${skippedDuplicates.length} código(s) duplicado(s) ignorado(s)`);
    }

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'CADASTRO_CHAVE',
      keyCode: sourceLabel === 'Excel' ? 'LOTE-EXCEL' : 'LOTE-CSV',
      slotFormatted: '—',
      actorName: adminName,
      requesterName: `Importação ${sourceLabel}`,
      details: `Importação em lote via ${sourceLabel}: ${auditParts.join(' · ')}.`,
    };

    this.state = {
      ...this.state,
      keys: [...remainingKeys, ...newKeys].sort((a, b) => a.slot - b.slot),
      auditLogs: [auditEntry, ...this.state.auditLogs],
      highlightedSlotId: newKeys[0]?.id ?? this.state.highlightedSlotId,
    };
    this.notify();

    const parts: string[] = [];
    if (newKeys.length > 0) {
      parts.push(`${newKeys.length} chave(s) importada(s) via ${sourceLabel} com sucesso`);
    }
    if (vacantRowsCount > 0) {
      parts.push(`${vacantRowsCount} slot(s) marcado(s) como vazio(s)`);
    }
    if (skippedDuplicates.length > 0) {
      parts.push(`${skippedDuplicates.length} código(s) duplicado(s) ignorado(s)`);
    }
    if (errors.length > 0) {
      parts.push(`${errors.length} linha(s) com erro`);
    }

    return {
      ok: true,
      addedCount: newKeys.length,
      skippedDuplicates,
      errors,
      message: `${parts.join(' · ')}.`,
    };
  }

  public importKeysFromCsv(
    rawCsv: string,
    adminName: string,
  ): {
    ok: boolean;
    addedCount: number;
    skippedDuplicates: string[];
    errors: string[];
    message: string;
  } {
    const cleaned = rawCsv.replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates: [],
        errors: ['O arquivo CSV está vazio.'],
        message: 'O arquivo CSV está vazio.',
      };
    }

    const lines = cleaned.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length === 0) {
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates: [],
        errors: ['Nenhuma linha encontrada no arquivo CSV.'],
        message: 'Nenhuma linha encontrada no arquivo CSV.',
      };
    }

    const firstLine = lines[0];
    const semiCount = (firstLine.match(/;/g) ?? []).length;
    const commaCount = (firstLine.match(/,/g) ?? []).length;
    const delimiter = semiCount >= commaCount ? ';' : ',';

    const parseCsvLine = (line: string): string[] => {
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
    };

    const normalizeHeader = (text: string) =>
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const headerCells = parseCsvLine(lines[0]).map(normalizeHeader);
    const hasHeader =
      headerCells.some((h) => h.includes('codigo') || h === 'code') ||
      headerCells.some((h) => h.includes('sala') || h.includes('nome'));

    const colIndex = {
      code: hasHeader
        ? headerCells.findIndex((h) => h.includes('codigo') || h === 'code')
        : 0,
      room: hasHeader
        ? headerCells.findIndex((h) => h.includes('sala') || h.includes('nome') || h === 'room')
        : 1,
      floor: hasHeader
        ? headerCells.findIndex((h) => h.includes('andar') || h === 'floor')
        : 2,
      sector: hasHeader
        ? headerCells.findIndex((h) => h.includes('setor') || h.includes('depart') || h === 'sector')
        : 3,
      critical: hasHeader
        ? headerCells.findIndex((h) => h.includes('critic') || h.includes('restrit'))
        : 4,
    };

    if (colIndex.code === -1 || colIndex.room === -1) {
      return {
        ok: false,
        addedCount: 0,
        skippedDuplicates: [],
        errors: ['Cabeçalho inválido. Use as colunas: Código, Sala, Andar, Setor, Crítica.'],
        message: 'Cabeçalho inválido. Baixe o modelo para conferir as colunas esperadas.',
      };
    }

    const dataLines = hasHeader ? lines.slice(1) : lines;
    const rows: ImportableKeyRow[] = [];
    dataLines.forEach((rawLine, idx) => {
      const rowNumber = hasHeader ? idx + 2 : idx + 1;
      const cells = parseCsvLine(rawLine);
      rows.push({
        rowNumber,
        code: (cells[colIndex.code] ?? '').trim().toUpperCase(),
        name: (cells[colIndex.room] ?? '').trim().replace(/\s+/g, ' '),
        floor: colIndex.floor >= 0 ? (cells[colIndex.floor] ?? '').trim() : '',
        sector:
          colIndex.sector >= 0
            ? (cells[colIndex.sector] ?? '').trim().replace(/\s+/g, ' ') || 'Corporativo'
            : 'Corporativo',
        criticalRaw: colIndex.critical >= 0 ? (cells[colIndex.critical] ?? '') : '',
      });
    });

    return this.importKeysFromRows(rows, adminName, 'CSV');
  }

  public exportBackupJson(): string {
    return JSON.stringify(
      {
        system: 'ClaviTech',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        state: this.state,
      },
      null,
      2,
    );
  }

  public importBackupJson(
    rawJson: string,
    adminName: string,
  ): { ok: boolean; message: string } {
    try {
      const parsed = JSON.parse(rawJson) as { system?: string; state?: Partial<KeyVaultState> };
      const candidate = parsed?.state ?? (parsed as unknown as Partial<KeyVaultState>);
      if (
        !candidate ||
        !Array.isArray(candidate.keys) ||
        !Array.isArray(candidate.operators) ||
        !Array.isArray(candidate.reservations) ||
        !Array.isArray(candidate.auditLogs)
      ) {
        return {
          ok: false,
          message: 'Arquivo de backup inválido ou incompatível com o ClaviTech.',
        };
      }

      const hasActiveAdmin = candidate.operators.some(
        (o) => o && o.role === 'Administrador' && o.active && typeof o.pin === 'string',
      );
      if (!hasActiveAdmin) {
        return {
          ok: false,
          message: 'O backup precisa conter pelo menos 1 Administrador ativo.',
        };
      }

      const validKeys = candidate.keys.every(
        (k) =>
          k &&
          typeof k.id === 'string' &&
          typeof k.code === 'string' &&
          typeof k.name === 'string' &&
          typeof k.slot === 'number',
      );
      if (!validKeys) {
        return { ok: false, message: 'Estrutura de chaves corrompida no arquivo de backup.' };
      }

      const safeLogo = isSafeRasterDataUrl(candidate.companyLogo) ? candidate.companyLogo : null;
      const auditEntry: AuditLogEntry = {
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: 'BACKUP_SISTEMA',
        keyCode: 'SISTEMA',
        slotFormatted: '—',
        actorName: adminName,
        requesterName: 'Restauração de Backup',
        details: `Backup restaurado com ${candidate.keys.length} chaves, ${candidate.reservations.length} reservas e ${candidate.operators.length} operadores.`,
      };

      const hydratedBackupOperators: OperatorUser[] = candidate.operators.map((op) => {
        const ws = op.workSchedule
          ? sanitizeWorkSchedule(op.workSchedule)
          : buildDefaultScheduleFromLegacyShift(op.shift);
        return {
          ...op,
          workSchedule: ws,
          shift: op.workSchedule
            ? formatScheduleSummary(ws, op.shift)
            : op.shift || formatScheduleSummary(ws),
        };
      });

      this.state = {
        ...createInitialState(),
        ...candidate,
        keys: candidate.keys,
        reservations: candidate.reservations,
        lossHistory: Array.isArray(candidate.lossHistory) ? candidate.lossHistory : [],
        operators: hydratedBackupOperators,
        auditLogs: [auditEntry, ...candidate.auditLogs],
        companyLogo: safeLogo,
        operatorCanAccessDashboard: Boolean(candidate.operatorCanAccessDashboard),
        operatorCanAccessRequester: Boolean(candidate.operatorCanAccessRequester),
        physicalTrainingAcks: Array.isArray(candidate.physicalTrainingAcks)
          ? candidate.physicalTrainingAcks.filter(
              (a): a is PhysicalOrgTrainingAck =>
                Boolean(a && typeof a.operatorId === 'string' && typeof a.acknowledgedAt === 'string'),
            )
          : [],
      };
      this.syncOverdueStatuses();
      this.notify();

      return {
        ok: true,
        message: `Backup restaurado com sucesso (${this.state.keys.length} chaves e ${this.state.operators.length} operadores).`,
      };
    } catch {
      return { ok: false, message: 'Não foi possível ler o arquivo JSON selecionado.' };
    }
  }
}

export function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatOverdueDuration(dueAtIso: string, nowMs: number = Date.now()): string {
  const diffMs = Math.max(0, nowMs - new Date(dueAtIso).getTime());
  const totalMins = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}min`;
  return `${Math.max(1, mins)}min`;
}

export function normalizeText(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ºª°]/g, '')
    .toLowerCase();
}

export function tokenizeSearch(rawQuery: string): string[] {
  const norm = normalizeText(rawQuery);
  return norm.split(/[^a-z0-9]+/).filter(Boolean);
}

export function matchesTokensInText(text: string, rawQuery: string): boolean {
  const tokens = tokenizeSearch(rawQuery);
  if (tokens.length === 0) return true;
  const normText = normalizeText(text);
  const compactText = normText.replace(/[^a-z0-9]/g, '');

  return tokens.every((token) => {
    if (normText.includes(token) || compactText.includes(token)) return true;
    if (/^\d+$/.test(token)) {
      const strippedZero = String(Number(token));
      return normText.includes(strippedZero);
    }
    return false;
  });
}

function splitAlnumParts(token: string): { prefix: string; num: number } | null {
  const m = token.match(/^([a-z]+)0*(\d+)$/);
  if (!m) return null;
  return { prefix: m[1], num: Number(m[2]) };
}

export function matchesKeySearch(key: VaultKey, rawQuery: string): boolean {
  const tokens = tokenizeSearch(rawQuery);
  if (tokens.length === 0) return true;

  const hasOrdinalMarker = /[ºª°]/.test(rawQuery);
  const hasNonNumericToken = tokens.some((t) => !/^\d+$/.test(t));
  const allowFloorNumericMatch = hasOrdinalMarker || hasNonNumericToken;
  const hasRfPrefixToken = tokens.some((t) => /^rf[0-9a-f]*$/i.test(t));

  const normCode = normalizeText(key.code);
  const compactCode = normCode.replace(/[^a-z0-9]/g, '');
  const codeTokens = normCode.split(/[^a-z0-9]+/).filter(Boolean);

  const normRfid = normalizeText(key.rfidTag);
  const compactRfid = normRfid.replace(/[^a-z0-9]/g, '');
  const rfidBody = compactRfid.startsWith('rf') ? compactRfid.slice(2) : compactRfid;

  const normName = normalizeText(key.name);
  const normSector = normalizeText(key.sector);
  const normFloor = normalizeText(key.floor);
  const normStatus = normalizeText(key.status);
  const normCabinet = normalizeText(key.cabinet);
  const normBundle = normalizeText((key.bundleKeys ?? []).join(' '));

  const nameWords = normName.split(/[^a-z0-9]+/).filter(Boolean);
  const bundleWords = normBundle.split(/[^a-z0-9]+/).filter(Boolean);
  const sectorWords = normSector.split(/[^a-z0-9]+/).filter(Boolean);
  const floorWords = normFloor.split(/[^a-z0-9]+/).filter(Boolean);
  const statusWords = normStatus.split(/[^a-z0-9]+/).filter(Boolean);
  const rawNameSpaceParts = [...normName.split(/\s+/).filter(Boolean), ...normBundle.split(/\s+/).filter(Boolean)];

  const extraAliases = isGarageFloor(key.floor)
    ? isPlazaFloor(key.floor)
      ? 'edificio garagem g6 praca jardins lanchonetes lanchonete eventos evento quiosque'
      : 'edificio garagem estacionamento pavimento'
    : 'edificio sede';

  const textSearchSpace = [
    normName,
    normBundle,
    normSector,
    normFloor,
    normStatus,
    extraAliases,
    `gabinete ${normCabinet}`,
    `gab${normCabinet}`,
    key.isCritical ? 'restrita critica acesso restrito' : '',
    key.bundleKeys && key.bundleKeys.length > 0 ? 'molho chaveiro composto multiplas' : '',
  ].join(' ');

  const allTextWords = [
    ...nameWords,
    ...bundleWords,
    ...sectorWords,
    ...floorWords,
    ...statusWords,
    ...extraAliases.split(' '),
    'gabinete',
    normCabinet,
    `gab${normCabinet}`,
    ...(key.isCritical ? ['restrita', 'critica', 'acesso', 'restrito'] : []),
    ...(key.bundleKeys && key.bundleKeys.length > 0 ? ['molho', 'chaveiro', 'composto', 'multiplas'] : []),
  ];

  const isSinglePureNumberQuery =
    tokens.length === 1 && /^\d+$/.test(tokens[0]) && !hasOrdinalMarker;

  return tokens.every((token) => {
    // 1. Pure numeric token (e.g. "49", "049", "0603", "6")
    if (/^\d+$/.test(token)) {
      // Explicit RFID numeric suffix after "RF-"
      if (hasRfPrefixToken && rfidBody.startsWith(token)) {
        return true;
      }

      const numVal = Number(token);

      // Exact or dynamic prefix/substring vault slot match (e.g. "0", "00", "01", "006", "88")
      const paddedSlot = String(key.slot).padStart(3, '0');
      if (token.length <= 3 && (key.slot === numVal || paddedSlot.includes(token))) {
        return true;
      }

      // Dynamic segment/substring inside key code (e.g. "CH-049", "CH-006", "00")
      if (compactCode.includes(token) || key.code.toLowerCase().includes(token)) {
        return true;
      }
      if (token.length <= 3 || key.code.includes(token)) {
        for (const ct of codeTokens) {
          if (/^\d+$/.test(ct) && Number(ct) === numVal) return true;
          const parts = splitAlnumParts(ct);
          if (parts && parts.num === numVal) return true;
        }
      }

      // Room / sector numbers
      if (isSinglePureNumberQuery) {
        if (rawNameSpaceParts.some((p) => p.replace(/[^a-z0-9-]/g, '') === token)) {
          return true;
        }
        if (token.length >= 3) {
          for (const w of [...nameWords, ...bundleWords, ...sectorWords]) {
            if (/^\d+$/.test(w) && w.length <= 3 && Number(w) === numVal) return true;
          }
        }
      } else {
        for (const w of [...nameWords, ...bundleWords, ...sectorWords]) {
          if (/^\d+$/.test(w) && Number(w) === numVal) return true;
        }
        if (allowFloorNumericMatch) {
          for (const fw of floorWords) {
            if (/^\d+$/.test(fw) && Number(fw) === numVal) return true;
          }
        }
      }

      return false;
    }

    // 2. Explicit RFID query ("RF-88491B", "RF-8849", or standalone >=5-char hex code "88491B")
    if (/^rf[0-9a-f]*$/i.test(token)) {
      if (token === 'rf') return true;
      return compactRfid.startsWith(token);
    }
    if (hasRfPrefixToken && /^[0-9a-f]+$/i.test(token)) {
      return rfidBody.startsWith(token);
    }
    if (tokens.length === 1 && /^[0-9a-f]{5,}$/i.test(token) && /[a-f]/i.test(token)) {
      return rfidBody === token || rfidBody.startsWith(token);
    }

    // 3. Joined prefix + number token ("ch049", "ch49", "a049", "a49", "g1", "g01", "r2")
    const alnum = splitAlnumParts(token);
    if (alnum) {
      if (codeTokens[0] === alnum.prefix) {
        const hasCodeNum = codeTokens.some((ct) => /^\d+$/.test(ct) && Number(ct) === alnum.num);
        if (hasCodeNum) return true;
      }
      if (alnum.prefix === normCabinet && key.slot === alnum.num) {
        return true;
      }
      for (const w of [...codeTokens, ...nameWords, ...floorWords, ...sectorWords]) {
        const wParts = splitAlnumParts(w);
        if (wParts && wParts.prefix === alnum.prefix && wParts.num === alnum.num) {
          return true;
        }
      }
      if (compactCode.includes(token)) return true;
      const paddedSlot = String(key.slot).padStart(3, '0');
      const rawDigits = token.slice(alnum.prefix.length);
      if (alnum.prefix === normCabinet && rawDigits.length > 0 && paddedSlot.startsWith(rawDigits)) {
        return true;
      }
      return false;
    }

    // 4. Single-letter token (cabinet letter or standalone word)
    if (token.length === 1) {
      return normCabinet === token || codeTokens.includes(token) || allTextWords.includes(token);
    }

    // 5. Two-letter word token ("ti", "ev", "ch") -> word/code prefix only
    if (token.length === 2) {
      if (codeTokens.includes(token) || compactCode.startsWith(token)) return true;
      return allTextWords.some((w) => w.startsWith(token));
    }

    // 6. Standard multi-character text query (>= 3 chars)
    if (codeTokens.some((ct) => ct.includes(token)) || compactCode.includes(token)) {
      return true;
    }
    return (
      textSearchSpace.includes(token) ||
      textSearchSpace.replace(/[^a-z0-9]/g, '').includes(token)
    );
  });
}

export function matchesEmptySlotSearch(
  slotInfo: { cabinet: CabinetId; slot: number; slotFormatted: string },
  rawQuery: string,
): boolean {
  const tokens = tokenizeSearch(rawQuery);
  if (tokens.length === 0) return true;

  const normCab = normalizeText(slotInfo.cabinet);
  const allocationKeywords = [
    'vago',
    'vaga',
    'vagos',
    'vagas',
    'alocar',
    'alocacao',
    'alocavel',
    'gabinete',
    `gab${normCab}`,
  ];
  const hasExplicitEmptyIntent = tokens.some(
    (t) =>
      t === 'sem' ||
      t === 'vago' ||
      t === 'vaga' ||
      t === 'vagos' ||
      t === 'vagas' ||
      t === 'alocar' ||
      t === 'alocacao',
  );

  return tokens.every((token) => {
    if (/^\d+$/.test(token)) {
      return (
        token.length <= 3 &&
        (slotInfo.slot === Number(token) || slotInfo.slotFormatted.includes(token))
      );
    }
    const alnum = splitAlnumParts(token);
    if (alnum) {
      return alnum.prefix === normCab && slotInfo.slot === alnum.num;
    }
    if (token.length === 1) {
      return normCab === token;
    }
    if (hasExplicitEmptyIntent && (token === 'sem' || token === 'chave' || token === 'chaves' || token === 'slot' || token === 'para')) {
      return true;
    }
    if (token.length === 2) {
      return allocationKeywords.some((kw) => kw.startsWith(token));
    }
    return allocationKeywords.some((kw) => kw.includes(token));
  });
}

export interface KeyQrPayloadData {
  v: number;
  id: string;
  code: string;
  rfidTag: string;
  cabinet: CabinetId;
  slot: number;
  slotFormatted: string;
  name: string;
  floor: FloorName;
  sector: string;
}

export function buildKeyQrPayload(key: VaultKey): string {
  const payload: KeyQrPayloadData = {
    v: 2,
    id: key.id,
    code: key.code,
    rfidTag: key.rfidTag,
    cabinet: key.cabinet,
    slot: key.slot,
    slotFormatted: key.slotFormatted,
    name: key.name,
    floor: key.floor,
    sector: key.sector,
  };
  return `CLAVITECH:KEY:${JSON.stringify(payload)}`;
}

export type QrOperationMode = 'return' | 'release' | 'available' | 'lost';

export interface ResolvedQrScan {
  raw: string;
  sourceType: 'key-tag' | 'reservation-ticket' | 'code-lookup';
  key: VaultKey;
  qrKeyData?: KeyQrPayloadData;
  reservation?: KeyReservation;
  mode: QrOperationMode;
  scannedPin?: string;
}

export function resolveQrPayload(
  rawInput: string,
  keys: VaultKey[],
  reservations: KeyReservation[],
): ResolvedQrScan | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let matchedKey: VaultKey | undefined;
  let matchedReservation: KeyReservation | undefined;
  let sourceType: ResolvedQrScan['sourceType'] = 'code-lookup';
  let scannedPin: string | undefined;
  let parsedQrData: Partial<KeyQrPayloadData> | undefined;

  const upperPrefix = trimmed.toUpperCase();

  if (upperPrefix.startsWith('CLAVITECH:KEY:')) {
    const jsonPart = trimmed.slice('CLAVITECH:KEY:'.length).trim();
    try {
      const parsed = JSON.parse(jsonPart) as Partial<KeyQrPayloadData>;
      if (parsed && typeof parsed === 'object') {
        parsedQrData = parsed;
        const keyId = typeof parsed.id === 'string' ? parsed.id : '';
        const keyCode = typeof parsed.code === 'string' ? parsed.code.toUpperCase() : '';
        const rfid = typeof parsed.rfidTag === 'string' ? parsed.rfidTag.toUpperCase() : '';
        matchedKey = keys.find(
          (k) =>
            (keyId && k.id === keyId) ||
            (keyCode && k.code.toUpperCase() === keyCode) ||
            (rfid && k.rfidTag.toUpperCase() === rfid),
        );
        sourceType = 'key-tag';
      }
    } catch {
      return null;
    }
  } else if (upperPrefix.startsWith('KEYVAULT:KEY:')) {
    const parts = trimmed.split(':');
    const keyId = parts[2] ?? '';
    const keyCode = (parts[3] ?? '').toUpperCase();
    const rfid = (parts[4] ?? '').toUpperCase();
    matchedKey = keys.find(
      (k) =>
        k.id === keyId ||
        (keyCode && k.code.toUpperCase() === keyCode) ||
        (rfid && k.rfidTag.toUpperCase() === rfid),
    );
    sourceType = 'key-tag';
  } else if (upperPrefix.startsWith('KEYVAULT:')) {
    const parts = trimmed.split(':');
    const resId = parts[1] ?? '';
    const pin = parts[2] ?? '';
    const keyCode = (parts[3] ?? '').toUpperCase();
    matchedReservation = reservations.find(
      (r) =>
        r.id === resId ||
        (pin &&
          r.pin === pin &&
          (r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada')),
    );
    if (matchedReservation) {
      matchedKey = keys.find((k) => k.id === matchedReservation!.keyId);
    } else if (keyCode) {
      matchedKey = keys.find((k) => k.code.toUpperCase() === keyCode);
    }
    scannedPin = pin || undefined;
    sourceType = 'reservation-ticket';
  } else {
    matchedKey = keys.find(
      (k) =>
        k.id.toUpperCase() === upperPrefix ||
        k.code.toUpperCase() === upperPrefix ||
        k.rfidTag.toUpperCase() === upperPrefix ||
        k.slotFormatted === upperPrefix ||
        (/^\d+$/.test(upperPrefix) && k.slot === Number.parseInt(upperPrefix, 10)),
    );
  }

  if (!matchedKey) return null;

  const qrKeyData: KeyQrPayloadData = {
    v: typeof parsedQrData?.v === 'number' ? parsedQrData.v : 2,
    id: parsedQrData?.id || matchedKey.id,
    code: parsedQrData?.code || matchedKey.code,
    rfidTag: parsedQrData?.rfidTag || matchedKey.rfidTag,
    cabinet: parsedQrData?.cabinet || matchedKey.cabinet,
    slot: typeof parsedQrData?.slot === 'number' ? parsedQrData.slot : matchedKey.slot,
    slotFormatted: parsedQrData?.slotFormatted || matchedKey.slotFormatted,
    name: parsedQrData?.name || matchedKey.name,
    floor: parsedQrData?.floor || matchedKey.floor,
    sector: parsedQrData?.sector || matchedKey.sector,
  };

  const activeLoan =
    (matchedReservation &&
      (matchedReservation.status === 'Em Uso' || matchedReservation.status === 'Atrasada') &&
      matchedReservation) ||
    reservations.find(
      (r) => r.keyId === matchedKey!.id && (r.status === 'Em Uso' || r.status === 'Atrasada'),
    );

  if (activeLoan) {
    return {
      raw: trimmed,
      sourceType,
      key: matchedKey,
      qrKeyData,
      reservation: activeLoan,
      mode: 'return',
      scannedPin,
    };
  }

  const approvedRes =
    (matchedReservation && matchedReservation.status === 'Aprovada' && matchedReservation) ||
    reservations.find((r) => r.keyId === matchedKey!.id && r.status === 'Aprovada');

  if (approvedRes) {
    return {
      raw: trimmed,
      sourceType,
      key: matchedKey,
      qrKeyData,
      reservation: approvedRes,
      mode: 'release',
      scannedPin,
    };
  }

  if (matchedKey.status === 'Substituída/Perdida') {
    return {
      raw: trimmed,
      sourceType,
      key: matchedKey,
      qrKeyData,
      mode: 'lost',
      scannedPin,
    };
  }

  return {
    raw: trimmed,
    sourceType,
    key: matchedKey,
    qrKeyData,
    mode: 'available',
    scannedPin,
  };
}

export function sanitizeNotificationServersConfig(
  raw?: Partial<NotificationServersConfig> | null,
): NotificationServersConfig {
  const base = DEFAULT_NOTIFICATION_SERVERS_CONFIG;
  return {
    smtp: {
      enabled: Boolean(raw?.smtp?.enabled),
      host: typeof raw?.smtp?.host === 'string' ? raw.smtp.host.trim() : base.smtp.host,
      port:
        typeof raw?.smtp?.port === 'number' && Number.isFinite(raw.smtp.port)
          ? Math.max(1, Math.min(65535, Math.round(raw.smtp.port)))
          : base.smtp.port,
      security:
        raw?.smtp?.security === 'ssl' ||
        raw?.smtp?.security === 'none' ||
        raw?.smtp?.security === 'starttls'
          ? raw.smtp.security
          : base.smtp.security,
      username: typeof raw?.smtp?.username === 'string' ? raw.smtp.username.trim() : base.smtp.username,
      fromName:
        typeof raw?.smtp?.fromName === 'string' && raw.smtp.fromName.trim()
          ? raw.smtp.fromName.trim()
          : base.smtp.fromName,
      fromEmail: typeof raw?.smtp?.fromEmail === 'string' ? raw.smtp.fromEmail.trim() : base.smtp.fromEmail,
      subjectTemplate:
        typeof raw?.smtp?.subjectTemplate === 'string' && raw.smtp.subjectTemplate.trim()
          ? raw.smtp.subjectTemplate.trim()
          : base.smtp.subjectTemplate,
      hasPassword: Boolean(raw?.smtp?.hasPassword),
    },
    whatsapp: {
      enabled: Boolean(raw?.whatsapp?.enabled),
      provider: raw?.whatsapp?.provider ?? base.whatsapp.provider,
      endpointUrl:
        typeof raw?.whatsapp?.endpointUrl === 'string'
          ? raw.whatsapp.endpointUrl.trim()
          : base.whatsapp.endpointUrl,
      instanceOrPhoneId:
        typeof raw?.whatsapp?.instanceOrPhoneId === 'string'
          ? raw.whatsapp.instanceOrPhoneId.trim()
          : base.whatsapp.instanceOrPhoneId,
      hasToken: Boolean(raw?.whatsapp?.hasToken),
    },
    webhook: {
      enabled: Boolean(raw?.webhook?.enabled),
      endpointUrl:
        typeof raw?.webhook?.endpointUrl === 'string'
          ? raw.webhook.endpointUrl.trim()
          : base.webhook.endpointUrl,
      httpMethod: raw?.webhook?.httpMethod === 'PUT' ? 'PUT' : 'POST',
      authHeaderName:
        typeof raw?.webhook?.authHeaderName === 'string' && raw.webhook.authHeaderName.trim()
          ? raw.webhook.authHeaderName.trim()
          : base.webhook.authHeaderName,
      hasAuthToken: Boolean(raw?.webhook?.hasAuthToken),
    },
    sms: {
      enabled: Boolean(raw?.sms?.enabled),
      provider: raw?.sms?.provider ?? base.sms.provider,
      endpointUrl:
        typeof raw?.sms?.endpointUrl === 'string'
          ? raw.sms.endpointUrl.trim()
          : base.sms.endpointUrl,
      senderId:
        typeof raw?.sms?.senderId === 'string' && raw.sms.senderId.trim()
          ? raw.sms.senderId.trim()
          : base.sms.senderId,
      hasApiKey: Boolean(raw?.sms?.hasApiKey),
    },
    policy: {
      autoSendOnOverdue: Boolean(raw?.policy?.autoSendOnOverdue),
      repeatIntervalMinutes:
        typeof raw?.policy?.repeatIntervalMinutes === 'number' &&
        Number.isFinite(raw.policy.repeatIntervalMinutes)
          ? Math.max(5, Math.min(1440, Math.round(raw.policy.repeatIntervalMinutes)))
          : base.policy.repeatIntervalMinutes,
      maxAutoCharges:
        typeof raw?.policy?.maxAutoCharges === 'number' && Number.isFinite(raw.policy.maxAutoCharges)
          ? Math.max(1, Math.min(20, Math.round(raw.policy.maxAutoCharges)))
          : base.policy.maxAutoCharges,
      messageTemplate:
        typeof raw?.policy?.messageTemplate === 'string' && raw.policy.messageTemplate.trim()
          ? raw.policy.messageTemplate.trim()
          : base.policy.messageTemplate,
    },
  };
}

export function renderCollectionTemplate(
  template: string,
  vars: {
    nome: string;
    matricula: string;
    chave: string;
    sala: string;
    andar: string;
    atraso: string;
    prazo: string;
  },
): string {
  return template
    .replace(/\{nome\}/gi, vars.nome)
    .replace(/\{matricula\}/gi, vars.matricula)
    .replace(/\{chave\}/gi, vars.chave)
    .replace(/\{sala\}/gi, vars.sala)
    .replace(/\{andar\}/gi, vars.andar)
    .replace(/\{atraso\}/gi, vars.atraso)
    .replace(/\{prazo\}/gi, vars.prazo);
}

export const keyVaultEngine = new KeyVaultEngine();
