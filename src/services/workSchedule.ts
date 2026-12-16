import type {
  DailyScheduleOverride,
  OperatorUser,
  OperatorWorkSchedule,
  WeekdayIndex,
  WorkScheduleType,
} from '../types/keyVault';

export interface ScheduleTypeMeta {
  type: WorkScheduleType;
  label: string;
  shortLabel: string;
  category: 'Semanal' | 'Plantão / Revezamento' | 'Personalizada';
  description: string;
  mode: 'weekly' | 'cycle' | 'per-day';
  defaultWorkDays?: number;
  defaultOffDays?: number;
}

export const SCHEDULE_TYPE_CATALOG: ScheduleTypeMeta[] = [
  {
    type: '5x2',
    label: 'Escala 5x2 (Seg a Sex / 5 dias × 2 folgas)',
    shortLabel: '5x2',
    category: 'Semanal',
    description: 'Cinco dias trabalhados na semana com dois dias de descanso semanal.',
    mode: 'weekly',
  },
  {
    type: '6x1',
    label: 'Escala 6x1 (6 dias × 1 folga fixa)',
    shortLabel: '6x1',
    category: 'Semanal',
    description: 'Seis dias de expediente semanal com um dia fixo de folga.',
    mode: 'weekly',
  },
  {
    type: '12x36',
    label: 'Escala 12x36 (12h trabalho × 36h descanso)',
    shortLabel: '12x36',
    category: 'Plantão / Revezamento',
    description: 'Plantões de 12 horas em dias alternados (diurno ou noturno) com 36h de folga.',
    mode: 'cycle',
    defaultWorkDays: 1,
    defaultOffDays: 1,
  },
  {
    type: '24x48',
    label: 'Escala 24x48 (24h plantão × 48h descanso)',
    shortLabel: '24x48',
    category: 'Plantão / Revezamento',
    description: 'Plantão contínuo de 24 horas seguido de 48 horas de repouso.',
    mode: 'cycle',
    defaultWorkDays: 1,
    defaultOffDays: 2,
  },
  {
    type: '4x2',
    label: 'Escala 4x2 (4 dias trabalho × 2 dias folga)',
    shortLabel: '4x2',
    category: 'Plantão / Revezamento',
    description: 'Ciclo rotativo contínuo de 4 dias em escala seguidos de 2 dias de folga.',
    mode: 'cycle',
    defaultWorkDays: 4,
    defaultOffDays: 2,
  },
  {
    type: '5x1',
    label: 'Escala 5x1 (5 dias trabalho × 1 dia folga)',
    shortLabel: '5x1',
    category: 'Plantão / Revezamento',
    description: 'Ciclo rotativo contínuo de 5 dias de trabalho seguidos de 1 dia de folga.',
    mode: 'cycle',
    defaultWorkDays: 5,
    defaultOffDays: 1,
  },
  {
    type: '6x2',
    label: 'Escala 6x2 (6 dias trabalho × 2 dias folga)',
    shortLabel: '6x2',
    category: 'Plantão / Revezamento',
    description: 'Ciclo rotativo contínuo de 6 dias trabalhados por 2 dias de descanso.',
    mode: 'cycle',
    defaultWorkDays: 6,
    defaultOffDays: 2,
  },
  {
    type: 'personalizada_ciclo',
    label: 'Ciclo Personalizado (N dias trabalho × M folgas)',
    shortLabel: 'Ciclo N×M',
    category: 'Personalizada',
    description: 'Qualquer escala cíclica sob medida (ex.: 2x2, 3x3, 4x4, 7x2, 14x14).',
    mode: 'cycle',
    defaultWorkDays: 2,
    defaultOffDays: 2,
  },
  {
    type: 'personalizada_semanal',
    label: 'Grade Semanal Personalizada (Horários por Dia)',
    shortLabel: 'Personalizada',
    category: 'Personalizada',
    description: 'Configure horários independentes para cada dia da semana (ex.: sexta reduzida ou sábado meio período).',
    mode: 'per-day',
  },
];

export const WEEKDAY_OPTIONS: { index: WeekdayIndex; short: string; label: string }[] = [
  { index: 1, short: 'Seg', label: 'Segunda-feira' },
  { index: 2, short: 'Ter', label: 'Terça-feira' },
  { index: 3, short: 'Qua', label: 'Quarta-feira' },
  { index: 4, short: 'Qui', label: 'Quinta-feira' },
  { index: 5, short: 'Sex', label: 'Sexta-feira' },
  { index: 6, short: 'Sáb', label: 'Sábado' },
  { index: 0, short: 'Dom', label: 'Domingo' },
];

