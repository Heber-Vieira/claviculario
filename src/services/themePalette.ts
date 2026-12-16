import type { ThemePalette } from '../types/keyVault';

export const DEFAULT_THEME_PALETTE: ThemePalette = {
  id: 'localiza-green',
  name: 'Verde ClaviTech (Padrão)',
  primary: '#007A33',
  hover: '#009B3A',
  soft: '#E6F4EA',
  source: 'preset',
};

export const PRESET_PALETTES: ThemePalette[] = [
  DEFAULT_THEME_PALETTE,
  {
    id: 'corporate-blue',
    name: 'Azul Corporativo',
    primary: '#0F4C81',
    hover: '#1D63A1',
    soft: '#EBF4FC',
    source: 'preset',
  },
  {
    id: 'indigo-tech',
    name: 'Índigo Tech',
    primary: '#3730A3',
    hover: '#4338CA',
    soft: '#EEF2FF',
    source: 'preset',
  },
  {
    id: 'emerald-urban',
    name: 'Esmeralda Profundo',
    primary: '#047857',
    hover: '#059669',
    soft: '#ECFDF5',
    source: 'preset',
  },
  {
    id: 'executive-slate',
    name: 'Grafite Executivo',
    primary: '#1E293B',
    hover: '#334155',
    soft: '#F1F5F9',
    source: 'preset',
  },
  {
    id: 'petrol-modern',
    name: 'Petróleo Moderno',
    primary: '#0E7490',
    hover: '#0891B2',
    soft: '#ECFEFF',
    source: 'preset',
  },
  {
    id: 'terracotta',
    name: 'Terracota Energia',
    primary: '#C2410C',
    hover: '#EA580C',
    soft: '#FFF7ED',
    source: 'preset',
  },
  {
    id: 'burgundy',
    name: 'Bordô Institucional',
    primary: '#881337',
    hover: '#9F1239',
    soft: '#FFF1F2',
    source: 'preset',
  },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0, g: 122, b: 51 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

function relativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const cn = c / 255;
    return cn <= 0.03928 ? cn / 12.92 : Math.pow((cn + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastWithWhite(r: number, g: number, b: number): number {
  const lum = relativeLuminance(r, g, b);
  return 1.05 / (lum + 0.05);
}

/**
 * Ensures the primary color keeps crisp WCAG AA contrast (>= 4.5:1) against white text,
 * generates an accessible hover variant and a soft pastel tint.
 */
export function buildPaletteFromHex(
  baseHex: string,
  name: string,
  source: ThemePalette['source'],
  id?: string,
): ThemePalette {
  const rgb = hexToRgb(baseHex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

  let primaryRgb = rgb;
  let adjustedL = hsl.l;

  // Darken gently if too bright for crisp white text on buttons
  while (contrastWithWhite(primaryRgb.r, primaryRgb.g, primaryRgb.b) < 4.5 && adjustedL > 12) {
    adjustedL -= 2;
    primaryRgb = hslToRgb(hsl.h, hsl.s, adjustedL);
  }

  const primaryHex = rgbToHex(primaryRgb.r, primaryRgb.g, primaryRgb.b);

  // Hover color: slightly brighter (or darker if already bright)
  const hoverL = adjustedL < 36 ? clamp(adjustedL + 8, 12, 48) : clamp(adjustedL - 6, 10, 45);
  const hoverRgb = hslToRgb(hsl.h, hsl.s, hoverL);
  const hoverHex = rgbToHex(hoverRgb.r, hoverRgb.g, hoverRgb.b);

  // Soft background: mix 10% primary + 90% white
  const softHex = rgbToHex(
    primaryRgb.r * 0.1 + 255 * 0.9,
    primaryRgb.g * 0.1 + 255 * 0.9,
    primaryRgb.b * 0.1 + 255 * 0.9,
  );

  return {
    id: id ?? `${source}-${primaryHex.slice(1).toLowerCase()}`,
    name,
    primary: primaryHex,
    hover: hoverHex,
    soft: softHex,
    source,
  };
}

export type ColorMode = 'light' | 'dark';

const COLOR_MODE_STORAGE_KEY = 'clavitech_color_mode';
const DEFAULT_COLOR_MODE_STORAGE_KEY = 'clavitech_default_color_mode';

export function getDefaultColorMode(): ColorMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const raw = window.localStorage.getItem(DEFAULT_COLOR_MODE_STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function setDefaultColorMode(mode: ColorMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEFAULT_COLOR_MODE_STORAGE_KEY, mode);
    window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
  applyColorModeToDocument(mode);
}

export function getStoredColorMode(): ColorMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const active = window.localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    if (active === 'dark' || active === 'light') return active;
    return getDefaultColorMode();
  } catch {
    return 'light';
  }
}

export function saveColorMode(mode: ColorMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore
  }
  applyColorModeToDocument(mode);
}

export function applyColorModeToDocument(mode: ColorMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function applyThemePaletteToDocument(palette: ThemePalette): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const pRgb = hexToRgb(palette.primary);
  const hRgb = hexToRgb(palette.hover);
  const pHsl = rgbToHsl(pRgb.r, pRgb.g, pRgb.b);

  // Build a high-contrast lightened brand accent for text/icons on Dark Mode surfaces (#090D16 / #111827)
  const darkTextL = Math.max(66, Math.min(78, pHsl.l + 36));
  const darkTextS = pHsl.s < 12 ? 18 : Math.max(58, Math.min(88, pHsl.s + 10));
  const darkTextRgb = hslToRgb(pHsl.h, darkTextS, darkTextL);
  const darkTextHex = rgbToHex(darkTextRgb.r, darkTextRgb.g, darkTextRgb.b);

  root.style.setProperty('--primary-color', palette.primary);
  root.style.setProperty('--brand-primary', palette.primary);
  root.style.setProperty('--brand-hover', palette.hover);
  root.style.setProperty('--brand-hover-rgb', `${hRgb.r}, ${hRgb.g}, ${hRgb.b}`);

  // Light Mode brand surface/text tokens
  root.style.setProperty('--brand-soft-light', palette.soft);
  root.style.setProperty('--brand-soft-tint-light', `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.08)`);
  root.style.setProperty('--brand-border-soft-light', `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.30)`);
  root.style.setProperty('--brand-text-light', palette.primary);

  // Dark Mode brand surface/text tokens (translucent dark tint + luminous legible text)
  root.style.setProperty(
    '--brand-soft-dark',
    `rgba(${darkTextRgb.r}, ${darkTextRgb.g}, ${darkTextRgb.b}, 0.16)`,
  );
  root.style.setProperty(
    '--brand-soft-tint-dark',
    `rgba(${darkTextRgb.r}, ${darkTextRgb.g}, ${darkTextRgb.b}, 0.11)`,
  );
  root.style.setProperty(
    '--brand-border-soft-dark',
    `rgba(${darkTextRgb.r}, ${darkTextRgb.g}, ${darkTextRgb.b}, 0.38)`,
  );
  root.style.setProperty('--brand-text-dark', darkTextHex);

  // Remove any legacy inline overrides so :root and .dark in CSS switch cleanly
  root.style.removeProperty('--brand-soft');
  root.style.removeProperty('--brand-soft-tint');
  root.style.removeProperty('--brand-border-soft');
}

/**
 * Extracts up to 4 dominant distinct brand colors from an uploaded logo image Data URL.
 */
export function extractLogoColors(dataUrl: string): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve([]);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets = new Map<
          string,
          { rSum: number; gSum: number; bSum: number; count: number; score: number }
        >();
        const darkFallbacks = new Map<
          string,
          { rSum: number; gSum: number; bSum: number; count: number }
        >();

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 128) continue;

          // Ignore near-white pixels
          if (r > 235 && g > 235 && b > 235) continue;

          const { s, l } = rgbToHsl(r, g, b);

          // Collect darker monochrome candidates just in case logo is grayscale
          if (r < 200 && g < 200 && b < 200) {
            const dkKey = `${Math.floor(r / 32)}-${Math.floor(g / 32)}-${Math.floor(b / 32)}`;
            const dk = darkFallbacks.get(dkKey) ?? { rSum: 0, gSum: 0, bSum: 0, count: 0 };
            dk.rSum += r;
            dk.gSum += g;
            dk.bSum += b;
            dk.count += 1;
            darkFallbacks.set(dkKey, dk);
          }

          // Ignore near-black or low-saturation grays for vivid brand bucket
          if ((r < 25 && g < 25 && b < 25) || s < 14 || l < 8 || l > 92) continue;

          const key = `${Math.floor(r / 24)}-${Math.floor(g / 24)}-${Math.floor(b / 24)}`;
          const entry = buckets.get(key) ?? { rSum: 0, gSum: 0, bSum: 0, count: 0, score: 0 };
          entry.rSum += r;
          entry.gSum += g;
          entry.bSum += b;
          entry.count += 1;
          entry.score += 1 + s / 40;
          buckets.set(key, entry);
        }

        const sorted = Array.from(buckets.values()).sort((a, b) => b.score - a.score);
        const distinct: { r: number; g: number; b: number; hex: string }[] = [];

        for (const bucket of sorted) {
          const r = Math.round(bucket.rSum / bucket.count);
          const g = Math.round(bucket.gSum / bucket.count);
          const b = Math.round(bucket.bSum / bucket.count);
          const isTooClose = distinct.some(
            (d) => Math.hypot(d.r - r, d.g - g, d.b - b) < 52,
          );
          if (!isTooClose) {
            distinct.push({ r, g, b, hex: rgbToHex(r, g, b) });
          }
          if (distinct.length >= 4) break;
        }

        if (distinct.length === 0 && darkFallbacks.size > 0) {
          const topDark = Array.from(darkFallbacks.values()).sort((a, b) => b.count - a.count)[0];
          const r = Math.round(topDark.rSum / topDark.count);
          const g = Math.round(topDark.gSum / topDark.count);
          const b = Math.round(topDark.bSum / topDark.count);
          distinct.push({ r, g, b, hex: rgbToHex(r, g, b) });
        }

        resolve(distinct.map((d) => d.hex));
      } catch {
        resolve([]);
      }
    };
    img.onerror = () => resolve([]);
    img.src = dataUrl;
  });
}
