import type { FloorName } from '../types/keyVault';

export type BuildingKind = 'sede' | 'garagem';

export interface FloorVisualTheme {
  key: string;
  shortCode: string;
  label: string;
  building: BuildingKind;
  isPlaza: boolean;
  numericOrder: number;
  /** Thin top hairline color bar on cards and floor headers */
  barBg: string;
  /** Subtle background tint for floor section header bar */
  headerBg: string;
  /** Subtle border color for floor header & active floor rail button */
  headerBorder: string;
  /** Solid architectural floor plate (e.g. T, 1º, G1, Praça) */
  plateBg: string;
  plateText: string;
  /** Subtle inline code styling inside compact cards */
  badgeBg: string;
  badgeText: string;
  /** Active state in interactive floor elevator rail */
  railActiveBg: string;
  railActiveText: string;
  /** Card hover border highlight matching the floor zone */
  cardHoverBorder: string;
  /** Soft indicator dot inside floor rail */
  dotBg: string;
}

const SEDE_THEMES: Omit<
  FloorVisualTheme,
  'key' | 'shortCode' | 'label' | 'building' | 'isPlaza' | 'numericOrder'
>[] = [
  {
    // 0: Térreo — Slate Grafite Arquitetônico
    barBg: 'bg-slate-600',
    headerBg: 'bg-slate-100/80 dark:bg-slate-800/70',
    headerBorder: 'border-slate-300/80 dark:border-slate-700',
    plateBg: 'bg-slate-800 dark:bg-slate-700',
    plateText: 'text-white',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-700 dark:text-slate-200',
    railActiveBg: 'bg-slate-800 dark:bg-slate-600',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-slate-400 dark:hover:border-slate-500',
    dotBg: 'bg-slate-600 dark:bg-slate-400',
  },
  {
    // 1: Teal Esmeralda
    barBg: 'bg-teal-500',
    headerBg: 'bg-teal-50/75 dark:bg-teal-950/40',
    headerBorder: 'border-teal-200/80 dark:border-teal-800/60',
    plateBg: 'bg-teal-700',
    plateText: 'text-white',
    badgeBg: 'bg-teal-50 dark:bg-teal-950/60',
    badgeText: 'text-teal-800 dark:text-teal-300',
    railActiveBg: 'bg-teal-700',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-teal-300 dark:hover:border-teal-700',
    dotBg: 'bg-teal-500',
  },
  {
    // 2: Índigo Cobalto
    barBg: 'bg-indigo-500',
    headerBg: 'bg-indigo-50/75 dark:bg-indigo-950/40',
    headerBorder: 'border-indigo-200/80 dark:border-indigo-800/60',
    plateBg: 'bg-indigo-700',
    plateText: 'text-white',
    badgeBg: 'bg-indigo-50 dark:bg-indigo-950/60',
    badgeText: 'text-indigo-800 dark:text-indigo-300',
    railActiveBg: 'bg-indigo-700',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-indigo-300 dark:hover:border-indigo-700',
    dotBg: 'bg-indigo-500',
  },
  {
    // 3: Âmbar Ocre
    barBg: 'bg-amber-500',
    headerBg: 'bg-amber-50/80 dark:bg-amber-950/40',
    headerBorder: 'border-amber-200/80 dark:border-amber-800/60',
    plateBg: 'bg-amber-600',
    plateText: 'text-white',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/60',
    badgeText: 'text-amber-800 dark:text-amber-300',
    railActiveBg: 'bg-amber-600',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-amber-300 dark:hover:border-amber-700',
    dotBg: 'bg-amber-500',
  },
  {
    // 4: Azul Céu
    barBg: 'bg-sky-500',
    headerBg: 'bg-sky-50/80 dark:bg-sky-950/40',
    headerBorder: 'border-sky-200/80 dark:border-sky-800/60',
    plateBg: 'bg-sky-700',
    plateText: 'text-white',
    badgeBg: 'bg-sky-50 dark:bg-sky-950/60',
    badgeText: 'text-sky-800 dark:text-sky-300',
    railActiveBg: 'bg-sky-700',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-sky-300 dark:hover:border-sky-700',
    dotBg: 'bg-sky-500',
  },
  {
    // 5: Violeta
    barBg: 'bg-violet-500',
    headerBg: 'bg-violet-50/75 dark:bg-violet-950/40',
    headerBorder: 'border-violet-200/80 dark:border-violet-800/60',
    plateBg: 'bg-violet-700',
    plateText: 'text-white',
    badgeBg: 'bg-violet-50 dark:bg-violet-950/60',
    badgeText: 'text-violet-800 dark:text-violet-300',
    railActiveBg: 'bg-violet-700',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-violet-300 dark:hover:border-violet-700',
    dotBg: 'bg-violet-500',
  },
  {
    // 6: Rosa Coral
    barBg: 'bg-rose-500',
    headerBg: 'bg-rose-50/75 dark:bg-rose-950/40',
    headerBorder: 'border-rose-200/80 dark:border-rose-800/60',
    plateBg: 'bg-rose-700',
    plateText: 'text-white',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/60',
    badgeText: 'text-rose-800 dark:text-rose-300',
    railActiveBg: 'bg-rose-700',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-rose-300 dark:hover:border-rose-700',
    dotBg: 'bg-rose-500',
  },
  {
    // 7: Laranja Terracota
    barBg: 'bg-orange-500',
    headerBg: 'bg-orange-50/80 dark:bg-orange-950/40',
    headerBorder: 'border-orange-200/80 dark:border-orange-800/60',
    plateBg: 'bg-orange-600',
    plateText: 'text-white',
    badgeBg: 'bg-orange-50 dark:bg-orange-950/60',
    badgeText: 'text-orange-800 dark:text-orange-300',
    railActiveBg: 'bg-orange-600',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-orange-300 dark:hover:border-orange-700',
    dotBg: 'bg-orange-500',
  },
];