export interface SchedulePresetTemplate {
  id: string;
  label: string;
  subtitle: string;
  build: (anchorDate?: string) => OperatorWorkSchedule;
}

export function getTodayLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const parsed = parseDateKey(dateKey);
  const utc = Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays);
  const next = new Date(utc);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const SCHEDULE_PRESET_TEMPLATES: SchedulePresetTemplate[] = [
  {
    id: '5x2-comercial',
    label: '5x2 Comercial (08:00–17:24)',
    subtitle: 'Seg a Sex · 1h de intervalo',
    build: () => ({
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
    }),
  },
  {
    id: '5x2-admin',
    label: '5x2 Administrativo (09:00–18:24)',
    subtitle: 'Seg a Sex · 1h de intervalo',
    build: () => ({
      type: '5x2',
      presetLabel: '5x2 Administrativo',
      startTime: '09:00',
      endTime: '18:24',
      breakStartTime: '12:30',
      breakEndTime: '13:30',
      weeklyDays: [1, 2, 3, 4, 5],
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    }),
  },
  {
    id: '6x1-manha',
    label: '6x1 Manhã (06:00–14:00)',
    subtitle: 'Seg a Sáb · Folga Domingo',
    build: () => ({
      type: '6x1',
      presetLabel: '6x1 Manhã',
      startTime: '06:00',
      endTime: '14:00',
      breakStartTime: '10:00',
      breakEndTime: '10:30',
      weeklyDays: [1, 2, 3, 4, 5, 6],
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    }),
  },
  {
    id: '6x1-tarde',
    label: '6x1 Tarde (14:00–22:00)',
    subtitle: 'Seg a Sáb · Folga Domingo',
    build: () => ({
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
    }),
  },
  {
    id: '6x1-noite',
    label: '6x1 Noite (22:00–06:00)',
    subtitle: 'Seg a Sáb · Turno noturno',
    build: () => ({
      type: '6x1',
      presetLabel: '6x1 Noite',
      startTime: '22:00',
      endTime: '06:00',
      breakStartTime: '02:00',
      breakEndTime: '02:30',
      weeklyDays: [1, 2, 3, 4, 5, 6],
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    }),
  },
  {
    id: '12x36-diurno',
    label: '12x36 Diurno (07:00–19:00)',
    subtitle: '12h trabalho × 36h descanso',
    build: (anchorDate) => ({
      type: '12x36',
      presetLabel: '12x36 Diurno',
      startTime: '07:00',
      endTime: '19:00',
      breakStartTime: '12:00',
      breakEndTime: '13:00',
      workDaysCount: 1,
      offDaysCount: 1,
      anchorDate: anchorDate || getTodayLocalDateKey(),
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    }),
  },
  {
    id: '12x36-noturno',
    label: '12x36 Noturno (19:00–07:00)',
    subtitle: '12h trabalho × 36h descanso',
    build: (anchorDate) => ({
      type: '12x36',
      presetLabel: '12x36 Noturno',
      startTime: '19:00',
      endTime: '07:00',
      breakStartTime: '00:00',
      breakEndTime: '01:00',
      workDaysCount: 1,
      offDaysCount: 1,
      anchorDate: anchorDate || getTodayLocalDateKey(),
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    }),
  },
  {
    id: '24x48-plantao',
    label: '24x48 Plantão (07:00–07:00)',
    subtitle: '24h contínuas × 48h descanso',
    build: (anchorDate) => ({
      type: '24x48',
      presetLabel: '24x48 Plantão',
      startTime: '07:00',
      endTime: '07:00',
      workDaysCount: 1,
      offDaysCount: 2,
      anchorDate: anchorDate || getTodayLocalDateKey(),
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    }),
  },
  {
    id: '4x2-revezamento',
    label: '4x2 Revezamento (08:00–17:00)',
    subtitle: '4 dias trabalho × 2 folgas',
    build: (anchorDate) => ({
      type: '4x2',
      presetLabel: '4x2 Revezamento',
      startTime: '08:00',
      endTime: '17:00',
      breakStartTime: '12:00',
      breakEndTime: '13:00',
      workDaysCount: 4,
      offDaysCount: 2,
      anchorDate: anchorDate || getTodayLocalDateKey(),
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    }),
  },
  {
    id: '6x2-revezamento',
    label: '6x2 Revezamento (06:00–14:20)',
    subtitle: '6 dias trabalho × 2 folgas',
    build: (anchorDate) => ({
      type: '6x2',
      presetLabel: '6x2 Revezamento',
      startTime: '06:00',
      endTime: '14:20',
      breakStartTime: '10:30',
      breakEndTime: '11:30',
      workDaysCount: 6,
      offDaysCount: 2,
      anchorDate: anchorDate || getTodayLocalDateKey(),
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    }),
  },
];

