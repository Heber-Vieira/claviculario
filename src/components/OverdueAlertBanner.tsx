import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Phone,
  RotateCcw,
} from 'lucide-react';
import { formatOverdueDuration } from '../services/keyVaultEngine';
import type { KeyReservation, VaultKey } from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';

interface OverdueAlertBannerProps {
  overdueItems: { reservation: KeyReservation; key: VaultKey }[];
  onCharge: (reservation: KeyReservation, key: VaultKey) => void;
  onQuickReturn: (reservation: KeyReservation, key: VaultKey) => void;
  onExtendDue?: (reservationId: string) => void;
  onSelectKey?: (key: VaultKey) => void;
  recentlyChargedId: string | null;
  chargingId?: string | null;
}

export const OverdueAlertBanner: React.FC<OverdueAlertBannerProps> = ({
  overdueItems,
  onCharge,
  onQuickReturn,
  onExtendDue,
  onSelectKey,
  recentlyChargedId,
  chargingId,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (overdueItems.length === 0) return null;

  const previewItems = overdueItems.slice(0, 3);
  const remainingCount = Math.max(0, overdueItems.length - previewItems.length);

  return (
    <section
      data-tour="overdue-banner"
      aria-label="Alertas críticos de devolução em atraso"
      className="overflow-hidden rounded-xl border border-red-200/90 bg-red-50/55 dark:border-red-900/60 dark:bg-red-950/25"
    >
      {/* Minimalist Single-Line Header */}
      <div
        className={`flex items-center justify-between gap-3 px-3.5 py-2 ${
          !collapsed ? 'border-b border-red-200/80 dark:border-red-900/50' : ''
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
          <span className="font-bold text-red-700 dark:text-red-300 whitespace-nowrap">
            Em atraso ({overdueItems.length})
          </span>

          {collapsed && (
            <div className="hidden md:flex min-w-0 items-center gap-1.5 truncate text-[11px] text-[var(--text-secondary)]">
              <span aria-hidden="true" className="text-red-300 dark:text-red-800">
                ·
              </span>
              {previewItems.map(({ reservation, key }, idx) => (
                <React.Fragment key={reservation.id}>
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-[var(--text-secondary)]/50">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onCharge(reservation, key)}
                    title={`Cobrar ${key.code} — ${reservation.requester.fullName}`}
                    className="inline-flex items-center gap-1 font-mono font-semibold text-red-700 hover:underline dark:text-red-300 tabular-nums whitespace-nowrap cursor-pointer"
                  >
                    <span>{key.code}</span>
                    <span className="text-[10px] font-normal text-red-600/80 dark:text-red-400/80">
                      ({formatOverdueDuration(reservation.dueAt, nowMs)})
                    </span>
                  </button>
                </React.Fragment>
              ))}
              {remainingCount > 0 && (
                <span className="font-mono text-[10px] text-[var(--text-secondary)] whitespace-nowrap">
                  +{remainingCount}
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          className="inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-100/80 dark:text-red-300 dark:hover:bg-red-950/60 whitespace-nowrap cursor-pointer"
        >
          {collapsed ? (
            <>
              Gerenciar
              <ChevronDown className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Recolher
              <ChevronUp className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>

      {/* Compact Expandable Overdue Rows */}
      {!collapsed && (
        <div className="max-h-56 overflow-y-auto divide-y divide-red-200/60 bg-[var(--bg-surface)] dark:divide-red-900/40">
          {overdueItems.map(({ reservation, key }) => {
            const overdueDuration = formatOverdueDuration(reservation.dueAt, nowMs);
            const justCharged = recentlyChargedId === reservation.id;
            const isSending = chargingId === reservation.id;
            const { requester } = reservation;

            return (
              <div
                key={reservation.id}
                className="flex flex-col gap-2 px-3.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                  {onSelectKey ? (
                    <button
                      type="button"
                      onClick={() => onSelectKey(key)}
                      title={`Ver histórico e auditoria de ${key.code}`}
                      className="font-mono font-bold text-red-600 hover:underline dark:text-red-400 tabular-nums cursor-pointer"
                    >
                      {key.code}
                    </button>
                  ) : (
                    <span className="font-mono font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {key.code}
                    </span>
                  )}
                  {key.isCritical && <CriticalKeyBadge compact />}
                  <span className="font-medium text-[var(--text-primary)] truncate max-w-[170px]">
                    {key.name}
                  </span>
                  <span aria-hidden="true" className="text-[var(--text-secondary)]">
                    ·
                  </span>
                  <span className="text-[var(--text-primary)] truncate max-w-[160px]">
                    {requester.fullName}
                  </span>
                  <span className="text-[var(--text-secondary)] truncate max-w-[140px]">
                    ({requester.department})
                  </span>
                  <a
                    href={`tel:${requester.phone.replace(/\D/g, '')}`}
                    className="inline-flex items-center gap-1 font-mono font-semibold text-red-600 hover:underline dark:text-red-400 tabular-nums"
                  >
                    <Phone className="h-3 w-3 shrink-0" />
                    {requester.phone}
                  </a>
                  <span className="font-mono font-bold text-red-700 dark:text-red-300 tabular-nums">
                    · {overdueDuration}
                    {reservation.chargeCount > 0 ? ` (${reservation.chargeCount}x)` : ''}
                  </span>
                </div>

                {/* Compact Action Controls */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => onCharge(reservation, key)}
                    className="inline-flex min-h-[28px] items-center justify-center gap-1 rounded-md bg-red-600 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {isSending ? (
                      <>
                        <Clock className="h-3 w-3 shrink-0 animate-spin" />
                        Enviando
                      </>
                    ) : justCharged ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        Cobrado
                      </>
                    ) : (
                      <>
                        <BellRing className="h-3 w-3 shrink-0" />
                        Cobrar
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onQuickReturn(reservation, key)}
                    className="inline-flex min-h-[28px] items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3 shrink-0" />
                    Devolver
                  </button>

                  {onExtendDue && (
                    <button
                      type="button"
                      onClick={() => onExtendDue(reservation.id)}
                      title="Prorrogar prazo em +1 hora"
                      className="inline-flex min-h-[28px] items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                    >
                      +1h
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
