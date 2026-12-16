import React from 'react';
import { KeyRound } from 'lucide-react';
import type { KeyStatus } from '../types/keyVault';

interface KeyStatusIconProps {
  status: KeyStatus;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const STATUS_STYLE_MAP: Record<
  KeyStatus,
  {
    wrapper: string;
    dot: string;
    pulse: boolean;
    label: string;
  }
> = {
  Disponível: {
    wrapper:
      'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-800/70 dark:bg-emerald-950/55 dark:text-emerald-300 group-hover:border-emerald-600 group-hover:bg-emerald-600 group-hover:text-white',
    dot: 'bg-emerald-500 group-hover:bg-white',
    pulse: false,
    label: 'Chave disponível',
  },
  Reservada: {
    wrapper:
      'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-800/70 dark:bg-amber-950/55 dark:text-amber-300 group-hover:border-amber-500 group-hover:bg-amber-500 group-hover:text-white',
    dot: 'bg-amber-500 group-hover:bg-white',
    pulse: false,
    label: 'Chave reservada',
  },
  'Em Uso': {
    wrapper:
      'border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-800/70 dark:bg-sky-950/55 dark:text-sky-300 group-hover:border-sky-600 group-hover:bg-sky-600 group-hover:text-white',
    dot: 'bg-sky-500 group-hover:bg-white',
    pulse: false,
    label: 'Chave em uso',
  },
  Atrasada: {
    wrapper:
      'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-900/70 dark:bg-red-950/55 dark:text-red-300 group-hover:border-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white',
    dot: 'bg-[#DC2626] group-hover:bg-white',
    pulse: true,
    label: 'Chave em atraso',
  },
  'Substituída/Perdida': {
    wrapper:
      'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 group-hover:border-slate-300 group-hover:bg-slate-200 group-hover:text-slate-600',
    dot: 'bg-slate-400',
    pulse: false,
    label: 'Chave substituída ou perdida',
  },
};

const SIZE_MAP = {
  xs: {
    box: 'h-6 w-6 rounded-md',
    icon: 'h-3.5 w-3.5',
    dot: 'h-1.5 w-1.5 -right-0.5 -top-0.5',
  },
  sm: {
    box: 'h-7 w-7 rounded-lg',
    icon: 'h-3.5 w-3.5',
    dot: 'h-2 w-2 -right-0.5 -top-0.5',
  },
  md: {
    box: 'h-9 w-9 rounded-xl',
    icon: 'h-4 w-4',
    dot: 'h-2.5 w-2.5 -right-0.5 -top-0.5',
  },
} as const;

export const KeyStatusIcon: React.FC<KeyStatusIconProps> = ({
  status,
  size = 'sm',
  className = '',
}) => {
  const palette = STATUS_STYLE_MAP[status];
  const dims = SIZE_MAP[size];

  return (
    <span
      title={palette.label}
      aria-label={palette.label}
      className={`relative inline-flex shrink-0 items-center justify-center border transition-all duration-200 group-hover:scale-105 ${dims.box} ${palette.wrapper} ${className}`}
    >
      <KeyRound
        className={`${dims.icon} transition-transform duration-200 group-hover:-rotate-12`}
      />
      <span
        className={`absolute rounded-full ring-2 ring-[var(--bg-surface)] transition-colors ${dims.dot} ${palette.dot} ${
          palette.pulse ? 'animate-pulse' : ''
        }`}
      />
    </span>
  );
};
