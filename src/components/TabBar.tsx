import type { ReactElement, ReactNode } from 'react';

export interface TabBarItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  activeColor?: string;
  inactiveClassName?: string;
}

interface TabBarProps<T extends string> {
  items: readonly TabBarItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  variant?: 'compact' | 'pill' | 'grid' | 'segmented';
  dataTour?: string;
}

const CONTAINER_CLASSES: Record<NonNullable<TabBarProps<string>['variant']>, string> = {
  compact: 'inline-flex items-center gap-1 rounded-lg bg-[var(--bg-muted)] p-0.5 shrink-0',
  pill: 'inline-flex flex-nowrap items-center gap-1.5 overflow-x-auto max-w-full',
  grid: 'print:hidden grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 sm:grid-cols-3 md:grid-cols-5 lg:flex lg:flex-nowrap lg:items-center lg:gap-0.5',
  segmented: 'inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1',
};

/**
 * Reusable accessible tab bar supporting compact, pill, segmented, and responsive grid variants.
 */
export function TabBar<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  variant = 'pill',
  dataTour,
}: TabBarProps<T>): ReactElement {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-tour={dataTour}
      className={CONTAINER_CLASSES[variant]}
    >
      {items.map((item) => {
        const active = activeId === item.id;

        if (variant === 'segmented') {
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white text-[#0F172A] shadow-2xs'
                  : item.inactiveClassName ?? 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          );
        }

        if (variant === 'grid') {
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={`lg:flex-1 min-h-[38px] lg:min-h-[36px] rounded-xl px-2 lg:px-1.5 py-1.5 text-xs lg:text-[11px] font-semibold transition-colors whitespace-nowrap truncate text-center cursor-pointer ${
                active
                  ? 'bg-[var(--brand-primary)] text-white'
                  : item.inactiveClassName ?? 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          );
        }

        const activeBg = item.activeColor ?? 'var(--primary-color)';

        if (variant === 'compact') {
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              style={active ? { backgroundColor: activeBg } : undefined}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                active
                  ? 'text-white shadow-2xs'
                  : item.inactiveClassName ??
                    'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            style={active ? { backgroundColor: activeBg } : undefined}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'text-white shadow-xs'
                : item.inactiveClassName ??
                  'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
