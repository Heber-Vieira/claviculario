import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  KeyRound,
  Lightbulb,
  MapPin,
  QrCode,
  ShieldAlert,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { getFloorIdentity } from '../services/floorIdentity';
import {
  keyVaultEngine,
  RESERVATION_AUTO_EXPIRE_MINUTES,
} from '../services/keyVaultEngine';
import { maskRegistration } from '../services/lgpdPolicy';
import { soundAlert } from '../services/soundAlert';
import type { KeyReservation, KeyVaultState, VaultKey } from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { KeyQrScannerModal } from './KeyQrScannerModal';

interface ReservationAlertPopupProps {
  state: KeyVaultState;
  reservationIds: string[];
  mode?: 'instant' | 'daily-login';
  operatorLabel: string;
  isAdminContext?: boolean;
  onDismissOne: (reservationId: string) => void;
  onDismissAll: () => void;
  onLocateInCabinet?: (key: VaultKey) => void;
}

function formatRelativePickupBadge(pickupIso: string, nowMs: number): {
  label: string;
  isUrgent: boolean;
} {
  const diffMin = Math.round((new Date(pickupIso).getTime() - nowMs) / 60_000);
  if (diffMin <= 0 && diffMin >= -15) {
    return { label: 'Agora / No balcão', isUrgent: true };
  }
  if (diffMin < -15) {
    return { label: `Há ${Math.abs(diffMin)} min`, isUrgent: true };
  }
  if (diffMin <= 30) {
    return { label: `Em ${diffMin} min`, isUrgent: true };
  }
  if (diffMin < 60) {
    return { label: `Em ${diffMin} min`, isUrgent: false };
  }
  const timeStr = new Date(pickupIso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return { label: `Às ${timeStr}`, isUrgent: false };
}

export const ReservationAlertPopup: React.FC<ReservationAlertPopupProps> = ({
  state,
  reservationIds,
  mode = 'instant',
  operatorLabel,
  isAdminContext = false,
  onDismissOne,
  onDismissAll,
  onLocateInCabinet,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [pinInput, setPinInput] = useState('');
  const [justification, setJustification] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const pendingItems = useMemo(() => {
    return reservationIds
      .map((id) => {
        const reservation = state.reservations.find((r) => r.id === id && r.status === 'Aprovada');
        if (!reservation) return null;
        const key = state.keys.find((k) => k.id === reservation.keyId);
        if (!key) return null;
        return { reservation, key };
      })
      .filter((item): item is { reservation: KeyReservation; key: VaultKey } => item !== null)
      .sort(
        (a, b) =>
          new Date(a.reservation.pickupAt).getTime() - new Date(b.reservation.pickupAt).getTime(),
      );
  }, [reservationIds, state.reservations, state.keys]);

  useEffect(() => {
    if (pendingItems.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pendingItems.length]);

  const safeIndex = Math.min(activeIndex, Math.max(0, pendingItems.length - 1));
  const current = pendingItems[safeIndex] ?? null;

  useEffect(() => {
    setPinInput('');
    setJustification('');
    setFeedback(null);
    setConfirmCancel(false);
  }, [current?.reservation.id]);

  useLayoutEffect(() => {
    if (!current) return;
    soundAlert.playReservationAlert();
  }, [current?.reservation.id]);

  if (!current && !qrModalOpen) return null;

  const requireQr = state.requireQrCodeForMovement ?? true;

  if (!current) {
    return (
      <KeyQrScannerModal
        isOpen={qrModalOpen}
        state={state}
        operatorLabel={operatorLabel}
        onClose={() => setQrModalOpen(false)}
      />
    );
  }

  const { reservation, key } = current;
  const floorTheme = getFloorIdentity(key.floor);
  const normalizedPin = pinInput.replace(/\s+/g, '').trim();
  const isPinMatched = normalizedPin.length === 6 && normalizedPin === reservation.pin;

  const expireAtMs =
    new Date(reservation.pickupAt).getTime() + RESERVATION_AUTO_EXPIRE_MINUTES * 60_000;
  const remainingSec = Math.max(0, Math.floor((expireAtMs - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  const handleReleaseDirect = () => {
    if (normalizedPin && normalizedPin !== reservation.pin) {
      setFeedback({
        type: 'error',
        text: 'PIN inválido. Confira o código de 6 dígitos com o solicitante ou deixe em branco para liberar por crachá.',
      });
      return;
    }
    const needsCriticalJustification = Boolean(
      key.isCritical && (!key.restrictedAccessMode || key.restrictedAccessMode === 'all'),
    );
    if (needsCriticalJustification && justification.trim().length < 3) {
      setFeedback({
        type: 'error',
        text: 'Chave restrita: informe o Motivo / Ordem de Serviço para liberar.',
      });
      return;
    }

    const usingPin = normalizedPin.length === 6;
    const res = keyVaultEngine.releaseKey(reservation.id, normalizedPin, operatorLabel, {
      badgeVerified: !usingPin,
      viaQuickBar: usingPin,
      quickBarMethod: usingPin ? 'PIN' : 'Crachá',
      justification: needsCriticalJustification ? justification.trim() : undefined,
    });
    if (res.ok) {
      soundAlert.playSuccessChime();
      onDismissOne(reservation.id);
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const handleOpenQrRelease = () => {
    if (normalizedPin && normalizedPin !== reservation.pin) {
      setFeedback({
        type: 'error',
        text: 'PIN inválido. Confira o código de 6 dígitos com o solicitante.',
      });
      return;
    }
    setFeedback(null);
    setQrModalOpen(true);
  };

  const handleCancelReservation = () => {
    const cancelled = keyVaultEngine.cancelReservation(reservation.id, operatorLabel);
    if (cancelled) {
      soundAlert.playSuccessChime();
      onDismissOne(reservation.id);
    } else {
      setFeedback({ type: 'error', text: 'Não foi possível cancelar esta reserva.' });
      setConfirmCancel(false);
    }
  };

  const handleHighlightSlot = () => {
    keyVaultEngine.setHighlightedSlot(key.id);
    setFeedback({
      type: 'success',
      text: `LED do Gabinete ${key.cabinet} · Slot ${key.slotFormatted} acionado no claviculário.`,
    });
    onLocateInCabinet?.(key);
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-alert-popup-title"
        className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs overflow-y-auto"
      >
        <div className="w-full max-w-[600px] overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#0F172A] shadow-2xl dark:border-slate-700 dark:bg-[#111827] dark:text-white my-auto">
          {/* Top Alert Header */}
          <div
            className="flex items-start justify-between gap-3 px-5 py-4 text-white"
            style={{
              background:
                'linear-gradient(135deg, #0F172A 0%, color-mix(in srgb, var(--brand-primary) 88%, #0F172A) 100%)',
            }}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25">
                <BellRing className="h-5 w-5 text-emerald-200 animate-pulse" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase text-emerald-200">
                    {mode === 'daily-login'
                      ? `Reservas de Hoje (${pendingItems.length})`
                      : 'Nova Reserva Instantânea'}
                  </span>
                  {pendingItems.length > 1 && (
                    <span className="font-mono text-[11px] font-bold text-white/80">
                      {safeIndex + 1} de {pendingItems.length} · Próxima entrega primeiro
                    </span>
                  )}
                </div>
                <h2
                  id="reservation-alert-popup-title"
                  className="mt-1 font-display text-lg font-bold tracking-tight truncate"
                >
                  Solicitação de Retirada · {key.code}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {pendingItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((prev) => (prev - 1 + pendingItems.length) % pendingItems.length)
                    }
                    aria-label="Reserva anterior"
                    className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((prev) => (prev + 1) % pendingItems.length)}
                    aria-label="Próxima reserva"
                    className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onDismissAll}
                aria-label="Fechar alerta de reserva"
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {/* Interactive Chronological Queue Strip (Soonest -> Furthest) */}
            {pendingItems.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {pendingItems.map((item, idx) => {
                  const badge = formatRelativePickupBadge(item.reservation.pickupAt, nowMs);
                  const isActive = idx === safeIndex;
                  const firstName = item.reservation.requester.fullName.split(' ')[0];
                  return (
                    <button
                      key={item.reservation.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`shrink-0 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                        isActive
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] shadow-xs'
                          : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            isActive
                              ? 'text-[var(--brand-primary)]'
                              : 'text-[#0F172A] dark:text-white'
                          }`}
                        >
                          {item.key.code}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            badge.isUrgent
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 max-w-[120px]">
                        {firstName}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Key & Location Card */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-700 dark:bg-slate-800/60 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--brand-primary)] px-2 py-0.5 font-mono text-xs font-bold text-white">
                      <KeyRound className="h-3 w-3" />
                      {key.code}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold ${floorTheme.badgeBg} ${floorTheme.badgeText}`}
                    >
                      {key.floor}
                    </span>
                    {key.isCritical && <CriticalKeyBadge />}
                    {key.bundleKeys && key.bundleKeys.length > 0 && (
                      <span className="inline-flex items-center rounded bg-indigo-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        ×{key.bundleKeys.length} Molho
                      </span>
                    )}
                  </div>
                  <p className="font-display text-base font-bold text-[#0F172A] dark:text-white">
                    {key.name}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleHighlightSlot}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  Acender LED
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 dark:border-slate-700 pt-2.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <MapPin className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                  Gabinete {key.cabinet} · Slot {key.slotFormatted} · {key.rfidTag}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  Expira em {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                </span>
              </div>
            </div>

            {/* Requester Context */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-primary)]">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0F172A] dark:text-white">
                    {reservation.requester.fullName}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {reservation.requester.department} · Mat.{' '}
                    <span className="font-mono">
                      {isAdminContext
                        ? reservation.requester.registration
                        : maskRegistration(reservation.requester.registration)}
                    </span>
                  </p>
                </div>
              </div>
              <div className="text-right font-mono text-[11px] text-slate-500">
                <div>
                  Retirada:{' '}
                  {new Date(reservation.pickupAt).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
                <div>
                  Devolução:{' '}
                  {new Date(reservation.dueAt).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
            </div>

            {/* Release Controls: PIN + Critical Justification */}
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="popup-release-pin"
                    className="text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    PIN de 6 dígitos <span className="font-normal text-slate-400">(opcional — liberação direta por crachá)</span>
                  </label>
                  {isPinMatched && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      PIN validado
                    </span>
                  )}
                </div>
                <input
                  id="popup-release-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (feedback) setFeedback(null);
                  }}
                  placeholder="Digite o PIN informado pelo solicitante"
                  className={`min-h-[46px] w-full rounded-xl border bg-[#F8FAFC] px-4 font-mono text-base font-bold tracking-[0.2em] text-[#0F172A] placeholder:tracking-normal placeholder:font-sans placeholder:text-xs placeholder:font-normal focus:bg-white focus:outline-none dark:bg-slate-800 dark:text-white ${
                    isPinMatched
                      ? 'border-emerald-400 focus:border-emerald-600'
                      : 'border-slate-200 focus:border-[var(--brand-primary)] dark:border-slate-700'
                  }`}
                />
              </div>

              {key.isCritical && (!key.restrictedAccessMode || key.restrictedAccessMode === 'all') && (
                <div>
                  <label
                    htmlFor="popup-critical-justification"
                    className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Motivo / Ordem de Serviço (Chave Crítica) *
                  </label>
                  <input
                    id="popup-critical-justification"
                    type="text"
                    value={justification}
                    onChange={(e) => {
                      setJustification(e.target.value);
                      if (feedback) setFeedback(null);
                    }}
                    placeholder="Ex: OS-4821 — Manutenção preventiva elétrica"
                    className="min-h-[42px] w-full rounded-xl border border-amber-300 bg-amber-50/50 px-3.5 text-sm text-[#0F172A] focus:border-amber-500 focus:bg-white focus:outline-none dark:border-amber-700 dark:bg-amber-950/30 dark:text-white"
                  />
                </div>
              )}
            </div>

            {feedback && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  feedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-[#DC2626]'
                }`}
              >
                {feedback.text}
              </p>
            )}

            {/* Action Buttons */}
            {confirmCancel ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
                <span className="text-xs font-bold text-[#DC2626]">
                  Confirmar cancelamento da reserva de {key.code}?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelReservation}
                    className="min-h-[36px] rounded-lg bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                  >
                    Sim, Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-1.5 border-t border-slate-200 dark:border-slate-700 pt-4">
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    title="Cancelar Reserva"
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-[#DC2626] hover:bg-red-100 whitespace-nowrap cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissOne(reservation.id)}
                    title="Atender Depois"
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 whitespace-nowrap cursor-pointer"
                  >
                    Depois
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenQrRelease}
                    title="Ler QR Code"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5 shrink-0" />
                    Ler QR
                  </button>
                  <button
                    type="button"
                    onClick={handleReleaseDirect}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    {isPinMatched ? 'Liberar (PIN)' : 'Liberar (Crachá)'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <KeyQrScannerModal
        isOpen={qrModalOpen}
        state={state}
        operatorLabel={operatorLabel}
        expectedKey={key}
        initialPin={normalizedPin || reservation.pin}
        onClose={() => setQrModalOpen(false)}
        onCompleted={() => {
          setQrModalOpen(false);
          onDismissOne(reservation.id);
        }}
      />
    </>
  );
};