function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateKey || '').trim());
  if (!match) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  }
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10),
    day: Number.parseInt(match[3], 10),
  };
}

export function isValidTimeString(value?: string): value is string {
  if (!value) return false;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

export function parseTimeToMinutes(timeStr: string, fallbackMinutes = 480): number {
  if (!isValidTimeString(timeStr)) return fallbackMinutes;
  const [h, m] = timeStr.trim().split(':').map((n) => Number.parseInt(n, 10));
  return h * 60 + m;
}

export function formatMinutesToHHmm(totalMins: number): string {
  const norm = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = String(Math.floor(norm / 60)).padStart(2, '0');
  const m = String(norm % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function computeShiftDurationMinutes(
  startTime: string,
  endTime: string,
  scheduleType?: WorkScheduleType,
  breakStartTime?: string,
  breakEndTime?: string,
): { grossMinutes: number; netMinutes: number; breakMinutes: number; isOvernight: boolean } {
  const start = parseTimeToMinutes(startTime, 480);
  const end = parseTimeToMinutes(endTime, 1020);
  const is24h = scheduleType === '24x48' && start === end;
  const isOvernight = !is24h && end <= start;
  const grossMinutes = is24h ? 1440 : isOvernight ? 1440 - start + end : end - start;

  let breakMinutes = 0;
  if (isValidTimeString(breakStartTime) && isValidTimeString(breakEndTime)) {
    const bStart = parseTimeToMinutes(breakStartTime!, 0);
    const bEnd = parseTimeToMinutes(breakEndTime!, 0);
    const rawBreak = bEnd > bStart ? bEnd - bStart : bEnd < bStart ? 1440 - bStart + bEnd : 0;
    if (rawBreak > 0 && rawBreak < grossMinutes) {
      breakMinutes = rawBreak;
    }
  }

  return {
    grossMinutes,
    netMinutes: Math.max(0, grossMinutes - breakMinutes),
    breakMinutes,
    isOvernight,
  };
}

export function formatDurationCompact(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export function buildDefaultScheduleFromLegacyShift(legacyShift?: string): OperatorWorkSchedule {
  const text = (legacyShift || '').toLowerCase();
  const todayKey = getTodayLocalDateKey();
  if (text.includes('tarde') || text.includes('14h-22h') || text.includes('14:00')) {
    return {
      type: '6x1',
      presetLabel: 'Tarde',
      startTime: '14:00',
      endTime: '22:00',
      breakStartTime: '18:00',
      breakEndTime: '18:30',
      weeklyDays: [1, 2, 3, 4, 5, 6],
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    };
  }
  if (text.includes('noite') || text.includes('noturno') || text.includes('19:00') || text.includes('22h-06h') || text.includes('22:00')) {
    return {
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
  }
  return {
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
}

export function sanitizeWorkSchedule(raw?: Partial<OperatorWorkSchedule> | null): OperatorWorkSchedule {
  const base = buildDefaultScheduleFromLegacyShift();
  if (!raw || typeof raw !== 'object') return base;

  const validTypes = new Set<WorkScheduleType>(SCHEDULE_TYPE_CATALOG.map((c) => c.type));
  const type: WorkScheduleType =
    raw.type && validTypes.has(raw.type) ? raw.type : base.type;

  const startTime = isValidTimeString(raw.startTime) ? raw.startTime!.trim() : base.startTime;
  const endTime = isValidTimeString(raw.endTime) ? raw.endTime!.trim() : base.endTime;

  const breakStartTime = isValidTimeString(raw.breakStartTime)
    ? raw.breakStartTime!.trim()
    : undefined;
  const breakEndTime = isValidTimeString(raw.breakEndTime)
    ? raw.breakEndTime!.trim()
    : undefined;

  const weeklyDaysRaw = Array.isArray(raw.weeklyDays)
    ? raw.weeklyDays.filter((d): d is WeekdayIndex => Number.isInteger(d) && d >= 0 && d <= 6)
    : undefined;
  const uniqueWeeklyDays =
    weeklyDaysRaw && weeklyDaysRaw.length > 0
      ? Array.from(new Set(weeklyDaysRaw))
      : type === '6x1'
        ? ([1, 2, 3, 4, 5, 6] as WeekdayIndex[])
        : ([1, 2, 3, 4, 5] as WeekdayIndex[]);

  let dailyOverrides: OperatorWorkSchedule['dailyOverrides'] | undefined;
  if (raw.dailyOverrides && typeof raw.dailyOverrides === 'object') {
    const cleaned: Partial<Record<WeekdayIndex, DailyScheduleOverride>> = {};
    for (const dayIdx of [0, 1, 2, 3, 4, 5, 6] as WeekdayIndex[]) {
      const ov = raw.dailyOverrides[dayIdx];
      if (ov && typeof ov === 'object') {
        cleaned[dayIdx] = {
          enabled: Boolean(ov.enabled),
          startTime: isValidTimeString(ov.startTime) ? ov.startTime.trim() : startTime,
          endTime: isValidTimeString(ov.endTime) ? ov.endTime.trim() : endTime,
          breakStartTime: isValidTimeString(ov.breakStartTime) ? ov.breakStartTime.trim() : undefined,
          breakEndTime: isValidTimeString(ov.breakEndTime) ? ov.breakEndTime.trim() : undefined,
        };
      }
    }
    dailyOverrides = cleaned;
  }

  const meta = SCHEDULE_TYPE_CATALOG.find((c) => c.type === type);
  const workDaysCount =
    type === '12x36'
      ? 1
      : type === '24x48'
        ? 1
        : type === '4x2'
          ? 4
          : type === '5x1'
            ? 5
            : type === '6x2'
              ? 6
              : Math.max(
                  1,
                  Math.min(30, Math.round(Number(raw.workDaysCount) || meta?.defaultWorkDays || 1)),
                );

  const offDaysCount =
    type === '12x36'
      ? 1
      : type === '24x48'
        ? 2
        : type === '4x2'
          ? 2
          : type === '5x1'
            ? 1
            : type === '6x2'
              ? 2
              : Math.max(
                  1,
                  Math.min(30, Math.round(Number(raw.offDaysCount) || meta?.defaultOffDays || 1)),
                );

  const anchorDate =
    typeof raw.anchorDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.anchorDate.trim())
      ? raw.anchorDate.trim()
      : getTodayLocalDateKey();

  const toleranceBeforeMinutes = Math.max(
    0,
    Math.min(180, Math.round(Number(raw.toleranceBeforeMinutes ?? 15))),
  );
  const toleranceAfterMinutes = Math.max(
    0,
    Math.min(180, Math.round(Number(raw.toleranceAfterMinutes ?? 15))),
  );

  return {
    type,
    presetLabel: typeof raw.presetLabel === 'string' ? raw.presetLabel.trim() : undefined,
    startTime,
    endTime,
    breakStartTime,
    breakEndTime,
    weeklyDays: uniqueWeeklyDays,
    dailyOverrides,
    workDaysCount,
    offDaysCount,
    anchorDate,
    toleranceBeforeMinutes,
    toleranceAfterMinutes,
    restrictAccessOutsideSchedule: Boolean(raw.restrictAccessOutsideSchedule),
  };
}

export function validateWorkSchedule(schedule: OperatorWorkSchedule): {
  valid: boolean;
  message?: string;
} {
  if (!isValidTimeString(schedule.startTime) || !isValidTimeString(schedule.endTime)) {
    return { valid: false, message: 'Informe horários válidos de entrada e saída (HH:MM).' };
  }

  if (schedule.type !== '24x48' && schedule.startTime === schedule.endTime) {
    return {
      valid: false,
      message: 'O horário de saída deve ser diferente do horário de entrada (exceto plantão 24x48).',
    };
  }

  if (schedule.type === '5x2' || schedule.type === '6x1') {
    const count = schedule.weeklyDays?.length ?? 0;
    if (count === 0) {
      return { valid: false, message: 'Selecione pelo menos 1 dia de trabalho na semana.' };
    }
    if (schedule.type === '5x2' && count !== 5) {
      return {
        valid: false,
        message: 'Na escala 5x2 devem ser marcados exatamente 5 dias de trabalho e 2 folgas.',
      };
    }
    if (schedule.type === '6x1' && count !== 6) {
      return {
        valid: false,
        message: 'Na escala 6x1 devem ser marcados exatamente 6 dias de trabalho e 1 folga.',
      };
    }
  }

  if (schedule.type === 'personalizada_semanal') {
    const overrides = schedule.dailyOverrides;
    const activeOverrides = overrides
      ? Object.values(overrides).filter((d) => d && d.enabled)
      : [];
    const fallbackDays = schedule.weeklyDays?.length ?? 0;
    if (activeOverrides.length === 0 && fallbackDays === 0) {
      return {
        valid: false,
        message: 'Ative pelo menos 1 dia da semana na grade personalizada.',
      };
    }
    for (const ov of activeOverrides) {
      if (!ov) continue;
      if (!isValidTimeString(ov.startTime) || !isValidTimeString(ov.endTime)) {
        return { valid: false, message: 'Preencha horários válidos nos dias habilitados.' };
      }
      if (ov.startTime === ov.endTime) {
        return { valid: false, message: 'Entrada e saída não podem ser iguais em um dia habilitado.' };
      }
    }
  }

  if (schedule.type === 'personalizada_ciclo') {
    const w = schedule.workDaysCount ?? 0;
    const o = schedule.offDaysCount ?? 0;
    if (!Number.isInteger(w) || w < 1 || w > 30 || !Number.isInteger(o) || o < 1 || o > 30) {
      return {
        valid: false,
        message: 'Informe entre 1 e 30 dias para trabalho e descanso no ciclo personalizado.',
      };
    }
  }

  return { valid: true };
}

export function getCycleCounts(schedule: OperatorWorkSchedule): { work: number; off: number } {
  switch (schedule.type) {
    case '12x36':
      return { work: 1, off: 1 };
    case '24x48':
      return { work: 1, off: 2 };
    case '4x2':
      return { work: 4, off: 2 };
    case '5x1':
      return { work: 5, off: 1 };
    case '6x2':
      return { work: 6, off: 2 };
    case 'personalizada_ciclo':
      return {
        work: Math.max(1, schedule.workDaysCount ?? 2),
        off: Math.max(1, schedule.offDaysCount ?? 2),
      };
    default:
      return { work: 5, off: 2 };
  }
}

export function getDayScheduleForDateKey(
  schedule: OperatorWorkSchedule,
  dateKey: string,
): {
  isWorkDay: boolean;
  startTime: string;
  endTime: string;
  breakStartTime?: string;
  breakEndTime?: string;
  is24HourDuty: boolean;
} {
  const { year, month, day } = parseDateKey(dateKey);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay() as WeekdayIndex;

  if (schedule.type === '5x2' || schedule.type === '6x1') {
    const days = schedule.weeklyDays ?? [1, 2, 3, 4, 5];
    return {
      isWorkDay: days.includes(weekday),
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      breakStartTime: schedule.breakStartTime,
      breakEndTime: schedule.breakEndTime,
      is24HourDuty: false,
    };
  }

  if (schedule.type === 'personalizada_semanal') {
    const ov = schedule.dailyOverrides?.[weekday];
    if (ov) {
      return {
        isWorkDay: ov.enabled,
        startTime: ov.startTime,
        endTime: ov.endTime,
        breakStartTime: ov.breakStartTime,
        breakEndTime: ov.breakEndTime,
        is24HourDuty: false,
      };
    }
    const days = schedule.weeklyDays ?? [1, 2, 3, 4, 5];
    return {
      isWorkDay: days.includes(weekday),
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      breakStartTime: schedule.breakStartTime,
      breakEndTime: schedule.breakEndTime,
      is24HourDuty: false,
    };
  }

  // Cyclic schedules: 12x36, 24x48, 4x2, 5x1, 6x2, personalizada_ciclo
  const anchor = parseDateKey(schedule.anchorDate || dateKey);
  const targetUtc = Date.UTC(year, month - 1, day);
  const anchorUtc = Date.UTC(anchor.year, anchor.month - 1, anchor.day);
  const diffDays = Math.round((targetUtc - anchorUtc) / 86_400_000);

  const { work, off } = getCycleCounts(schedule);
  const cycleLength = work + off;
  const indexInCycle = ((diffDays % cycleLength) + cycleLength) % cycleLength;
  const isWorkDay = indexInCycle < work;

  return {
    isWorkDay,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    breakStartTime: schedule.breakStartTime,
    breakEndTime: schedule.breakEndTime,
    is24HourDuty: schedule.type === '24x48',
  };
}

export type OperatorLiveShiftStatus = 'on_shift' | 'on_break' | 'off_hours' | 'day_off';

export interface OperatorScheduleEvaluation {
  status: OperatorLiveShiftStatus;
  statusLabel: string;
  canAccess: boolean;
  isWithinWindow: boolean;
  isOnBreak: boolean;
  isDayOffToday: boolean;
  todayWindowLabel: string;
  activeShiftEnd?: Date;
  nextShiftStart?: Date;
  nextShiftLabel?: string;
}

function makeLocalDateTime(dateKey: string, minutesFromMidnight: number): Date {
  const { year, month, day } = parseDateKey(dateKey);
  const base = new Date(year, month - 1, day, 0, 0, 0, 0);
  base.setMinutes(minutesFromMidnight);
  return base;
}

export function evaluateOperatorScheduleAt(
  rawSchedule: OperatorWorkSchedule | undefined,
  legacyShift?: string,
  atDate: Date = new Date(),
): OperatorScheduleEvaluation {
  const schedule = rawSchedule
    ? sanitizeWorkSchedule(rawSchedule)
    : buildDefaultScheduleFromLegacyShift(legacyShift);

  const tolBefore = schedule.toleranceBeforeMinutes ?? 15;
  const tolAfter = schedule.toleranceAfterMinutes ?? 15;
  const nowMs = atDate.getTime();
  const todayKey = getTodayLocalDateKey(atDate);
  const todayPlan = getDayScheduleForDateKey(schedule, todayKey);

  const todayWindowLabel = todayPlan.isWorkDay
    ? `${todayPlan.startTime}–${todayPlan.endTime}`
    : 'Folga programada';

  const candidateOffsets = [-1, 0, 1];
  for (const offset of candidateOffsets) {
    const dayKey = addDaysToDateKey(todayKey, offset);
    const plan = getDayScheduleForDateKey(schedule, dayKey);
    if (!plan.isWorkDay) continue;

    const startMins = parseTimeToMinutes(plan.startTime, 480);
    const endMins = parseTimeToMinutes(plan.endTime, 1020);
    const shiftStartDate = makeLocalDateTime(dayKey, startMins);

    let durationMins: number;
    if (plan.is24HourDuty) {
      durationMins = 1440;
    } else if (endMins <= startMins) {
      durationMins = 1440 - startMins + endMins;
    } else {
      durationMins = endMins - startMins;
    }

    const shiftEndDate = new Date(shiftStartDate.getTime() + durationMins * 60_000);
    const allowedStartMs = shiftStartDate.getTime() - tolBefore * 60_000;
    const allowedEndMs = shiftEndDate.getTime() + tolAfter * 60_000;

    if (nowMs >= allowedStartMs && nowMs <= allowedEndMs) {
      let isOnBreak = false;
      if (isValidTimeString(plan.breakStartTime) && isValidTimeString(plan.breakEndTime)) {
        const bStartMins = parseTimeToMinutes(plan.breakStartTime!, 0);
        const bEndMins = parseTimeToMinutes(plan.breakEndTime!, 0);
        let breakOffsetMins = bStartMins - startMins;
        if (breakOffsetMins < 0) breakOffsetMins += 1440;
        let breakDurationMins = bEndMins - bStartMins;
        if (breakDurationMins <= 0) breakDurationMins += 1440;
        if (breakDurationMins > 0 && breakDurationMins < durationMins) {
          const breakStartMs = shiftStartDate.getTime() + breakOffsetMins * 60_000;
          const breakEndMs = breakStartMs + breakDurationMins * 60_000;
          if (nowMs >= breakStartMs && nowMs <= breakEndMs) {
            isOnBreak = true;
          }
        }
      }

      return {
        status: isOnBreak ? 'on_break' : 'on_shift',
        statusLabel: isOnBreak ? 'Em Intervalo' : 'Em Turno',
        canAccess: true,
        isWithinWindow: true,
        isOnBreak,
        isDayOffToday: false,
        todayWindowLabel: `${plan.startTime}–${plan.endTime}`,
        activeShiftEnd: shiftEndDate,
      };
    }
  }

  // Find next upcoming shift in next 35 days
  let nextShiftStart: Date | undefined;
  let nextShiftLabel: string | undefined;
  for (let offset = 0; offset <= 35; offset++) {
    const dayKey = addDaysToDateKey(todayKey, offset);
    const plan = getDayScheduleForDateKey(schedule, dayKey);
    if (!plan.isWorkDay) continue;
    const startMins = parseTimeToMinutes(plan.startTime, 480);
    const candidateStart = makeLocalDateTime(dayKey, startMins);
    if (candidateStart.getTime() > nowMs) {
      nextShiftStart = candidateStart;
      nextShiftLabel = `${candidateStart.toLocaleDateString('pt-BR', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      })} às ${plan.startTime}`;
      break;
    }
  }

  const restricted = Boolean(schedule.restrictAccessOutsideSchedule);

  return {
    status: todayPlan.isWorkDay ? 'off_hours' : 'day_off',
    statusLabel: todayPlan.isWorkDay ? 'Fora do Horário' : 'De Folga',
    canAccess: !restricted,
    isWithinWindow: false,
    isOnBreak: false,
    isDayOffToday: !todayPlan.isWorkDay,
    todayWindowLabel,
    nextShiftStart,
    nextShiftLabel,
  };
}

export function formatScheduleSummary(
  rawSchedule?: OperatorWorkSchedule,
  legacyShift?: string,
): string {
  if (!rawSchedule) {
    return legacyShift || '5x2 · 06:00–14:00';
  }
  const s = sanitizeWorkSchedule(rawSchedule);
  const timeRange =
    s.type === '24x48' ? `${s.startTime} (24h)` : `${s.startTime}–${s.endTime}`;

  if (s.type === '5x2') {
    const days = s.weeklyDays ?? [1, 2, 3, 4, 5];
    const isMonFri =
      days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d as WeekdayIndex));
    const daysLabel = isMonFri
      ? 'Seg–Sex'
      : WEEKDAY_OPTIONS.filter((w) => days.includes(w.index))
          .map((w) => w.short)
          .join(', ');
    return `5x2 · ${daysLabel} · ${timeRange}`;
  }

  if (s.type === '6x1') {
    const days = s.weeklyDays ?? [1, 2, 3, 4, 5, 6];
    const offDay = WEEKDAY_OPTIONS.find((w) => !days.includes(w.index));
    const offLabel = offDay ? `Folga ${offDay.short}` : '6 dias/sem';
    return `6x1 · ${offLabel} · ${timeRange}`;
  }

  if (s.type === '12x36') {
    const startH = parseTimeToMinutes(s.startTime, 360) / 60;
    const period = startH >= 16 || startH < 5 ? 'Noturno' : 'Diurno';
    return `12x36 ${period} · ${timeRange}`;
  }

  if (s.type === '24x48') {
    return `24x48 · Início ${s.startTime}`;
  }

  if (s.type === '4x2' || s.type === '5x1' || s.type === '6x2') {
    return `${s.type} · ${timeRange}`;
  }

  if (s.type === 'personalizada_ciclo') {
    return `Escala ${s.workDaysCount ?? 2}x${s.offDaysCount ?? 2} · ${timeRange}`;
  }

  if (s.type === 'personalizada_semanal') {
    const active = WEEKDAY_OPTIONS.filter((w) => {
      const ov = s.dailyOverrides?.[w.index];
      return ov ? ov.enabled : (s.weeklyDays ?? []).includes(w.index);
    });
    if (active.length === 0) return 'Personalizada · Sem dias ativos';
    const first = active[0];
    const firstOv = s.dailyOverrides?.[first.index];
    const sampleTime = firstOv ? `${firstOv.startTime}–${firstOv.endTime}` : timeRange;
    const hasVaryingTimes = active.some((w) => {
      const ov = s.dailyOverrides?.[w.index];
      return ov && (`${ov.startTime}–${ov.endTime}` !== sampleTime);
    });
    return hasVaryingTimes
      ? `Personalizada · ${active.map((w) => w.short).join(', ')} (variado)`
      : `Personalizada · ${active.map((w) => w.short).join(', ')} · ${sampleTime}`;
  }

  return `${s.type} · ${timeRange}`;
}

export function getOperatorEffectiveSchedule(op: OperatorUser): OperatorWorkSchedule {
  if (op.workSchedule) return sanitizeWorkSchedule(op.workSchedule);
  return buildDefaultScheduleFromLegacyShift(op.shift);
}
