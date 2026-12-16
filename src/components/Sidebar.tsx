import type { ReactElement, RefObject } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ClipboardCheck,
  Lock,
  Pin,
  PinOff,
  Trash2,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { OperatorLiveShiftStatus } from '../services/workSchedule';
import type { OperatorUser, PortalRole } from '../types/keyVault';
import { BrandLogo } from './BrandLogo';

export interface SidebarNavItem {
  id: PortalRole;
  label: string;
  icon: LucideIcon;
  locked: boolean;
  badge?: number;
}

export interface SidebarScheduleInfo {
  summary: string;
  status: OperatorLiveShiftStatus;
  statusLabel: string;
}

interface SidebarProps {
  asideRef: RefObject<HTMLElement | null>;
  isOpen: boolean;
  isPinned: boolean;
  isHoverExpanded: boolean;
  isDesktop: boolean;
  isExpandedDesktop: boolean;
  isCompactVisual: boolean;
  activePortal: PortalRole;
  navItems: SidebarNavItem[];
  companyLogo?: string | null;
  companyName?: string | null;
  showCompanyName?: boolean;
  homePortal: PortalRole;
  authenticatedUser: OperatorUser | null;
  userInitials: string;
  authenticatedUserSchedule: SidebarScheduleInfo | null;
  onCloseMobile: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onFocusExpand: () => void;
  onBlurCollapse: () => void;
  onTogglePin: () => void;
  onSelectPortal: (portal: PortalRole) => void;
  onOpenHelpCenter: () => void;
  onOpenShiftHandover: () => void;
  onTestOverdueAlert: () => void;
  simulatedAlertCount?: number;
  onClearOverdueTest?: () => void;
  onOpenLogin: () => void;
}

/**
 * Collapsible application sidebar with mobile drawer, desktop rail/overlay, module links, and session footer.
 */
