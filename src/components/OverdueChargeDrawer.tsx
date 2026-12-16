import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Clock,
  Copy,
  History,
  KeyRound,
  MapPin,
  MessageSquare,
  Phone,
  User,
  X,
} from 'lucide-react';
import { formatOverdueDuration } from '../services/keyVaultEngine';
import type { AuditLogEntry, KeyReservation, VaultKey } from '../types/keyVault';

interface OverdueChargeDrawerProps {
  isOpen: boolean;
  reservation: KeyReservation | null;
  keyItem: VaultKey | null;
  auditLogs: AuditLogEntry[];
  isSubmitting?: boolean;
  onClose: () => void;
  onRegisterCharge: (reservationId: string) => Promise<void> | void;
}

export const OverdueChargeDrawer: React.FC<OverdueChargeDrawerProps> = ({
  isOpen,
  reservation,
  keyItem,
  auditLogs,
  isSubmitting = false,
  onClose,
  onRegisterCharge,
}) => {
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    setCopied(false);
  }, [reservation?.id, isOpen]);

  const overdueDuration = useMemo(() => {
    if (!reservation) return '';
    return formatOverdueDuration(reservation.dueAt, nowMs);
  }, [reservation, nowMs]);

  const chargeMessage = useMemo(() => {
    if (!reservation || !keyItem) return '';
    const dueFormatted = new Date(reservation.dueAt).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    return (
      `Olá, ${reservation.requester.fullName}! Identificamos que a chave *${keyItem.code} — ${keyItem.name}* ` +
      `(${keyItem.floor}, Gabinete ${keyItem.cabinet} · Slot ${keyItem.slotFormatted}) encontra-se com devolução ` +
      `em atraso há *${overdueDuration}* (prazo previsto: ${dueFormatted}). ` +
      `Por gentileza, providencie a devolução no claviculário o quanto antes ou contate a operação.`
    );
  }, [reservation, keyItem, overdueDuration]);

  const historyItems = useMemo(() => {
    if (!reservation || !keyItem) return [];
    if (reservation.chargeHistory && reservation.chargeHistory.length > 0) {
      return reservation.chargeHistory;
    }
    const matchingLogs = auditLogs
      .filter(
        (log) =>
          log.action === 'COBRANÇA' &&
          log.keyCode === keyItem.code &&
          log.requesterName.includes(reservation.requester.registration),
      )
      .map((log) => ({
        id: log.id,
        timestamp: log.timestamp,
        operatorName: log.actorName,
        summary: log.details,
      }));

    if (matchingLogs.length > 0) return matchingLogs;

    if (reservation.lastChargedAt) {
      return [
        {
          id: 'legacy-charge',
          timestamp: reservation.lastChargedAt,
          operatorName: 'Operação ClaviTech',
          summary: `${reservation.chargeCount} cobrança(s) registrada(s) anteriormente.`,
        },
      ];
    }
    return [];
  }, [reservation, keyItem, auditLogs]);

  if (!isOpen || !reservation || !keyItem) return null;

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(chargeMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = chargeMessage;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Cobrança de chave em atraso"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Atraso há {overdueDuration}
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)] truncate">
              Cobrança · {keyItem.code}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">{keyItem.name}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel de cobrança"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Requester Details */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300">
                  <User className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {reservation.requester.fullName}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {reservation.requester.department} · Mat.{' '}
                    <span className="font-mono tabular-nums">{reservation.requester.registration}</span>
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--text-primary)] tabular-nums">
                {reservation.chargeCount}x cobrado
              </span>
            </div>

            <div className="grid gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
              <a
                href={`tel:${reservation.requester.phone.replace(/\D/g, '')}`}
                className="inline-flex items-center gap-2 font-mono font-semibold text-red-600 hover:underline dark:text-red-400"
              >
                <Phone className="h-3.5 w-3.5 shrink-0" />
                {reservation.requester.phone}
              </a>

              {reservation.requester.email && (
                reservation.requester.email.includes('@') &&
                !reservation.requester.email.startsWith('@') ? (
                  <a
                    href={`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(
                      reservation.requester.email,
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir conversa no Microsoft Teams"
                    className="inline-flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline truncate"
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <span className="font-semibold text-[11px] shrink-0">Teams:</span>
                    <span className="font-mono truncate">{reservation.requester.email}</span>
                  </a>
                ) : (
                  <div className="inline-flex items-center gap-2 text-[var(--text-secondary)] truncate">
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <span className="font-semibold text-[11px] shrink-0">Teams:</span>
                    <span className="font-mono truncate">{reservation.requester.email}</span>
                  </div>
                )
              )}

              <div className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {keyItem.floor} · Gabinete {keyItem.cabinet} · Slot{' '}
                  <span className="font-mono tabular-nums">{keyItem.slotFormatted}</span>
                </span>
              </div>

              <div className="inline-flex items-center gap-2 font-mono text-[var(--text-secondary)] tabular-nums">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Prazo previsto:{' '}
                  {new Date(reservation.dueAt).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>
          </div>

          {/* Ready-to-copy Message Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Mensagem Pronta (WhatsApp / Teams)
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--primary-color)]">
                <KeyRound className="h-3 w-3" />
                {keyItem.code}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 text-xs leading-relaxed text-[var(--text-primary)] select-all">
              {chargeMessage}
            </div>

            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-500" />
                  Mensagem Copiada para Área de Transferência
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar Mensagem de Cobrança
                </>
              )}
            </button>
          </div>

          {/* Charge History */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <History className="h-3.5 w-3.5" />
                Histórico de Cobranças ({reservation.chargeCount})
              </span>
            </div>

            {historyItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 text-center text-xs text-[var(--text-secondary)]">
                Nenhuma cobrança registrada até o momento para este atraso.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                {historyItems.map((entry) => (
                  <div key={entry.id} className="px-3.5 py-2.5 space-y-0.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {entry.operatorName}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {new Date(entry.timestamp).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{entry.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Fechar
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onRegisterCharge(reservation.id)}
            style={{ backgroundColor: 'var(--primary-color)' }}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <BellRing className="h-4 w-4 shrink-0" />
            {isSubmitting ? 'Registrando...' : 'Registrar Cobrança'}
          </button>
        </div>
      </aside>
    </div>
  );
};