const GARAGE_THEMES: Omit<
  FloorVisualTheme,
  'key' | 'shortCode' | 'label' | 'building' | 'isPlaza' | 'numericOrder'
>[] = [
  {
    // Ciano Ardósia (Garagem G1, G3, G5)
    barBg: 'bg-cyan-600',
    headerBg: 'bg-cyan-50/75 dark:bg-cyan-950/40',
    headerBorder: 'border-cyan-200/80 dark:border-cyan-800/60',
    plateBg: 'bg-cyan-700',
    plateText: 'text-white',
    badgeBg: 'bg-cyan-50 dark:bg-cyan-950/60',
    badgeText: 'text-cyan-800 dark:text-cyan-300',
    railActiveBg: 'bg-cyan-700',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-cyan-300 dark:hover:border-cyan-700',
    dotBg: 'bg-cyan-600',
  },
  {
    // Azul Marinho Metálico (Garagem G2, G4)
    barBg: 'bg-blue-600',
    headerBg: 'bg-blue-50/75 dark:bg-blue-950/40',
    headerBorder: 'border-blue-200/80 dark:border-blue-800/60',
    plateBg: 'bg-blue-700',
    plateText: 'text-white',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/60',
    badgeText: 'text-blue-800 dark:text-blue-300',
    railActiveBg: 'bg-blue-700',
    railActiveText: 'text-white',
    cardHoverBorder: 'hover:border-blue-300 dark:hover:border-blue-700',
    dotBg: 'bg-blue-600',
  },
];

const PLAZA_THEME: Omit<
  FloorVisualTheme,
  'key' | 'shortCode' | 'label' | 'building' | 'isPlaza' | 'numericOrder'
> = {
  // Verde Botânico — Praça com Jardins, Lanchonetes e Eventos
  barBg: 'bg-emerald-600',
  headerBg: 'bg-emerald-50/85 dark:bg-emerald-950/45',
  headerBorder: 'border-emerald-300/80 dark:border-emerald-800/60',
  plateBg: 'bg-emerald-700',
  plateText: 'text-white',
  badgeBg: 'bg-emerald-50 dark:bg-emerald-950/60',
  badgeText: 'text-emerald-800 dark:text-emerald-300',
  railActiveBg: 'bg-emerald-700',
  railActiveText: 'text-white',
  cardHoverBorder: 'hover:border-emerald-400 dark:hover:border-emerald-700',
  dotBg: 'bg-emerald-600',
};

export function isGarageFloor(floorName: FloorName): boolean {
  const n = floorName.trim().toLowerCase();
  return n.startsWith('garagem') || n.startsWith('praça') || n.startsWith('praca');
}

export function isPlazaFloor(floorName: FloorName): boolean {
  const n = floorName.trim().toLowerCase();
  return n.includes('praça') || n.includes('praca') || n.includes('jardim') || n.includes('evento');
}

export function parseFloorOrder(floorName: FloorName): number {
  const normalized = floorName.trim().toLowerCase();
  if (normalized.includes('térreo') || normalized.includes('terreo')) return 0;
  const match = normalized.match(/\d+/);
  if (match) return Number.parseInt(match[0], 10);
  return 999;
}

export function getFloorIdentity(floorName: FloorName): FloorVisualTheme {
  const garage = isGarageFloor(floorName);
  const plaza = garage && isPlazaFloor(floorName);
  const order = parseFloorOrder(floorName);

  if (garage) {
    let shortCode = order < 999 ? `G${order}` : 'GAR';
    if (plaza) {
      const parenMatch = floorName.match(/\(([^)]+)\)/);
      const customLabel = parenMatch ? parenMatch[1].trim() : '';
      if (!customLabel || customLabel === 'Praça · Jardins e Eventos') {
        shortCode = 'Praça';
      } else {
        shortCode = customLabel.length <= 18 ? customLabel : 'Praça';
      }
    }
    const palette = plaza
      ? PLAZA_THEME
      : GARAGE_THEMES[Math.max(0, order - 1) % GARAGE_THEMES.length];

    return {
      key: floorName,
      shortCode,
      label: floorName,
      building: 'garagem',
      isPlaza: plaza,
      numericOrder: 1000 + order,
      ...palette,
    };
  }

  let shortCode = floorName;
  if (order === 0) {
    shortCode = 'T';
  } else if (order < 999) {
    shortCode = `${order}º`;
  } else {
    shortCode = floorName.slice(0, 3).toUpperCase();
  }

  const themeIndex =
    order < 999
      ? order % SEDE_THEMES.length
      : Math.abs(floorName.length) % SEDE_THEMES.length;
  const palette = SEDE_THEMES[themeIndex];

  return {
    key: floorName,
    shortCode,
    label: floorName,
    building: 'sede',
    isPlaza: false,
    numericOrder: order,
    ...palette,
  };
}