export function Sidebar({
  asideRef,
  isOpen,
  isPinned,
  isHoverExpanded,
  isDesktop,
  isExpandedDesktop,
  isCompactVisual,
  activePortal,
  navItems,
  companyLogo,
  companyName,
  showCompanyName,
  homePortal,
  authenticatedUser,
  userInitials,
  authenticatedUserSchedule,
  onCloseMobile,
  onMouseEnter,
  onMouseLeave,
  onFocusExpand,
  onBlurCollapse,
  onTogglePin,
  onSelectPortal,
  onOpenHelpCenter,
  onOpenShiftHandover,
  onTestOverdueAlert,
  simulatedAlertCount = 0,
  onClearOverdueTest,
  onOpenLogin,
}: SidebarProps): ReactElement {
  return (
    <>
      {/* Mobile Sidebar Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[2px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Intelligent Auto-Collapsible Desktop Sidebar (72px rail -> 240px overlay on hover/focus or pinned) */}
      <aside
        ref={asideRef}
        aria-label="Navegação lateral do sistema"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onFocusCapture={() => {
          if (isDesktop && !isPinned) {
            onFocusExpand();
          }
        }}
        onBlurCapture={(e) => {
          if (
            isDesktop &&
            !isPinned &&
            asideRef.current &&
            !asideRef.current.contains(e.relatedTarget as Node | null)
          ) {
            onBlurCollapse();
          }
        }}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden transition-[transform,width,box-shadow] duration-200 ease-out w-[240px] lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } ${isExpandedDesktop ? 'lg:w-[240px]' : 'lg:w-[72px]'} ${
          !isPinned && isHoverExpanded ? 'lg:shadow-2xl' : ''
        }`}
      >
        {/* Sidebar Brand Header */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-[var(--border-subtle)] ${
            isCompactVisual ? 'justify-center px-2' : 'justify-between gap-2 px-4'
          }`}
        >
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onSelectPortal(homePortal);
            }}
            title="ClaviTech"
            className={isCompactVisual ? 'flex items-center justify-center' : 'min-w-0 flex-1'}
          >
            <BrandLogo
              companyLogo={companyLogo}
              companyName={companyName}
              showCompanyName={showCompanyName}
              compact={isCompactVisual}
            />
          </a>

          {!isCompactVisual && (
            <button
              type="button"
              onClick={onTogglePin}
              title={
                isPinned
                  ? 'Menu fixado aberto — clique para ativar recolhimento automático'
                  : 'Recolhimento automático ativo — clique para fixar aberto'
              }
              aria-label={
                isPinned
                  ? 'Ativar recolhimento automático do menu'
                  : 'Fixar menu principal aberto'
              }
              style={isPinned ? { color: 'var(--primary-color)' } : undefined}
              className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fechar menu"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sidebar Navigation Links */}
        <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {isCompactVisual ? (
            <div className="mx-2 mb-2 border-t border-[var(--border-subtle)]" />
          ) : (
            <span className="block px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] whitespace-nowrap">
              Módulos
            </span>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePortal === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPortal(item.id)}
                title={
                  isCompactVisual
                    ? `${item.label}${item.badge !== undefined ? ` (${item.badge})` : ''}${
                        item.locked ? ' · Requer acesso' : ''
                      }`
                    : undefined
                }
                aria-label={item.label}
                style={isActive ? { backgroundColor: 'var(--primary-color)' } : undefined}
                className={`relative flex w-full items-center rounded-xl py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  isCompactVisual ? 'justify-center px-0' : 'justify-between gap-2.5 px-3'
                } ${
                  isActive
                    ? 'text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!isCompactVisual && <span className="truncate whitespace-nowrap">{item.label}</span>}
                </span>

                {isCompactVisual ? (
                  <>
                    {item.badge !== undefined && (
                      <span
                        className={`absolute top-1 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-white text-slate-900'
                            : 'bg-red-600 text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {item.locked && item.badge === undefined && (
                      <Lock className="absolute bottom-1.5 right-2 h-3 w-3 opacity-65" />
                    )}
                  </>
                ) : (
                  <span className="flex items-center gap-1 shrink-0">
                    {item.badge !== undefined && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {item.locked && <Lock className="h-3.5 w-3.5 opacity-60" />}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-[var(--border-subtle)] space-y-1">
            <button
              type="button"
              onClick={() => {
                onOpenHelpCenter();
                onCloseMobile();
              }}
              title={isCompactVisual ? 'Central de Ajuda (? ou F1)' : undefined}
              aria-label="Central de Ajuda"
              className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--primary-color)] cursor-pointer ${
                isCompactVisual ? 'justify-center px-0' : 'justify-between gap-2.5 px-3'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <BookOpen className="h-[18px] w-[18px] shrink-0" />
                {!isCompactVisual && (
                  <span className="truncate whitespace-nowrap">Central de Ajuda</span>
                )}
              </span>
              {!isCompactVisual && (
                <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                  ?
                </span>
              )}
            </button>

            {authenticatedUser && !isCompactVisual && (
              <div className="pt-2 space-y-1 sm:hidden">
                <button
                  type="button"
                  onClick={() => {
                    onOpenShiftHandover();
                    onCloseMobile();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--primary-color)] cursor-pointer"
                >
                  <ClipboardCheck className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate whitespace-nowrap">Passagem de Turno</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTestOverdueAlert();
                    onCloseMobile();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50 cursor-pointer"
                >
                  <AlertTriangle className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate whitespace-nowrap">Testar Alerta</span>
                </button>
                {simulatedAlertCount > 0 && onClearOverdueTest && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearOverdueTest();
                      onCloseMobile();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-300 dark:hover:bg-red-950/50 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate whitespace-nowrap">
                      Excluir Teste ({simulatedAlertCount})
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        </nav>

        {/* Sidebar Session Footer */}
        <div className="border-t border-[var(--border-subtle)] p-3">
          {authenticatedUser ? (
            isCompactVisual ? (
              <div
                title={`${authenticatedUser.fullName}${authenticatedUser.roleTitle?.trim() ? ` · ${authenticatedUser.roleTitle.trim()}` : ''} · ${authenticatedUser.role} (${authenticatedUser.registration})`}
                style={{ backgroundColor: 'var(--primary-color)' }}
                className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold text-white shadow-xs select-none"
              >
                {userInitials}
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap"
                    style={{ backgroundColor: 'var(--primary-color)' }}
                  >
                    {authenticatedUser.role}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                    {authenticatedUser.registration}
                  </span>
                </div>
                <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                  {authenticatedUser.fullName}
                </p>
                {authenticatedUser.roleTitle?.trim() && (
                  <p
                    title={authenticatedUser.roleTitle.trim()}
                    className="truncate text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    {authenticatedUser.roleTitle.trim()}
                  </p>
                )}
                <p
                  title={authenticatedUserSchedule?.summary ?? authenticatedUser.shift}
                  className="truncate text-[11px] text-[var(--text-secondary)]"
                >
                  {authenticatedUserSchedule?.summary ?? authenticatedUser.shift}
                </p>
                {authenticatedUserSchedule && (
                  <div className="flex items-center gap-1.5 pt-0.5 text-[10px] font-semibold">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        authenticatedUserSchedule.status === 'on_shift'
                          ? 'bg-emerald-500'
                          : authenticatedUserSchedule.status === 'on_break'
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                      }`}
                    />
                    <span
                      className={`truncate whitespace-nowrap ${
                        authenticatedUserSchedule.status === 'on_shift'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : authenticatedUserSchedule.status === 'on_break'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {authenticatedUserSchedule.statusLabel}
                    </span>
                  </div>
                )}
              </div>
            )
          ) : isCompactVisual ? (
            <button
              type="button"
              onClick={onOpenLogin}
              title="Acesso à Equipe"
              aria-label="Acesso à Equipe"
              className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
            >
              <Lock className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" />
              Acesso à Equipe
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
