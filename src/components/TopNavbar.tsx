import type { ReactElement, ReactNode } from 'react';
import { BookOpen, Moon, Sun } from 'lucide-react';
import type { ColorMode } from '../services/themePalette';
import { HelpTooltip } from './HelpTooltip';

interface TopNavbarProps {
  isOnline: boolean;
  colorMode: ColorMode;
  onToggleColorMode: () => void;
  onOpenHelpCenter: () => void;
  leftSlot: ReactNode;
  rightExtraSlot?: ReactNode;
  variant?: 'shell' | 'exclusive';
}

/**
 * Shared top utility navigation bar used across the main application shell and exclusive requester mode.
 */
export function TopNavbar({
  isOnline,
  colorMode,
  onToggleColorMode,
  onOpenHelpCenter,
  leftSlot,
  rightExtraSlot,
  variant = 'shell',
}: TopNavbarProps): ReactElement {
  const isExclusive = variant === 'exclusive';

  return (
    <header
      className={`sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm ${
        isExclusive ? 'z-40' : 'z-30 h-16'
      }`}
    >
      <div
        className={
          isExclusive
            ? 'mx-auto flex max-w-[1360px] items-center justify-between gap-2 sm:gap-4 px-3 py-3 sm:px-8 sm:py-3.5'
            : 'flex h-full items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8'
        }
      >
        {leftSlot}

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            data-tour={isExclusive ? undefined : 'network-status'}
            role="status"
            aria-live="polite"
            className={`inline-flex h-9 items-center gap-1.5 sm:gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 ${
              isExclusive ? 'px-2.5 sm:px-3' : 'px-2 sm:px-3'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${
                isOnline ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {isExclusive ? (
              <>
                <span className="hidden sm:inline">
                  {isOnline ? 'Sistema Online' : 'Modo Local (Offline)'}
                </span>
                <span className="sm:hidden">{isOnline ? 'Online' : 'Offline'}</span>
              </>
            ) : (
              <>
                <span className="hidden md:inline">
                  {isOnline ? 'Sistema Online' : 'Modo Local (Offline)'}
                </span>
                <span className="hidden sm:inline md:hidden">{isOnline ? 'Online' : 'Offline'}</span>
              </>
            )}
            <span className="hidden sm:inline-flex">
              <HelpTooltip
                title="Indicador de Conexão e Resiliência"
                text={
                  isExclusive
                    ? 'Monitora a internet em tempo real. Mesmo offline, todas as reservas e operações continuam salvas localmente sem perda de dados.'
                    : 'Monitora sua conexão em tempo real. Caso a internet caia (Modo Local), todas as movimentações continuam funcionando e são salvas localmente sem perda de dados.'
                }
              />
            </span>
          </div>

          <button
            type="button"
            data-tour={isExclusive ? undefined : 'help-trigger'}
            onClick={onOpenHelpCenter}
            title={
              isExclusive
                ? 'Central de Ajuda (? ou F1)'
                : 'Abrir Central de Ajuda e Tour Guiado (? ou F1)'
            }
            aria-label="Central de Ajuda"
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap shrink-0 cursor-pointer ${
              isExclusive ? 'px-3' : 'px-2.5 sm:px-3'
            }`}
          >
            <BookOpen
              className={`h-3.5 w-3.5 shrink-0 ${
                isExclusive ? '' : 'text-[var(--primary-color)]'
              }`}
            />
            {isExclusive ? (
              <span className="hidden sm:inline">Central de Ajuda</span>
            ) : (
              <>
                <span className="hidden xl:inline">Central de Ajuda</span>
                <span className="hidden sm:inline xl:hidden">Ajuda</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-tour="theme-toggle"
            onClick={onToggleColorMode}
            title={colorMode === 'dark' ? 'Alternar para Modo Claro' : 'Alternar para Modo Escuro'}
            aria-label={
              isExclusive
                ? colorMode === 'dark'
                  ? 'Modo Claro'
                  : 'Modo Escuro'
                : colorMode === 'dark'
                  ? 'Alternar para Modo Claro'
                  : 'Alternar para Modo Escuro'
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] cursor-pointer"
          >
            {colorMode === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-[var(--text-secondary)]" />
            )}
          </button>

          {rightExtraSlot}
        </div>
      </div>
    </header>
  );
}
