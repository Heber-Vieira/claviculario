import type { ReactElement } from 'react';

interface BrandLogoProps {
  companyLogo?: string | null;
  companyName?: string | null;
  showCompanyName?: boolean;
  compact?: boolean;
  variant?: 'default' | 'minimal';
}

/**
 * Renders the ClaviTech or custom company brand mark across headers, sidebars, and minimal bars.
 */
export function BrandLogo({
  companyLogo,
  companyName,
  showCompanyName,
  compact = false,
  variant = 'default',
}: BrandLogoProps): ReactElement {
  const cleanCompany = (companyName ?? '').trim();
  const shouldShowCompany = Boolean(showCompanyName && cleanCompany);

  if (compact) {
    if (companyLogo) {
      return (
        <div className="flex items-center justify-center">
          <img
            src={companyLogo}
            alt={shouldShowCompany ? cleanCompany : 'Logotipo da empresa'}
            className="h-8 w-10 object-contain shrink-0"
          />
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white font-display text-sm font-extrabold"
          style={{ backgroundColor: 'var(--primary-color)' }}
        >
          CT
        </span>
      </div>
    );
  }

  if (variant === 'minimal') {
    if (companyLogo) {
      return (
        <div className="flex items-center gap-2 pr-1.5 border-r border-[var(--border-subtle)] shrink-0">
          <img
            src={companyLogo}
            alt={shouldShowCompany ? cleanCompany : 'Logotipo do sistema'}
            className="h-8 w-auto max-w-[128px] object-contain shrink-0"
          />
          {shouldShowCompany && (
            <span className="hidden 2xl:inline font-display text-xs font-bold tracking-tight text-[var(--text-primary)] max-w-[140px] truncate">
              {cleanCompany}
            </span>
          )}
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2 pr-2 border-r border-[var(--border-subtle)] shrink-0">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white font-display text-xs font-extrabold"
          style={{ backgroundColor: 'var(--primary-color)' }}
        >
          CT
        </span>
        <span className="hidden xl:inline font-display text-sm font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          Clavi<span style={{ color: 'var(--primary-color)' }}>Tech</span>
          {shouldShowCompany && (
            <span className="ml-1 font-semibold text-[11px] text-[var(--text-secondary)]">
              · {cleanCompany}
            </span>
          )}
        </span>
      </div>
    );
  }

  if (companyLogo) {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src={companyLogo}
          alt={shouldShowCompany ? cleanCompany : 'Logotipo da empresa'}
          className="h-9 max-w-[144px] object-contain shrink-0"
        />
        {shouldShowCompany && (
          <span className="font-display text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
            {cleanCompany}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white font-display text-sm font-extrabold"
        style={{ backgroundColor: 'var(--primary-color)' }}
      >
        CT
      </span>
      <span className="font-display text-lg font-extrabold tracking-tight text-[var(--text-primary)] truncate">
        Clavi<span style={{ color: 'var(--primary-color)' }}>Tech</span>
        {shouldShowCompany && (
          <span className="ml-1 font-semibold text-xs text-[var(--text-secondary)]">
            · {cleanCompany}
          </span>
        )}
      </span>
    </div>
  );
}
