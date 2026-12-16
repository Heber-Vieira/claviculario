import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  KeyRound,
  X,
} from 'lucide-react';
import { formatOverdueDuration, keyVaultEngine } from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import type { KeyVaultState, OperatorUser } from '../types/keyVault';

interface ShiftHandoverModalProps {
  isOpen: boolean;
  state: KeyVaultState;
  currentUser: OperatorUser;
  onClose: () => void;
  onConfirmed: (message: string) => void;
}

export const ShiftHandoverModal: React.FC<ShiftHandoverModalProps> = ({
  isOpen,
  state,
  currentUser,
  onClose,
  onConfirmed,
}) => {
  const [notes, setNotes] = useState('');

  const summaryData = useMemo(() => {
    const nowMs = Date.now();
    const todayStart = new Date(nowMs);
    todayStart.setHours(0, 0, 0, 0);
    const todayStartMs = todayStart.getTime();

    const keysById = new Map(state.keys.map((k) => [k.id, k]));

    const keysOut = state.reservations
      .filter((r) => r.status === 'Em Uso' || r.status === 'Atrasada')
      .map((r) => ({ reservation: r, key: keysById.get(r.keyId) }))
      .filter((item): item is { reservation: typeof item.reservation; key: NonNullable<typeof item.key> } =>
        Boolean(item.key),
      )
      .sort((a, b) => {
        if (a.reservation.status === 'Atrasada' && b.reservation.status !== 'Atrasada') return -1;
        if (b.reservation.status === 'Atrasada' && a.reservation.status !== 'Atrasada') return 1;
        return new Date(a.reservation.dueAt).getTime() - new Date(b.reservation.dueAt).getTime();
      });

    const activeOverdue = keysOut.filter((item) => item.reservation.status === 'Atrasada');

    const todayOccurrences = state.auditLogs.filter((log) => {
      const ts = new Date(log.timestamp).getTime();
      if (ts < todayStartMs) return false;
      return (
        log.action === 'ATRASO' ||
        log.action === 'COBRANÇA' ||
        log.action === 'PERDA_SUBSTITUIÇÃO' ||
        log.action === 'CANCELAMENTO'
      );
    });

    const recentHandovers = state.auditLogs
      .filter((log) => log.action === 'PASSAGEM_TURNO')
      .slice(0, 3);

    return {
      nowMs,
      keysOut,
      activeOverdue,
      todayOccurrences,
      recentHandovers,
    };
  }, [state.keys, state.reservations, state.auditLogs, isOpen]);

  if (!isOpen) return null;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const res = keyVaultEngine.confirmShiftHandover({
      operatorName: currentUser.fullName,
      registration: currentUser.registration,
      shift: currentUser.shift,
      keysOutCount: summaryData.keysOut.length,
      overdueCount: summaryData.activeOverdue.length,
      todayOccurrencesCount: summaryData.todayOccurrences.length,
      notes,
    });
    soundAlert.playSuccessChime();
    setNotes('');
    onConfirmed(res.message);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Resumo de Passagem de Turno"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl my-auto overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-color)]">
              <ClipboardCheck className="h-4 w-4 shrink-0" />
              Conferência Operacional
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Passagem de Turno
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Responsável atual:{' '}
              <strong className="text-[var(--text-primary)]">{currentUser.fullName}</strong> (
              {currentUser.registration}) · {currentUser.shift}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar passagem de turno"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="max-h-[75dvh] overflow-y-auto px-6 py-5 space-y-5">
          {/* 3 Summary Metrics */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                <KeyRound className="h-3.5 w-3.5 text-sky-500" />
                Fora do Claviculário
              </span>
              <span className="mt-1 block font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {summaryData.keysOut.length}
              </span>
            </div>

            <div
              className={`rounded-xl border p-3.5 ${
                summaryData.activeOverdue.length > 0
                  ? 'border-red-200 bg-red-50/50 dark:border-red-900/60 dark:bg-red-950/30'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-app)]'
              }`}
            >
              <span
                className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                  summaryData.activeOverdue.length > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Atrasos Ativos
              </span>
              <span
                className={`mt-1 block font-mono text-2xl font-bold tabular-nums ${
                  summaryData.activeOverdue.length > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {summaryData.activeOverdue.length}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                Ocorrências Hoje
              </span>
              <span className="mt-1 block font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {summaryData.todayOccurrences.length}
              </span>
            </div>
          </div>

          {/* Keys Currently Outside Cabinet */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Chaves Atualmente Fora do Claviculário ({summaryData.keysOut.length})
              </span>
            </div>

            {summaryData.keysOut.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 text-center text-xs text-[var(--text-secondary)]">
                Todas as chaves estão fisicamente alocadas no claviculário.
              </div>
            ) : (
              <div className="max-h-44 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                {summaryData.keysOut.map(({ reservation, key }) => {
                  const isOverdue = reservation.status === 'Atrasada';
                  return (
                    <div
                      key={reservation.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-primary)] truncate">
                          <span className="font-mono font-bold text-[var(--primary-color)]">
                            {key.code}
                          </span>{' '}
                          · {key.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate">
                          {reservation.requester.fullName} ({reservation.requester.department}) · Gab.{' '}
                          {key.cabinet} Slot {key.slotFormatted}
                        </p>
                      </div>

                      <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                        {isOverdue ? (
                          <span className="inline-flex items-center rounded border border-red-200 bg-red-50 px-1.5 py-0.5 font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300">
                            Atrasada ({formatOverdueDuration(reservation.dueAt, summaryData.nowMs)})
                          </span>
                        ) : (
                          <span className="text-[var(--text-secondary)]">
                            Prazo:{' '}
                            {new Date(reservation.dueAt).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Today's Occurrences */}
          <div className="space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Ocorrências do Dia ({summaryData.todayOccurrences.length})
            </span>

            {summaryData.todayOccurrences.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 text-center text-xs text-[var(--text-secondary)]">
                Nenhuma ocorrência crítica (atraso, cobrança, perda ou cancelamento) registrada hoje.
              </div>
            ) : (
              <div className="max-h-36 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                {summaryData.todayOccurrences.slice(0, 10).map((occ) => (
                  <div key={occ.id} className="px-3.5 py-2 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-bold text-[var(--text-primary)]">
                        {occ.action} · {occ.keyCode}
                      </span>
                      <span className="text-[var(--text-secondary)] tabular-nums">
                        {new Date(occ.timestamp).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">{occ.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Handovers */}
          {summaryData.recentHandovers.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Últimas Confirmações de Turno
              </span>
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                {summaryData.recentHandovers.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[11px]"
                  >
                    <span className="font-semibold text-[var(--text-primary)] truncate">
                      {h.actorName} · {h.requesterName}
                    </span>
                    <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                      {new Date(h.timestamp).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Optional Handover Observation */}
          <div className="space-y-1.5">
            <label
              htmlFor="shift-handover-notes"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Observações do recebimento (opcional)
            </label>
            <input
              id="shift-handover-notes"
              type="text"
              maxLength={180}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Claviculário conferido, todas as baias e leitores operacionais."
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
            />
          </div>

          {/* Modal Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              style={{ backgroundColor: 'var(--primary-color)' }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Confirmar Recebimento do Turno
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
