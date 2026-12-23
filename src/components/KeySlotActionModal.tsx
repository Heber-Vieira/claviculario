import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Clock,
  KeyRound,
  Lightbulb,
  Lock,
  Mail,
  MapPin,
  Phone,
  QrCode,
  RotateCcw,
  ShieldAlert,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { getFloorIdentity } from '../services/floorIdentity';
import { formatOverdueDuration, keyVaultEngine } from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import type { KeyReservation, LossReplacementRecord, VaultKey } from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { KeyStatusIcon } from './KeyStatusIcon';

interface KeySlotActionModalProps {
  isOpen: boolean;
  keyItem: VaultKey | null;
  reservation: KeyReservation | null;
  lossEntry: LossReplacementRecord | null;
  operatorLabel?: string;
  onClose: () => void;
  onClearSelection: () => void;
  onOpenQr: (key: VaultKey) => void;
  onActionReturn?: (reservation: KeyReservation, key: VaultKey) => void;
  onActionRelease?: (reservation: KeyReservation, key: VaultKey) => void;
  onActionReportLoss?: (key: VaultKey) => void;
  onSpareActionSuccess?: (message: string) => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const KeySlotActionModal: React.FC<KeySlotActionModalProps> = ({
  isOpen,
  keyItem,
  reservation,
  lossEntry,
  operatorLabel = 'Operador da Portaria',
  onClose,
  onClearSelection,
  onOpenQr,
  onActionReturn,
  onActionRelease,
  onActionReportLoss,
  onSpareActionSuccess,
}) => {
  const [spareFormOpen, setSpareFormOpen] = useState(false);
  const [spareHolderName, setSpareHolderName] = useState('');
  const [spareHolderReg, setSpareHolderReg] = useState('');
  const [spareHolderPhone, setSpareHolderPhone] = useState('');
  const [spareReason, setSpareReason] = useState('');
  const [spareError, setSpareError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSpareFormOpen(false);
      setSpareHolderName('');
      setSpareHolderReg('');
      setSpareHolderPhone('');
      setSpareReason('');
      setSpareError(null);
    }
  }, [isOpen, keyItem?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !keyItem || typeof document === 'undefined') return null;

  const floorTheme = getFloorIdentity(keyItem.floor);
  const isMaintenance = Boolean(
    reservation?.isInternalMaintenance &&
      (reservation.status === 'Em Uso' || reservation.status === 'Atrasada'),
  );
  const isOverdue = keyItem.status === 'Atrasada' || reservation?.status === 'Atrasada';
  const isReserved = keyItem.status === 'Reservada';
  const isLost = keyItem.status === 'Substituída/Perdida';
  const isSpareOut = keyItem.hasSpareKey && keyItem.spareKeyStatus === 'Em Uso (Emergência)';

  const topBarClass = isOverdue
    ? 'bg-[#DC2626]'
    : isMaintenance
      ? 'bg-indigo-600'
      : isReserved
        ? 'bg-amber-500'
        : isLost
          ? 'bg-slate-400'
          : 'bg-slate-700';

  const statusBadgeClass = isOverdue
    ? 'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300'
    : isMaintenance
      ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300'
      : isReserved
        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
        : isLost
          ? 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
          : 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300';

  const statusText = isMaintenance
    ? isOverdue
      ? 'Atrasada · Equipe Técnica'
      : 'Em Uso · Equipe Técnica'
    : keyItem.status;

