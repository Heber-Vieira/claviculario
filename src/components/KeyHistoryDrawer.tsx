import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  KeyRound,
  Layers,
  Lock,
  MapPin,
  RotateCcw,
  ShieldAlert,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AuditActionType,
  KeyVaultState,
  LossReplacementRecord,
  VaultKey,
} from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';

interface KeyHistoryDrawerProps {
  isOpen: boolean;
  keyItem: VaultKey | null;
  state: KeyVaultState;
  maskSensitive?: boolean;
  onClose: () => void;
}

type HistoryFilterTab = 'all' | 'movements' | 'alerts' | 'admin';

interface TimelineEvent {
  id: string;
  timestamp: string;
  action: AuditActionType;
  actor: string;
  target: string;
  details: string;
}

export function resolveKeyForHistory(
  keys: VaultKey[],
  lossHistory: LossReplacementRecord[],
  rawCodeOrId: string,
): VaultKey | null {
  const clean = rawCodeOrId.trim();
  if (!clean || clean === 'SISTEMA' || clean === 'TURNO') return null;

  const parts = clean.includes('→')
    ? clean
        .split('→')
        .map((p) => p.trim())
        .reverse()
    : [clean];

  for (const part of parts) {
    const upper = part.toUpperCase();
    const direct = keys.find(
      (k) => k.id === part || k.code.toUpperCase() === upper || k.rfidTag.toUpperCase() === upper,
    );
    if (direct) return direct;

    const lossMatch = lossHistory.find(
      (l) => l.oldKeyCode.toUpperCase() === upper || l.newKeyCode.toUpperCase() === upper,
    );
    if (lossMatch) {
      const target = keys.find(
        (k) =>
          k.id === lossMatch.newKeyId ||
          k.code.toUpperCase() === lossMatch.newKeyCode.toUpperCase() ||
          (k.cabinet === lossMatch.cabinet && k.slotFormatted === lossMatch.slotFormatted),
      );
      if (target) return target;
    }
  }
  return null;
}

function getActionBadgeStyle(action: AuditActionType): string {
  switch (action) {
    case 'LIBERAÇÃO':
      return 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/60 dark:text-sky-300';
    case 'DEVOLUÇÃO':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'RESERVA':
    case 'PRORROGAÇÃO':
      return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300';
    case 'ATRASO':
    case 'PERDA_SUBSTITUIÇÃO':
    case 'EXCLUSÃO_CHAVE':
      return 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300';
    case 'COBRANÇA':
    case 'AUDITORIA_FISICA':
      return 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/60 dark:text-orange-300';
    case 'CHAVE_RESERVA':
      return 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-900/60 dark:bg-teal-950/60 dark:text-teal-300';
    default:
      return 'border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]';
  }
}

function getActionLabel(action: AuditActionType): string {
  switch (action) {
    case 'RESERVA':
      return 'Reserva';
    case 'LIBERAÇÃO':
      return 'Retirada';
    case 'DEVOLUÇÃO':
      return 'Devolução';
    case 'PRORROGAÇÃO':
      return 'Prorrogação';
    case 'ATRASO':
      return 'Atraso';
    case 'COBRANÇA':
      return 'Cobrança';
    case 'PERDA_SUBSTITUIÇÃO':
      return 'Perda / Substituição';
    case 'CADASTRO_CHAVE':
      return 'Cadastro';
    case 'EDIÇÃO_CHAVE':
      return 'Edição';
    case 'EXCLUSÃO_CHAVE':
      return 'Exclusão';
    case 'CANCELAMENTO':
      return 'Cancelamento';
    case 'AUDITORIA_FISICA':
      return 'Auditoria Física';
    case 'CHAVE_RESERVA':
      return 'Chave Reserva (Cofre)';
    case 'TREINAMENTO_CLAVICULARIO':
      return 'Treinamento Físico';
    default:
      return action;
  }
}

function getActionIcon(action: AuditActionType) {
  switch (action) {
    case 'LIBERAÇÃO':
      return <KeyRound className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />;
    case 'DEVOLUÇÃO':
      return <RotateCcw className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
    case 'RESERVA':
    case 'PRORROGAÇÃO':
      return <CalendarClock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    case 'ATRASO':
      return <AlertTriangle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />;
    case 'COBRANÇA':
      return <BellRing className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />;
    case 'AUDITORIA_FISICA':
      return <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    case 'PERDA_SUBSTITUIÇÃO':
      return <ShieldAlert className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />;
    case 'CANCELAMENTO':
      return <XCircle className="h-3.5 w-3.5 text-[var(--text-secondary)]" />;
    case 'EDIÇÃO_CHAVE':
    case 'CADASTRO_CHAVE':
      return <Edit3 className="h-3.5 w-3.5 text-[var(--primary-color)]" />;
    case 'CHAVE_RESERVA':
      return <Lock className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />;
    default:
      return <CheckCircle2 className="h-3.5 w-3.5 text-[var(--primary-color)]" />;
  }
}

function getStatusBadgeClass(status: VaultKey['status']): string {
  switch (status) {
    case 'Disponível':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'Em Uso':
      return 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/60 dark:text-sky-300';
    case 'Reservada':
      return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300';
    case 'Atrasada':
      return 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300';
    default:
      return 'border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]';
  }
}

export const KeyHistoryDrawer: React.FC<KeyHistoryDrawerProps> = ({
  isOpen,
  keyItem,
  state,
  maskSensitive = false,
  onClose,
}) => {
  const [filterTab, setFilterTab] = useState<HistoryFilterTab>('all');

  const relatedLosses = useMemo(() => {
    if (!keyItem) return [];
    const upperCode = keyItem.code.toUpperCase();
    return state.lossHistory.filter(
      (loss) =>
        loss.oldKeyId === keyItem.id ||
        loss.newKeyId === keyItem.id ||
        loss.oldKeyCode.toUpperCase() === upperCode ||
        loss.newKeyCode.toUpperCase() === upperCode,
    );
  }, [keyItem, state.lossHistory]);

  const timelineEvents = useMemo<TimelineEvent[]>(() => {
    if (!keyItem) return [];

    const relatedCodes = new Set<string>([keyItem.code.toUpperCase()]);
    relatedLosses.forEach((loss) => {
      relatedCodes.add(loss.oldKeyCode.toUpperCase());
      relatedCodes.add(loss.newKeyCode.toUpperCase());
    });

    const events: TimelineEvent[] = [];

    // 1. Direct audit logs referencing this key or its replaced predecessors
    state.auditLogs.forEach((log) => {
      const logCodeUpper = log.keyCode.toUpperCase();
      const matchesDirect = relatedCodes.has(logCodeUpper);
      const matchesArrow =
        logCodeUpper.includes('→') &&
        Array.from(relatedCodes).some((code) => logCodeUpper.includes(code));

      if (!matchesDirect && !matchesArrow) return;

      const safeActor = maskSensitive ? 'Operação do Claviculário' : log.actorName;
      const safeTarget = maskSensitive
        ? 'Dados protegidos'
        : log.requesterName && log.requesterName !== '—'
          ? log.requesterName
          : '';
      const safeDetails = maskSensitive
        ? `Evento ${getActionLabel(log.action)} registrado no slot ${log.slotFormatted}.`
        : log.details;

      events.push({
        id: log.id,
        timestamp: log.timestamp,
        action: log.action,
        actor: safeActor,
        target: safeTarget,
        details: safeDetails,
      });
    });

    // 2. Synthesize unlogged reservation milestones (createdAt, active overdue, chargeHistory)
    const keyReservations = state.reservations.filter((r) => r.keyId === keyItem.id);
    const hasLogNear = (action: AuditActionType, isoTs: string, toleranceMs = 120_000) => {
      const targetMs = new Date(isoTs).getTime();
      return events.some(
        (ev) => ev.action === action && Math.abs(new Date(ev.timestamp).getTime() - targetMs) <= toleranceMs,
      );
    };

    keyReservations.forEach((res) => {
      const requesterLabel = maskSensitive
        ? `Setor ${res.requester.department}`
        : `${res.requester.fullName} (${res.requester.registration})`;

      if (!hasLogNear('RESERVA', res.createdAt) && !hasLogNear('RESERVA', res.pickupAt)) {
        events.push({
          id: `syn-res-${res.id}`,
          timestamp: res.createdAt,
          action: 'RESERVA',
          actor: 'Autoatendimento',
          target: requesterLabel,
          details: maskSensitive
            ? `Reserva registrada para o setor ${res.requester.department}.`
            : `Reserva registrada para ${res.requester.fullName} (PIN ${res.pin}) · Previsão de devolução às ${new Date(
                res.dueAt,
              ).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`,
        });
      }

      if (res.status === 'Atrasada' && !hasLogNear('ATRASO', res.dueAt, 3_600_000)) {
        events.push({
          id: `syn-overdue-${res.id}`,
          timestamp: res.dueAt,
          action: 'ATRASO',
          actor: 'Monitoramento Automático',
          target: requesterLabel,
          details: maskSensitive
            ? `Prazo de devolução excedido (Setor ${res.requester.department}).`
            : `Prazo encerrado às ${new Date(res.dueAt).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })} — chave pendente de devolução por ${res.requester.fullName}.`,
        });
      }

      (res.chargeHistory ?? []).forEach((chg) => {
        if (!hasLogNear('COBRANÇA', chg.timestamp, 10_000)) {
          events.push({
            id: `syn-chg-${chg.id}`,
            timestamp: chg.timestamp,
            action: 'COBRANÇA',
            actor: maskSensitive ? 'Operação ClaviTech' : chg.operatorName,
            target: requesterLabel,
            details: maskSensitive ? 'Cobrança de devolução registrada.' : chg.summary,
          });
        }
      });
    });

    // 3. Ensure loss history entries appear even if auditLogs were trimmed
    relatedLosses.forEach((loss) => {
      if (!hasLogNear('PERDA_SUBSTITUIÇÃO', loss.recordedAt, 60_000)) {
        events.push({
          id: `syn-loss-${loss.id}`,
          timestamp: loss.recordedAt,
          action: 'PERDA_SUBSTITUIÇÃO',
          actor: maskSensitive ? 'Administrador' : loss.recordedBy,
          target: maskSensitive
            ? `Setor ${loss.responsiblePerson.department}`
            : `${loss.responsiblePerson.fullName} (${loss.responsiblePerson.registration})`,
          details: maskSensitive
            ? `Chave ${loss.oldKeyCode} substituída por ${loss.newKeyCode}.`
            : `Chave ${loss.oldKeyCode} (${loss.oldRfidTag}) substituída por ${loss.newKeyCode} (${loss.newRfidTag}). Motivo: ${loss.reason}`,
        });
      }
    });

    return events.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [keyItem, relatedLosses, state.auditLogs, state.reservations, maskSensitive]);

  const counts = useMemo(() => {
    let pickups = 0;
    let returns = 0;
    let alerts = 0;
    timelineEvents.forEach((ev) => {
      if (ev.action === 'LIBERAÇÃO') pickups += 1;
      else if (ev.action === 'DEVOLUÇÃO') returns += 1;
      else if (
        ev.action === 'ATRASO' ||
        ev.action === 'COBRANÇA' ||
        ev.action === 'PERDA_SUBSTITUIÇÃO'
      ) {
        alerts += 1;
      }
    });
    return {
      total: timelineEvents.length,
      pickups,
      returns,
      alerts,
    };
  }, [timelineEvents]);

  const filteredEvents = useMemo(() => {
    return timelineEvents.filter((ev) => {
      if (filterTab === 'all') return true;
      if (filterTab === 'movements') {
        return (
          ev.action === 'RESERVA' ||
          ev.action === 'LIBERAÇÃO' ||
          ev.action === 'DEVOLUÇÃO' ||
          ev.action === 'PRORROGAÇÃO' ||
          ev.action === 'CHAVE_RESERVA'
        );
      }
      if (filterTab === 'alerts') {
        return (
          ev.action === 'ATRASO' ||
          ev.action === 'COBRANÇA' ||
          ev.action === 'PERDA_SUBSTITUIÇÃO' ||
          ev.action === 'CANCELAMENTO'
        );
      }
      return (
        ev.action === 'CADASTRO_CHAVE' ||
        ev.action === 'EDIÇÃO_CHAVE' ||
        ev.action === 'EXCLUSÃO_CHAVE'
      );
    });
  }, [timelineEvents, filterTab]);

  if (!isOpen || !keyItem) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Auditoria e histórico da chave ${keyItem.code}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-lg flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${getStatusBadgeClass(
                  keyItem.status,
                )}`}
              >
                {keyItem.status}
              </span>
              {keyItem.isCritical && <CriticalKeyBadge />}
              {keyItem.hasSpareKey && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold text-white ${
                    keyItem.spareKeyStatus === 'Em Uso (Emergência)'
                      ? 'bg-orange-600'
                      : 'bg-teal-600'
                  }`}
                >
                  <Lock className="h-3 w-3" />
                  {keyItem.spareKeyStatus === 'Em Uso (Emergência)'
                    ? '+R Reserva em Uso'
                    : '+R Reserva no Cofre'}
                </span>
              )}
              {keyItem.bundleKeys && keyItem.bundleKeys.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                  <KeyRound className="h-3 w-3" />
                  ×{keyItem.bundleKeys.length} Molho
                </span>
              )}
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)]">
                <History className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                Auditoria Individual
              </span>
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)] truncate">
              <span className="font-mono text-[var(--primary-color)]">{keyItem.code}</span> ·{' '}
              {keyItem.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar histórico da chave"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Fixed Key Metadata Card */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Dados Fixos da Chave
              </span>
              <span className="font-mono text-xs font-bold text-[var(--primary-color)] tabular-nums">
                Gab. {keyItem.cabinet} · Slot {keyItem.slotFormatted}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex items-start gap-2">
                <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                <div className="min-w-0">
                  <span className="block text-[11px] text-[var(--text-secondary)]">Andar</span>
                  <span className="font-semibold text-[var(--text-primary)]">{keyItem.floor}</span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                <div className="min-w-0">
                  <span className="block text-[11px] text-[var(--text-secondary)]">Setor</span>
                  <span className="font-semibold text-[var(--text-primary)] truncate block">
                    {keyItem.sector}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                <div className="min-w-0">
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    Sala / Ambiente
                  </span>
                  <span className="font-semibold text-[var(--text-primary)] truncate block">
                    {keyItem.name}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Tag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                <div className="min-w-0">
                  <span className="block text-[11px] text-[var(--text-secondary)]">Tag RFID</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    {keyItem.rfidTag}
                  </span>
                </div>
              </div>
            </div>

            {keyItem.hasSpareKey && (
              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  Cópia Reserva ({keyItem.spareVaultLocation || 'Cofre'})
                </span>
                <span className="font-mono text-[11px] font-bold text-[var(--text-primary)]">
                  {keyItem.spareKeyStatus === 'Em Uso (Emergência)'
                    ? `Em Uso · ${keyItem.spareHolderName || 'Emergência'}`
                    : 'Guardada no Cofre'}
                </span>
              </div>
            )}

            {keyItem.bundleKeys && keyItem.bundleKeys.length > 0 && (
              <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300">
                  <KeyRound className="h-3.5 w-3.5 shrink-0" />
                  Chaves no Molho ({keyItem.bundleKeys.length})
                </span>
                <div className="flex flex-wrap gap-1">
                  {keyItem.bundleKeys.map((sub) => (
                    <span
                      key={sub}
                      className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
                    >
                      {sub}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-y-2.5 px-2 py-2.5 sm:grid-cols-4 sm:gap-y-0 sm:px-0 sm:divide-x divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-center">
            <div>
              <span className="block font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                {counts.total}
              </span>
              <span className="text-[10px] font-medium text-[var(--text-secondary)]">Eventos</span>
            </div>
            <div>
              <span className="block font-mono text-base font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                {counts.pickups}
              </span>
              <span className="text-[10px] font-medium text-[var(--text-secondary)]">Retiradas</span>
            </div>
            <div>
              <span className="block font-mono text-base font-bold text-[var(--primary-color)] tabular-nums">
                {counts.returns}
              </span>
              <span className="text-[10px] font-medium text-[var(--text-secondary)]">Devoluções</span>
            </div>
            <div>
              <span
                className={`block font-mono text-base font-bold tabular-nums ${
                  counts.alerts > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {counts.alerts}
              </span>
              <span className="text-[10px] font-medium text-[var(--text-secondary)]">
                Ocorrências
              </span>
            </div>
          </div>

          {/* Timeline Filter Tabs */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Linha do Tempo Cronológica
              </span>

              <div className="inline-flex rounded-lg bg-[var(--bg-muted)] p-0.5">
                {(
                  [
                    { id: 'all', label: 'Tudo' },
                    { id: 'movements', label: 'Movimentos' },
                    { id: 'alerts', label: 'Atrasos/Perdas' },
                    { id: 'admin', label: 'Cadastro' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      filterTab === tab.id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)] p-6 text-center text-xs text-[var(--text-secondary)]">
                Nenhum registro encontrado para esta chave neste filtro.
              </div>
            ) : (
              <ol className="relative space-y-3 before:absolute before:left-[15px] before:top-2 before:bottom-2 before:w-px before:bg-[var(--border-subtle)]">
                {filteredEvents.map((ev) => (
                  <li key={ev.id} className="relative pl-9">
                    <span className="absolute left-1.5 top-2 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                      {getActionIcon(ev.action)}
                    </span>

                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getActionBadgeStyle(
                            ev.action,
                          )}`}
                        >
                          {getActionLabel(ev.action)}
                        </span>

                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                          <Clock className="h-3 w-3 shrink-0" />
                          {new Date(ev.timestamp).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                        {ev.details}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                        <span>
                          Operador: <strong className="text-[var(--text-primary)]">{ev.actor}</strong>
                        </span>
                        {ev.target && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{ev.target}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            Fechar Auditoria
          </button>
        </div>
      </aside>
    </div>
  );
};