  const handleSpareCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setSpareError(null);
    const res = keyVaultEngine.checkoutSpareKeyFromVault({
      keyId: keyItem.id,
      holderName: spareHolderName,
      holderRegistration: spareHolderReg,
      holderPhone: spareHolderPhone,
      reason: spareReason || 'Uso emergencial / chave principal indisponível',
      operatorName: operatorLabel,
    });
    if (!res.ok) {
      setSpareError(res.message);
      return;
    }
    soundAlert.playSuccessChime();
    setSpareFormOpen(false);
    onSpareActionSuccess?.(res.message);
    onClose();
  };

  const handleSpareReturn = () => {
    setSpareError(null);
    const res = keyVaultEngine.returnSpareKeyToVault(keyItem.id, operatorLabel);
    if (!res.ok) {
      setSpareError(res.message);
      return;
    }
    soundAlert.playSuccessChime();
    onSpareActionSuccess?.(res.message);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="key-slot-action-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        <span aria-hidden="true" className={`block h-1 w-full ${topBarClass}`} />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <KeyStatusIcon status={keyItem.status} size="md" className="mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums">
                <span className="inline-flex items-center gap-1 font-bold text-[var(--primary-color)]">
                  <Lightbulb className="h-3.5 w-3.5" />
                  LED {keyItem.cabinet}-{keyItem.slotFormatted}
                </span>
                <span className="text-[var(--text-secondary)]">·</span>
                <span className="text-[var(--text-secondary)]">{keyItem.rfidTag}</span>
                <span className="text-[var(--text-secondary)]">·</span>
                <span className={`font-bold ${floorTheme.badgeText}`}>{keyItem.floor}</span>
              </div>

              <h2
                id="key-slot-action-title"
                className="flex flex-wrap items-center gap-1.5 font-display text-base font-bold text-[var(--text-primary)]"
              >
                <span className="font-mono">{keyItem.code}</span>
                <span>— {keyItem.name}</span>
                {keyItem.isCritical && <CriticalKeyBadge />}
              </h2>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusBadgeClass}`}
                >
                  {isMaintenance && <Wrench className="h-3 w-3 shrink-0" />}
                  {isOverdue && !isMaintenance && <AlertTriangle className="h-3 w-3 shrink-0" />}
                  {statusText}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                  <MapPin className="h-3 w-3 opacity-70" />
                  {keyItem.sector}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de ações da chave"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {reservation && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)] min-w-0 truncate">
                  {isMaintenance ? (
                    <Wrench className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  ) : (
                    <User className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                  )}
                  <span className="truncate">{reservation.requester.fullName}</span>
                </span>
                <span className="font-mono text-[11px] text-[var(--text-secondary)] shrink-0 tabular-nums">
                  {reservation.requester.registration} · {reservation.requester.department}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <a
                  href={`tel:${reservation.requester.phone.replace(/\D/g, '')}`}
                  className="inline-flex items-center gap-1.5 font-mono font-semibold text-[var(--text-primary)] hover:text-[var(--primary-color)] hover:underline tabular-nums"
                >
                  <Phone className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  {reservation.requester.phone}
                </a>
                <a
                  href={`mailto:${reservation.requester.email}`}
                  className="inline-flex items-center gap-1.5 font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline break-all"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                  {reservation.requester.email}
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 font-mono text-[11px] tabular-nums">
                <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <Clock className="h-3 w-3 opacity-70" />
                  {reservation.actualPickupAt
                    ? `Retirada: ${formatDateTime(reservation.actualPickupAt)}`
                    : `Agendada: ${formatDateTime(reservation.pickupAt)}`}
                </span>
                <span
                  className={`font-bold ${
                    isOverdue ? 'text-[#DC2626] dark:text-red-400' : 'text-[var(--text-primary)]'
                  }`}
                >
                  Prazo: {formatDateTime(reservation.dueAt)}
                </span>
              </div>

              {isOverdue && (
                <div className="flex items-center justify-between rounded-lg bg-red-50 px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#DC2626] dark:bg-red-950/60 dark:text-red-300 tabular-nums">
                  <span>Em atraso há {formatOverdueDuration(reservation.dueAt)}</span>
                  <span>
                    {reservation.chargeCount > 0
                      ? `${reservation.chargeCount}x cobrada`
                      : 'Sem cobrança ainda'}
                  </span>
                </div>
              )}
            </div>
          )}

          {keyItem.isCritical &&
            keyItem.restrictedAccessMode &&
            keyItem.restrictedAccessMode !== 'all' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-3 text-xs space-y-1.5 dark:border-amber-800/60 dark:bg-amber-950/30">
                <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  {keyItem.restrictedAccessMode === 'technicians_only'
                    ? 'Acesso Restrito: retirada liberada somente para técnicos cadastrados'
                    : 'Acesso Restrito: nomes liberados para retirada'}
                </p>
                {keyItem.restrictedAccessMode === 'authorized_list' &&
                  (keyItem.authorizedPeople && keyItem.authorizedPeople.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {keyItem.authorizedPeople.map((person) => (
                        <span
                          key={person.id}
                          className="inline-flex items-center rounded-md border border-amber-200 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-100"
                        >
                          {person.fullName}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-700">
                      Nenhum nome autorizado cadastrado para esta chave.
                    </p>
                  ))}
              </div>
            )}

          {!reservation && lossEntry && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 space-y-1 text-xs">
              <p className="font-semibold text-[var(--text-primary)]">
                Substituição registrada: {lossEntry.oldKeyCode} → {lossEntry.newKeyCode}
              </p>
              <p className="text-[var(--text-secondary)]">
                Responsável: {lossEntry.responsiblePerson.fullName} ({lossEntry.responsiblePerson.registration})
              </p>
            </div>
          )}

          {!reservation && !lossEntry && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 text-xs text-[var(--text-secondary)]">
              Status atual: <strong className="text-[var(--text-primary)]">{keyItem.status}</strong>. Utilize as ações abaixo para gerenciar esta chave.
            </div>
          )}

          {/* Bundle Keys Composition (Molho) */}
          {keyItem.bundleKeys && keyItem.bundleKeys.length > 0 && (
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 p-3.5 space-y-2 text-xs dark:border-indigo-800/70 dark:bg-indigo-950/30">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-indigo-800 dark:text-indigo-200">
                  <KeyRound className="h-3.5 w-3.5" />
                  Molho com {keyItem.bundleKeys.length}{' '}
                  {keyItem.bundleKeys.length === 1 ? 'chave' : 'chaves'} na argola
                </span>
                {reservation &&
                  (reservation.status === 'Em Uso' || reservation.status === 'Atrasada') && (
                    <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Conferir na devolução
                    </span>
                  )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {keyItem.bundleKeys.map((sub) => (
                  <span
                    key={sub}
                    className="inline-flex items-center rounded-md border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-900 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-100"
                  >
                    {sub}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Compact Spare Key in Cofre Section (only rendered if this key has a spare copy) */}
          {keyItem.hasSpareKey && !isLost && (
            <div
              className={`rounded-xl border p-3.5 space-y-2.5 text-xs ${
                isSpareOut
                  ? 'border-orange-300 bg-orange-50/75 dark:border-orange-800/70 dark:bg-orange-950/30'
                  : 'border-teal-200 bg-teal-50/65 dark:border-teal-800/70 dark:bg-teal-950/25'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`inline-flex h-6 items-center gap-1 rounded-md px-2 font-mono text-[11px] font-bold text-white shrink-0 ${
                      isSpareOut ? 'bg-orange-600' : 'bg-teal-600'
                    }`}
                  >
                    <Lock className="h-3 w-3" />
                    +R Cofre
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text-primary)] truncate">
                      {isSpareOut
                        ? 'Cópia reserva em uso emergencial'
                        : `Reserva guardada em: ${keyItem.spareVaultLocation || 'Cofre'}`}
                    </p>
                  </div>
                </div>

                {!isSpareOut ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSpareFormOpen((v) => !v);
                      setSpareError(null);
                    }}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-700 dark:bg-slate-900 dark:text-teal-200 dark:hover:bg-teal-950 cursor-pointer"
                  >
                    <KeyRound className="h-3 w-3" />
                    {spareFormOpen ? 'Cancelar' : 'Retirar Reserva (Emergência)'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSpareReturn}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-orange-700 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Devolver ao Cofre
                  </button>
                )}
              </div>

              {isSpareOut && (
                <div className="rounded-lg border border-orange-200/80 bg-white/80 px-2.5 py-2 text-[11px] space-y-0.5 dark:border-orange-900/50 dark:bg-slate-900/60">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Responsável: {keyItem.spareHolderName} ({keyItem.spareHolderRegistration})
                    {keyItem.spareHolderPhone ? ` · ${keyItem.spareHolderPhone}` : ''}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    Motivo: {keyItem.spareReason || 'Emergência'} · Retirada:{' '}
                    {formatDateTime(keyItem.spareCheckoutAt)} · Local de origem:{' '}
                    {keyItem.spareVaultLocation || 'Cofre'}
                  </p>
                </div>
              )}

              {!isSpareOut && spareFormOpen && (
                <form onSubmit={handleSpareCheckout} className="space-y-2 border-t border-teal-200/80 pt-2.5 dark:border-teal-800/60">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={spareHolderName}
                      onChange={(e) => setSpareHolderName(e.target.value)}
                      placeholder="Nome de quem retirou *"
                      className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-teal-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={spareHolderReg}
                      onChange={(e) => setSpareHolderReg(e.target.value)}
                      placeholder="Matrícula / Crachá (opcional)"
                      className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-mono text-[var(--text-primary)] focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={spareReason}
                      onChange={(e) => setSpareReason(e.target.value)}
                      placeholder="Motivo emergencial (ex.: principal trancada) *"
                      className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-teal-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={spareHolderPhone}
                      onChange={(e) => setSpareHolderPhone(e.target.value)}
                      placeholder="Telefone (opcional)"
                      className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-mono text-[var(--text-primary)] focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  {spareError && (
                    <p className="text-[11px] font-semibold text-[#DC2626]">{spareError}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer"
                    >
                      <Lock className="h-3 w-3" />
                      Confirmar Retirada do Cofre
                    </button>
                  </div>
                </form>
              )}

              {spareError && !spareFormOpen && (
                <p className="text-[11px] font-semibold text-[#DC2626]">{spareError}</p>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
            <div className="flex flex-wrap items-center gap-2">
              {onActionReportLoss && !isLost && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onActionReportLoss(keyItem);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-red-300 hover:text-[#DC2626] whitespace-nowrap cursor-pointer"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Perda
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenQr(keyItem);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                QR
              </button>

              <button
                type="button"
                onClick={onClearSelection}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
              >
                Limpar
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              {reservation && reservation.status === 'Aprovada' && onActionRelease && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onActionRelease(reservation, keyItem);
                  }}
                  style={{ backgroundColor: 'var(--primary-color)' }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  Liberar (Crachá Conferido)
                </button>
              )}

              {reservation &&
                (reservation.status === 'Em Uso' || reservation.status === 'Atrasada') &&
                onActionReturn && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onActionReturn(reservation, keyItem);
                    }}
                    style={{ backgroundColor: 'var(--primary-color)' }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    Registrar Devolução
                  </button>
                )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
