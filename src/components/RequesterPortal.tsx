import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  KeyRound,
  MapPin,
  MessageSquare,
  Phone,
  QrCode,
  Search,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  formatBrazilianPhone,
  validateDepartment,
  validateFullName,
  validatePhone,
  validateRegistration,
  validateRequesterInfo,
  validateTeamsContact,
  type RequesterFieldErrors,
} from '../services/fieldValidation';
import { getFloorIdentity } from '../services/floorIdentity';
import {
  DEFAULT_RESERVATION_FORM_CONFIG,
  keyVaultEngine,
  matchesKeySearch,
  matchesTokensInText,
  RESERVATION_AUTO_EXPIRE_MINUTES,
  toLocalDateTimeInput,
} from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import { LGPD_POLICY_VERSION } from '../services/lgpdPolicy';
import { LgpdPolicyModal } from './LgpdPolicyModal';
import type {
  BookingValidationResult,
  KeyReservation,
  KeyVaultState,
  RequesterInfo,
  VaultKey,
} from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { HelpTooltip } from './HelpTooltip';
import { KeyStatusIcon } from './KeyStatusIcon';
import { QrCodeMatrix } from './QrCodeMatrix';

interface RequesterPortalProps {
  state: KeyVaultState;
}

const DEFAULT_REQUESTER: RequesterInfo = {
  fullName: '',
  registration: '',
  department: '',
  email: '',
  phone: '',
};

const DURATION_OPTIONS = [
  { minutes: 30, label: '30 minutos' },
  { minutes: 120, label: '2 horas' },
  { minutes: 180, label: '3 horas' },
  { minutes: 240, label: '4 horas' },
  { minutes: 360, label: '6 horas' },
  { minutes: 480, label: '8 horas' },
  { minutes: 540, label: '9 horas' },
];

function getDefaultDateAndTime(): { date: string; time: string } {
  const start = new Date(Date.now() + 15 * 60_000);
  const local = toLocalDateTimeInput(start);
  const [date, time] = local.split('T');
  return { date, time };
}

function getStatusDotClass(status: VaultKey['status']): string {
  switch (status) {
    case 'Disponível':
      return 'bg-emerald-500';
    case 'Reservada':
      return 'bg-amber-500';
    case 'Em Uso':
      return 'bg-sky-600';
    case 'Atrasada':
      return 'bg-[#DC2626]';
    case 'Substituída/Perdida':
      return 'bg-slate-400';
  }
}

function getStatusLabel(status: VaultKey['status']): string {
  switch (status) {
    case 'Disponível':
      return 'Disponível';
    case 'Reservada':
      return 'Reservada';
    case 'Em Uso':
      return 'Em uso';
    case 'Atrasada':
      return 'Em atraso';
    case 'Substituída/Perdida':
      return 'Indisponível';
  }
}

export const RequesterPortal: React.FC<RequesterPortalProps> = ({ state }) => {
  const [viewMode, setViewMode] = useState<'booking' | 'my-reservations'>('booking');

  // Form state
  const [requester, setRequester] = useState<RequesterInfo>(DEFAULT_REQUESTER);
  const [selectedKeyId, setSelectedKeyId] = useState<string>('');
  const [isKeyDropdownOpen, setIsKeyDropdownOpen] = useState<boolean>(false);
  const [keyDropdownQuery, setKeyDropdownQuery] = useState<string>('');
  const [highlightedKeyIndex, setHighlightedKeyIndex] = useState<number>(0);
  const keyComboboxRef = useRef<HTMLDivElement | null>(null);
  const keyInputRef = useRef<HTMLInputElement | null>(null);
  const mobileKeySearchRef = useRef<HTMLInputElement | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false,
  );
  const [mobileViewportBox, setMobileViewportBox] = useState<{ top: number; height: number } | null>(
    null,
  );
  const [mobileFloorFilter, setMobileFloorFilter] = useState<string>('ALL');
  const [mobileOnlyAvailable, setMobileOnlyAvailable] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !isMobileViewport || !isKeyDropdownOpen) {
      setMobileViewportBox(null);
      return;
    }
    const vv = window.visualViewport;
    const updateBox = () => {
      if (vv) {
        setMobileViewportBox({
          top: Math.max(0, Math.round(vv.offsetTop)),
          height: Math.max(260, Math.round(vv.height)),
        });
      } else {
        setMobileViewportBox({ top: 0, height: window.innerHeight });
      }
    };
    updateBox();
    const timer = window.setTimeout(() => mobileKeySearchRef.current?.focus(), 40);
    vv?.addEventListener('resize', updateBox);
    vv?.addEventListener('scroll', updateBox);
    window.addEventListener('resize', updateBox);
    return () => {
      window.clearTimeout(timer);
      vv?.removeEventListener('resize', updateBox);
      vv?.removeEventListener('scroll', updateBox);
      window.removeEventListener('resize', updateBox);
    };
  }, [isMobileViewport, isKeyDropdownOpen]);

  const [dateInput, setDateInput] = useState<string>(() => getDefaultDateAndTime().date);
  const [timeInput, setTimeInput] = useState<string>(() => getDefaultDateAndTime().time);
  const [durationMinutes, setDurationMinutes] = useState<number>(120);
  const [fieldErrors, setFieldErrors] = useState<RequesterFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [lgpdAccepted, setLgpdAccepted] = useState<boolean>(false);
  const [lgpdModalOpen, setLgpdModalOpen] = useState<boolean>(false);
  const [bookingResult, setBookingResult] = useState<BookingValidationResult | null>(null);
  const [expirationPopup, setExpirationPopup] = useState<{
    reservation: KeyReservation;
    key: VaultKey;
  } | null>(null);

  // My Reservations state
  const [myRegFilter, setMyRegFilter] = useState('');
  const [expandedQrResId, setExpandedQrResId] = useState<string | null>(null);
  const [confirmCancelResId, setConfirmCancelResId] = useState<string | null>(null);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        keyComboboxRef.current &&
        !keyComboboxRef.current.contains(event.target as Node)
      ) {
        setIsKeyDropdownOpen(false);
        setKeyDropdownQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const availableKeys = useMemo(
    () => state.keys.filter((k) => k.status === 'Disponível'),
    [state.keys],
  );

  const unavailableKeys = useMemo(
    () => state.keys.filter((k) => k.status !== 'Disponível'),
    [state.keys],
  );

  const selectedKey = useMemo(
    () => state.keys.find((k) => k.id === selectedKeyId) ?? null,
    [state.keys, selectedKeyId],
  );

  const debouncedKeyQuery = useDebouncedValue(keyDropdownQuery, 150);

  const availableFloorChips = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const k of state.keys) {
      if (k.floor && !seen.has(k.floor)) {
        seen.add(k.floor);
        list.push(k.floor);
      }
    }
    return list;
  }, [state.keys]);

  const searchableKeys = useMemo(() => {
    const priority: Record<VaultKey['status'], number> = {
      Disponível: 0,
      Reservada: 1,
      'Em Uso': 2,
      Atrasada: 3,
      'Substituída/Perdida': 4,
    };

    return state.keys
      .filter((k) => (!mobileOnlyAvailable ? true : k.status === 'Disponível'))
      .filter((k) => (mobileFloorFilter === 'ALL' ? true : k.floor === mobileFloorFilter))
      .filter((k) => matchesKeySearch(k, debouncedKeyQuery))
      .slice()
      .sort((a, b) => {
        const diff = priority[a.status] - priority[b.status];
        return diff !== 0 ? diff : a.code.localeCompare(b.code);
      });
  }, [state.keys, debouncedKeyQuery, mobileOnlyAvailable, mobileFloorFilter]);

  const displayedSearchKeys = useMemo(() => searchableKeys.slice(0, 80), [searchableKeys]);

  const selectedKeyActiveReservations = useMemo(() => {
    if (!selectedKey) return [];
    return state.reservations
      .filter(
        (r) =>
          r.keyId === selectedKey.id &&
          (r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada'),
      )
      .sort((a, b) => new Date(a.pickupAt).getTime() - new Date(b.pickupAt).getTime());
  }, [selectedKey, state.reservations]);

  const hasValidMyRegQuery = myRegFilter.trim().length >= 3;

  const myReservationsList = useMemo(() => {
    if (!hasValidMyRegQuery) return [];
    return state.reservations
      .filter((r) => r.status !== 'Cancelada')
      .filter((r) => {
        const key = state.keys.find((k) => k.id === r.keyId);
        const text = [
          r.requester.registration,
          r.requester.fullName,
          r.pin,
          key?.code ?? '',
          key?.name ?? '',
          key?.floor ?? '',
        ].join(' ');
        return matchesTokensInText(text, myRegFilter);
      })
      .slice(0, 20);
  }, [state.reservations, state.keys, myRegFilter, hasValidMyRegQuery]);

  const normalizedEnteredRegistration = requester.registration.trim().toUpperCase();
  const hasEnteredRegistration = normalizedEnteredRegistration.length >= 4;

  const selfServiceByRegistration = useMemo(() => {
    if (!hasEnteredRegistration) {
      return { awaitingPickup: [] as KeyReservation[], inPossession: [] as KeyReservation[] };
    }
    const matching = state.reservations.filter(
      (r) => r.requester.registration.trim().toUpperCase() === normalizedEnteredRegistration,
    );
    const awaitingPickup = matching
      .filter((r) => r.status === 'Aprovada')
      .sort((a, b) => new Date(a.pickupAt).getTime() - new Date(b.pickupAt).getTime());
    const inPossession = matching
      .filter((r) => r.status === 'Em Uso' || r.status === 'Atrasada')
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
    return { awaitingPickup, inPossession };
  }, [state.reservations, hasEnteredRegistration, normalizedEnteredRegistration]);

  const validateSingleField = (field: keyof RequesterInfo, value: string) => {
    if (!value.trim()) return;
    const check =
      field === 'fullName'
        ? validateFullName(value)
        : field === 'registration'
          ? validateRegistration(value)
          : field === 'department'
            ? validateDepartment(value)
            : field === 'email'
              ? validateTeamsContact(value)
              : validatePhone(value);

    setFieldErrors((prev) => {
      const next = { ...prev };
      if (check.valid) delete next[field];
      else next[field] = check.message;
      return next;
    });
  };

  const formConfig = state.reservationFormConfig ?? DEFAULT_RESERVATION_FORM_CONFIG;

  const isBookingFormReady = Boolean(
    requester.fullName.trim() &&
      (!formConfig.showTeams || requester.email.trim()) &&
      (!formConfig.showPhone || requester.phone.trim()) &&
      (!formConfig.showDepartment || requester.department.trim()) &&
      (!formConfig.showRegistration || requester.registration.trim()) &&
      selectedKeyId &&
      dateInput.trim() &&
      timeInput.trim() &&
      durationMinutes > 0 &&
      lgpdAccepted,
  );

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();

    const validation = validateRequesterInfo(requester, formConfig);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setFormError(validation.firstError ?? 'Corrija os campos inválidos antes de confirmar.');
      return;
    }

    if (!selectedKeyId) {
      setFieldErrors({});
      setFormError('Selecione uma chave/local para continuar.');
      return;
    }

    if (!dateInput || !timeInput) {
      setFieldErrors({});
      setFormError('Informe a data e o horário desejados.');
      return;
    }

    const pickupDate = new Date(`${dateInput}T${timeInput}`);
    if (Number.isNaN(pickupDate.getTime())) {
      setFormError('Data ou horário inválido.');
      return;
    }

    if (pickupDate.getTime() < Date.now() - 30 * 60_000) {
      setFormError('A data e o horário de retirada não podem estar no passado.');
      return;
    }

    if (!lgpdAccepted) {
      setFormError('É necessário concordar com a Política de Privacidade (LGPD) para confirmar a reserva.');
      return;
    }

    const dueDate = new Date(pickupDate.getTime() + durationMinutes * 60_000);
    const pickupAt = toLocalDateTimeInput(pickupDate);
    const dueAt = toLocalDateTimeInput(dueDate);

    setFieldErrors({});
    setFormError(null);

    const result = keyVaultEngine.requestReservation({
      keyId: selectedKeyId,
      requester,
      pickupAt,
      dueAt,
      lgpdConsentAt: new Date().toISOString(),
      lgpdPolicyVersion: LGPD_POLICY_VERSION,
    });

    setBookingResult(result);
    if (result.approved && result.reservation && result.key) {
      soundAlert.playSuccessChime();
      setExpirationPopup({ reservation: result.reservation, key: result.key });
    }
  };

  const handleSelectKeyFromCombobox = (key: VaultKey) => {
    setSelectedKeyId(key.id);
    setKeyDropdownQuery('');
    setIsKeyDropdownOpen(false);
    setBookingResult(null);
    setFormError(null);
  };

  const handleResetAfterSuccess = () => {
    const defaults = getDefaultDateAndTime();
    setBookingResult(null);
    setSelectedKeyId('');
    setKeyDropdownQuery('');
    setIsKeyDropdownOpen(false);
    setDateInput(defaults.date);
    setTimeInput(defaults.time);
    setDurationMinutes(120);
    setFormError(null);
    setFieldErrors({});
  };

  const applySuggestedSlot = (slotPickup: string, slotDue: string) => {
    const [d, t] = slotPickup.split('T');
    if (d && t) {
      setDateInput(d);
      setTimeInput(t);
    }
    const diffMins = Math.round(
      (new Date(slotDue).getTime() - new Date(slotPickup).getTime()) / 60_000,
    );
    if (diffMins > 0) {
      const nearest = DURATION_OPTIONS.reduce((prev, curr) =>
        Math.abs(curr.minutes - diffMins) < Math.abs(prev.minutes - diffMins) ? curr : prev,
      );
      setDurationMinutes(nearest.minutes);
    }
    setBookingResult(null);
  };

  const switchToAlternativeKey = (altKey: VaultKey) => {
    setSelectedKeyId(altKey.id);
    setKeyDropdownQuery('');
    setIsKeyDropdownOpen(false);
    setBookingResult(null);
    setFormError(null);
  };

  const handleCancelReservation = (res: KeyReservation) => {
    keyVaultEngine.cancelReservation(res.id, res.requester.fullName);
    setConfirmCancelResId(null);
  };

  return (
    <div className="mx-auto max-w-[1120px] space-y-6">
      {/* Subtle Top Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            {viewMode === 'booking' ? 'Solicitação de Chave' : 'Minhas Reservas'}
          </h1>
          <p className="text-sm text-slate-500">
            {viewMode === 'booking'
              ? 'Preencha seus dados, busque a chave desejada e confirme o agendamento.'
              : 'Consulte seu código PIN, QR Code de retirada ou cancele agendamentos.'}
          </p>
        </div>

        {viewMode === 'booking' ? (
          <button
            type="button"
            onClick={() => setViewMode('my-reservations')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarClock className="h-4 w-4 shrink-0" />
            Minhas Reservas
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setViewMode('booking')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            Nova Reserva
          </button>
        )}
      </div>

      {viewMode === 'booking' ? (
        <>
        <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* LEFT COLUMN: Nova Reserva Card */}
          <section
            data-tour="requester-form"
            className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
          >
            {bookingResult?.approved && bookingResult.reservation && bookingResult.key ? (
              <div className="space-y-5 py-2 text-center">
                <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand-primary)]">
                  <CheckCircle2 className="h-7 w-7" />
                </div>

                <div>
                  <h2 className="font-display text-xl font-bold text-[#0F172A]">
                    Reserva Confirmada
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Apresente seu <strong>crachá corporativo</strong> no claviculário no horário agendado para retirar a chave{' '}
                    <span className="font-semibold text-[#0F172A]">
                      {bookingResult.key.code} — {bookingResult.key.name}
                    </span>
                    .
                  </p>
                </div>

                <div className="grid items-center gap-5 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-slate-500">PIN / QR opcional</span>
                    <div className="font-mono text-3xl font-extrabold tracking-widest text-[var(--brand-primary)] tabular-nums">
                      {bookingResult.reservation.pin}
                    </div>
                    <p className="pt-2 text-xs font-semibold text-slate-700">
                      Gabinete {bookingResult.key.cabinet} · Slot {bookingResult.key.slotFormatted}
                    </p>
                    <p className="text-xs text-slate-500">{bookingResult.key.floor}</p>
                  </div>

                  <div className="flex justify-center">
                    <QrCodeMatrix
                      value={`KEYVAULT:${bookingResult.reservation.id}:${bookingResult.reservation.pin}:${bookingResult.key.code}`}
                      size={136}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleResetAfterSuccess}
                    className="min-h-[46px] flex-1 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                  >
                    Fazer Nova Reserva
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (bookingResult?.reservation) {
                        setMyRegFilter(bookingResult.reservation.requester.registration);
                      }
                      setViewMode('my-reservations');
                    }}
                    className="min-h-[46px] rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Ver Minhas Reservas
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} noValidate className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <h2 className="font-display text-xl font-bold text-[#0F172A]">Nova Reserva</h2>
                </div>

                {/* Row 1: Nome Completo + Teams */}
                <div className={`grid gap-3.5 ${formConfig.showTeams ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                  <div>
                    <label
                      htmlFor="req-fullname"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Nome Completo <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      id="req-fullname"
                      type="text"
                      required
                      value={requester.fullName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRequester({ ...requester, fullName: val });
                        if (fieldErrors.fullName) {
                          setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                        }
                      }}
                      onBlur={() => validateSingleField('fullName', requester.fullName)}
                      placeholder="Nome e sobrenome"
                      aria-invalid={Boolean(fieldErrors.fullName)}
                      className={`min-h-[44px] w-full rounded-xl border bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none ${
                        fieldErrors.fullName
                          ? 'border-red-400 focus:border-[#DC2626]'
                          : 'border-slate-200 focus:border-[var(--brand-primary)]'
                      }`}
                    />
                    {fieldErrors.fullName && (
                      <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                        {fieldErrors.fullName}
                      </p>
                    )}
                  </div>

                  {formConfig.showTeams && (
                  <div>
                    <label
                      htmlFor="req-teams"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Teams <span className="text-[#DC2626]">*</span>
                    </label>
                    <div className="relative">
                      <MessageSquare className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="req-teams"
                        type="text"
                        required
                        value={requester.email}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRequester({ ...requester, email: val });
                          if (fieldErrors.email) {
                            setFieldErrors((prev) => ({ ...prev, email: undefined }));
                          }
                        }}
                        onBlur={() => validateSingleField('email', requester.email)}
                        placeholder="@nome.sobrenome ou nome@empresa.com.br"
                        aria-invalid={Boolean(fieldErrors.email)}
                        className={`min-h-[44px] w-full rounded-xl border bg-white pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none ${
                          fieldErrors.email
                            ? 'border-red-400 focus:border-[#DC2626]'
                            : 'border-slate-200 focus:border-[var(--brand-primary)]'
                        }`}
                      />
                    </div>
                    {fieldErrors.email && (
                      <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>
                  )}
                </div>

                {/* Row 2: Telefone + Área/Departamento */}
                {(formConfig.showPhone || formConfig.showDepartment) && (
                <div
                  className={`grid gap-3.5 ${
                    formConfig.showPhone && formConfig.showDepartment
                      ? 'sm:grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {formConfig.showPhone && (
                  <div>
                    <label
                      htmlFor="req-phone"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Telefone <span className="text-[#DC2626]">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="req-phone"
                        type="tel"
                        required
                        value={requester.phone}
                        onChange={(e) => {
                          const formatted = formatBrazilianPhone(e.target.value);
                          setRequester({ ...requester, phone: formatted });
                          if (fieldErrors.phone) {
                            setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                          }
                        }}
                        onBlur={() => validateSingleField('phone', requester.phone)}
                        placeholder="(31) 99815-4420"
                        aria-invalid={Boolean(fieldErrors.phone)}
                        className={`min-h-[44px] w-full rounded-xl border bg-white pl-10 pr-3.5 font-mono text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none ${
                          fieldErrors.phone
                            ? 'border-red-400 focus:border-[#DC2626]'
                            : 'border-slate-200 focus:border-[var(--brand-primary)]'
                        }`}
                      />
                    </div>
                    {fieldErrors.phone && (
                      <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                        {fieldErrors.phone}
                      </p>
                    )}
                  </div>
                  )}

                  {formConfig.showDepartment && (
                  <div>
                    <label
                      htmlFor="req-department"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Área/Departamento <span className="text-[#DC2626]">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="req-department"
                        type="text"
                        required
                        value={requester.department}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRequester({ ...requester, department: val });
                          if (fieldErrors.department) {
                            setFieldErrors((prev) => ({ ...prev, department: undefined }));
                          }
                        }}
                        onBlur={() => validateSingleField('department', requester.department)}
                        placeholder="Ex: Operações, Engenharia"
                        aria-invalid={Boolean(fieldErrors.department)}
                        className={`min-h-[44px] w-full rounded-xl border bg-white pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none ${
                          fieldErrors.department
                            ? 'border-red-400 focus:border-[#DC2626]'
                            : 'border-slate-200 focus:border-[var(--brand-primary)]'
                        }`}
                      />
                    </div>
                    {fieldErrors.department && (
                      <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                        {fieldErrors.department}
                      </p>
                    )}
                  </div>
                  )}
                </div>
                )}

                {/* Row 3: Matrícula */}
                {formConfig.showRegistration && (
                <div>
                  <label
                    htmlFor="req-registration"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Matrícula <span className="text-[#DC2626]">*</span>
                  </label>
                  <div className="relative">
                    <BadgeCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="req-registration"
                      type="text"
                      required
                      value={requester.registration}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setRequester({ ...requester, registration: val });
                        if (fieldErrors.registration) {
                          setFieldErrors((prev) => ({ ...prev, registration: undefined }));
                        }
                      }}
                      onBlur={() => validateSingleField('registration', requester.registration)}
                      placeholder="Ex: MAT-84512"
                      aria-invalid={Boolean(fieldErrors.registration)}
                      className={`min-h-[44px] w-full rounded-xl border bg-white pl-10 pr-3.5 font-mono text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none ${
                        fieldErrors.registration
                          ? 'border-red-400 focus:border-[#DC2626]'
                          : 'border-slate-200 focus:border-[var(--brand-primary)]'
                      }`}
                    />
                  </div>
                  {fieldErrors.registration && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                      {fieldErrors.registration}
                    </p>
                  )}
                  {hasEnteredRegistration &&
                    (selfServiceByRegistration.awaitingPickup.length > 0 ||
                      selfServiceByRegistration.inPossession.length > 0) && (
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span>
                          {selfServiceByRegistration.awaitingPickup.length} aguardando retirada ·{' '}
                          {selfServiceByRegistration.inPossession.length} chave(s) em sua posse
                        </span>
                        <a
                          href="#minhas-chaves-e-reservas"
                          className="font-semibold text-[var(--primary-color)] hover:underline whitespace-nowrap"
                        >
                          Ver em Minhas Chaves e Reservas
                        </a>
                      </div>
                    )}
                </div>
                )}

                {/* Row 4: Chave/Local (Busca por nome ou qualquer informação da chave) */}
                <div ref={keyComboboxRef} data-tour="requester-key-search" className="relative">
                  <label
                    htmlFor="req-key-search"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Chave/Local <span className="text-[#DC2626]">*</span>
                  </label>

                  <div className="relative">
                    {isKeyDropdownOpen ? (
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-primary)]" />
                    ) : (
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    )}

                    <input
                      ref={keyInputRef}
                      id="req-key-search"
                      type="text"
                      role="combobox"
                      aria-expanded={isKeyDropdownOpen}
                      aria-controls="req-key-listbox"
                      aria-autocomplete="list"
                      autoComplete="off"
                      readOnly={isMobileViewport}
                      value={
                        isKeyDropdownOpen && !isMobileViewport
                          ? keyDropdownQuery
                          : selectedKey
                            ? `${selectedKey.code} - ${selectedKey.name} (${selectedKey.floor})`
                            : ''
                      }
                      onFocus={() => {
                        if (!isMobileViewport) {
                          setIsKeyDropdownOpen(true);
                          setHighlightedKeyIndex(0);
                        }
                      }}
                      onClick={() => {
                        if (!isKeyDropdownOpen) {
                          setIsKeyDropdownOpen(true);
                          setHighlightedKeyIndex(0);
                        }
                      }}
                      onChange={(e) => {
                        setKeyDropdownQuery(e.target.value);
                        setIsKeyDropdownOpen(true);
                        setHighlightedKeyIndex(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          if (!isKeyDropdownOpen) {
                            setIsKeyDropdownOpen(true);
                            setHighlightedKeyIndex(0);
                          } else if (displayedSearchKeys.length > 0) {
                            setHighlightedKeyIndex((prev) =>
                              Math.min(prev + 1, displayedSearchKeys.length - 1),
                            );
                          }
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          if (isKeyDropdownOpen && displayedSearchKeys.length > 0) {
                            setHighlightedKeyIndex((prev) => Math.max(prev - 1, 0));
                          }
                        } else if (e.key === 'Enter' && isKeyDropdownOpen) {
                          const target = displayedSearchKeys[highlightedKeyIndex];
                          if (target) {
                            e.preventDefault();
                            handleSelectKeyFromCombobox(target);
                          }
                        } else if (e.key === 'Escape') {
                          setIsKeyDropdownOpen(false);
                          setKeyDropdownQuery('');
                        }
                      }}
                      placeholder={
                        selectedKey
                          ? `${selectedKey.code} - ${selectedKey.name} · digite para buscar outra...`
                          : 'Busque por nome, código, andar, setor, gabinete, slot ou RFID...'
                      }
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-16 text-sm font-medium text-[#0F172A] placeholder:text-slate-400 focus:border-[var(--brand-primary)] focus:outline-none"
                    />

                    <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                      {(selectedKeyId || keyDropdownQuery) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (keyDropdownQuery) {
                              setKeyDropdownQuery('');
                            } else {
                              setSelectedKeyId('');
                            }
                            setIsKeyDropdownOpen(true);
                            setHighlightedKeyIndex(0);
                            setBookingResult(null);
                            keyInputRef.current?.focus();
                          }}
                          aria-label="Limpar seleção ou busca de chave"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isKeyDropdownOpen;
                          setIsKeyDropdownOpen(next);
                          if (next) {
                            setHighlightedKeyIndex(0);
                            keyInputRef.current?.focus();
                          } else {
                            setKeyDropdownQuery('');
                          }
                        }}
                        aria-label="Alternar lista de chaves"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${
                            isKeyDropdownOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {isKeyDropdownOpen && !isMobileViewport && (
                    <div
                      id="req-key-listbox"
                      role="listbox"
                      className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 bg-[#F8FAFC] px-3.5 py-2 text-[11px] font-medium text-slate-500">
                        <span>
                          {searchableKeys.length}{' '}
                          {searchableKeys.length === 1 ? 'chave encontrada' : 'chaves encontradas'}
                          {searchableKeys.length > displayedSearchKeys.length
                            ? ` (exibindo ${displayedSearchKeys.length})`
                            : ''}
                        </span>
                        <span>Busque por nome, código, andar, setor, slot ou RFID</span>
                      </div>

                      <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                        {displayedSearchKeys.length === 0 ? (
                          <div className="px-4 py-6 text-center text-xs text-slate-500">
                            Nenhuma chave encontrada para "{keyDropdownQuery}".
                          </div>
                        ) : (
                          displayedSearchKeys.map((k, idx) => {
                            const isSelected = k.id === selectedKeyId;
                            const isHighlighted = idx === highlightedKeyIndex;
                            return (
                              <button
                                key={k.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onMouseEnter={() => setHighlightedKeyIndex(idx)}
                                onClick={() => handleSelectKeyFromCombobox(k)}
                                className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-[var(--brand-soft-tint)]'
                                    : isHighlighted
                                      ? 'bg-slate-50'
                                      : 'bg-white hover:bg-slate-50'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                                    <span className="font-mono text-xs text-[var(--brand-primary)] shrink-0">
                                      {k.code}
                                    </span>
                                    {k.isCritical && <CriticalKeyBadge compact />}
                                    <span className="truncate">— {k.name}</span>
                                  </div>
                                  <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 tabular-nums">
                                    {k.floor} · {k.sector} · Gabinete {k.cabinet} · Slot{' '}
                                    {k.slotFormatted} · {k.rfidTag}
                                  </p>
                                  {k.bundleKeys && k.bundleKeys.length > 0 && (
                                    <p className="mt-0.5 truncate text-[11px] font-medium text-indigo-700">
                                      Molho ({k.bundleKeys.length} chaves): {k.bundleKeys.join(', ')}
                                    </p>
                                  )}
                                </div>

                                <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                                  <span
                                    className={`h-2 w-2 rounded-full ${getStatusDotClass(k.status)}`}
                                  />
                                  {getStatusLabel(k.status)}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {isKeyDropdownOpen &&
                    isMobileViewport &&
                    typeof document !== 'undefined' &&
                    createPortal(
                      <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Selecionar Chave ou Local"
                        style={
                          mobileViewportBox
                            ? {
                                top: `${mobileViewportBox.top}px`,
                                height: `${mobileViewportBox.height}px`,
                              }
                            : undefined
                        }
                        className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] flex-col bg-white"
                      >
                        {/* Sticky Top Search Bar */}
                        <div className="shrink-0 border-b border-slate-200 bg-white px-4 pt-3 pb-2.5 space-y-2.5 shadow-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-primary)]">
                                <KeyRound className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-[#0F172A] truncate">
                                  Selecionar Chave / Local
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                  {searchableKeys.length}{' '}
                                  {searchableKeys.length === 1
                                    ? 'chave encontrada'
                                    : 'chaves encontradas'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setIsKeyDropdownOpen(false);
                                setKeyDropdownQuery('');
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              Fechar
                            </button>
                          </div>

                          <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-primary)]" />
                            <input
                              ref={mobileKeySearchRef}
                              type="search"
                              enterKeyHint="search"
                              autoComplete="off"
                              value={keyDropdownQuery}
                              onChange={(e) => {
                                setKeyDropdownQuery(e.target.value);
                                setHighlightedKeyIndex(0);
                              }}
                              placeholder="Buscar nome, código, andar, setor ou slot..."
                              className="min-h-[42px] w-full rounded-xl border border-[var(--brand-primary)] bg-[#F8FAFC] pl-9 pr-9 text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none"
                            />
                            {keyDropdownQuery && (
                              <button
                                type="button"
                                onClick={() => {
                                  setKeyDropdownQuery('');
                                  mobileKeySearchRef.current?.focus();
                                }}
                                aria-label="Limpar busca"
                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            )}
                          </div>

                          {/* Quick Floor Chips + Available Filter */}
                          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                            <button
                              type="button"
                              onClick={() => setMobileOnlyAvailable((v) => !v)}
                              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                mobileOnlyAvailable
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              Só disponíveis
                            </button>
                            <button
                              type="button"
                              onClick={() => setMobileFloorFilter('ALL')}
                              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                mobileFloorFilter === 'ALL'
                                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              Todos os andares
                            </button>
                            {availableFloorChips.map((floor) => (
                              <button
                                key={floor}
                                type="button"
                                onClick={() =>
                                  setMobileFloorFilter((prev) => (prev === floor ? 'ALL' : floor))
                                }
                                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  mobileFloorFilter === floor
                                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                {floor}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Full Remaining Height Scrollable List (auto-dismiss keyboard on scroll drag) */}
                        <div
                          onTouchMove={() => {
                            if (document.activeElement === mobileKeySearchRef.current) {
                              mobileKeySearchRef.current?.blur();
                            }
                          }}
                          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y divide-y divide-slate-100 bg-white"
                        >
                          {displayedSearchKeys.length === 0 ? (
                            <div className="px-5 py-10 text-center text-xs text-slate-500 space-y-2">
                              <p>Nenhuma chave encontrada para os filtros atuais.</p>
                              {(keyDropdownQuery || mobileFloorFilter !== 'ALL' || mobileOnlyAvailable) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setKeyDropdownQuery('');
                                    setMobileFloorFilter('ALL');
                                    setMobileOnlyAvailable(false);
                                  }}
                                  className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                                >
                                  Limpar filtros
                                </button>
                              )}
                            </div>
                          ) : (
                            displayedSearchKeys.map((k) => {
                              const isSelected = k.id === selectedKeyId;
                              return (
                                <button
                                  key={k.id}
                                  type="button"
                                  onClick={() => handleSelectKeyFromCombobox(k)}
                                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-slate-100 cursor-pointer ${
                                    isSelected ? 'bg-[var(--brand-soft-tint)]' : 'bg-white'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                                      <span className="font-mono text-xs text-[var(--brand-primary)] shrink-0">
                                        {k.code}
                                      </span>
                                      {k.isCritical && <CriticalKeyBadge compact />}
                                      <span className="truncate">— {k.name}</span>
                                    </div>
                                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 tabular-nums">
                                      {k.floor} · {k.sector} · Gabinete {k.cabinet} · Slot{' '}
                                      {k.slotFormatted}
                                    </p>
                                  </div>
                                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                                    <span
                                      className={`h-2 w-2 rounded-full ${getStatusDotClass(k.status)}`}
                                    />
                                    {getStatusLabel(k.status)}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>,
                      document.body,
                    )}

                  {selectedKey && (
                    <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
                      {selectedKey.floor} · {selectedKey.sector} · Gabinete {selectedKey.cabinet} ·
                      Slot {selectedKey.slotFormatted} · {selectedKey.rfidTag}
                    </p>
                  )}
                </div>

                {/* Row 5: Data + Horário + Duração (horas) */}
                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="req-date"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Data <span className="text-[#DC2626]">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="req-date"
                        type="date"
                        required
                        value={dateInput}
                        onChange={(e) => {
                          setDateInput(e.target.value);
                          setBookingResult(null);
                        }}
                        className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-2.5 font-mono text-xs sm:text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="req-time"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Horário <span className="text-[#DC2626]">*</span>
                    </label>
                    <div className="relative">
                      <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="req-time"
                        type="time"
                        required
                        value={timeInput}
                        onChange={(e) => {
                          setTimeInput(e.target.value);
                          setBookingResult(null);
                        }}
                        className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-2.5 font-mono text-xs sm:text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="req-duration"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Duração (horas) <span className="text-[#DC2626]">*</span>
                    </label>
                    <select
                      id="req-duration"
                      value={durationMinutes}
                      onChange={(e) => {
                        setDurationMinutes(Number(e.target.value));
                        setBookingResult(null);
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none cursor-pointer"
                    >
                      {DURATION_OPTIONS.map((opt) => (
                        <option key={opt.minutes} value={opt.minutes}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Schedule Conflict Feedback */}
                {bookingResult && !bookingResult.approved && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5 dark:border-amber-800/70 dark:bg-amber-950/40">
                    <div className="flex items-start gap-2">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">Horário indisponível</p>
                        <p className="text-xs text-slate-600 mt-0.5">{bookingResult.reason}</p>
                      </div>
                    </div>

                    {bookingResult.suggestedTimeSlots &&
                      bookingResult.suggestedTimeSlots.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {bookingResult.suggestedTimeSlots.map((slot) => (
                            <button
                              key={slot.pickupAt}
                              type="button"
                              onClick={() => applySuggestedSlot(slot.pickupAt, slot.dueAt)}
                              className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] dark:border-amber-800/70 font-mono cursor-pointer"
                            >
                              {slot.label}
                            </button>
                          ))}
                        </div>
                      )}

                    {bookingResult.sameFloorAlternatives &&
                      bookingResult.sameFloorAlternatives.length > 0 && (
                        <div className="border-t border-amber-200 dark:border-amber-800/60 pt-2 space-y-1.5">
                          <p className="text-xs font-medium text-slate-600">
                            Outras chaves livres no mesmo andar:
                          </p>
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {bookingResult.sameFloorAlternatives.map((alt) => (
                              <button
                                key={alt.id}
                                type="button"
                                onClick={() => switchToAlternativeKey(alt)}
                                className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-left text-xs hover:border-[var(--brand-primary)] dark:border-amber-800/70 cursor-pointer"
                              >
                                <span className="truncate font-medium text-slate-800">{alt.name}</span>
                                <span className="ml-2 font-semibold text-[var(--brand-primary)] shrink-0">
                                  Trocar
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lgpdAccepted}
                      onChange={(e) => {
                        setLgpdAccepted(e.target.checked);
                        if (e.target.checked && formError?.includes('LGPD')) {
                          setFormError(null);
                        }
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[var(--brand-primary)]"
                    />
                    <span className="text-xs leading-relaxed text-slate-600">
                      Li e concordo com a{' '}
                      <button
                        type="button"
                        onClick={() => setLgpdModalOpen(true)}
                        className="font-semibold text-[var(--brand-primary)] underline hover:opacity-80 cursor-pointer"
                      >
                        Política de Privacidade e Tratamento de Dados (LGPD)
                      </button>
                      , ciente de que meus dados serão usados exclusivamente para controle de retirada, devolução e auditoria de chaves.
                    </span>
                  </label>
                  <p className="pl-6 text-[11px] text-slate-400">
                    Utilizamos armazenamento local (localStorage) estritamente funcional para manter sua sessão e preferências.
                  </p>
                </div>

                {formError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                    {formError}
                  </p>
                )}

                <div data-tour="requester-submit" className="space-y-2">
                  <button
                    type="submit"
                    disabled={!isBookingFormReady}
                    title={
                      isBookingFormReady
                        ? 'Confirmar Reserva'
                        : 'Preencha todos os campos obrigatórios e aceite a Política de Privacidade (LGPD)'
                    }
                    className="min-h-[48px] w-full rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:hover:bg-slate-300 dark:disabled:bg-slate-700 dark:disabled:text-slate-400 cursor-pointer"
                  >
                    Confirmar Reserva
                  </button>
                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>Regra de Expiração de {RESERVATION_AUTO_EXPIRE_MINUTES} min aplicada na retirada</span>
                    <HelpTooltip
                      title={`Regra de Expiração de ${RESERVATION_AUTO_EXPIRE_MINUTES} Minutos`}
                      text={`Reservas não retiradas com os operadores em até ${RESERVATION_AUTO_EXPIRE_MINUTES} minutos após o horário agendado são canceladas automaticamente para liberar a chave no claviculário.`}
                    />
                  </div>
                </div>
              </form>
            )}
          </section>

          {/* RIGHT COLUMN: Unified Guide & Selected Key Context */}
          <aside
            data-tour="requester-guide"
            className="lg:col-span-5 flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
          >
            <div className="space-y-6">
              {/* Como funciona? */}
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">Como funciona?</h2>
                <ol className="space-y-3.5">
                  {[
                    'Preencha o formulário com seus dados reais',
                    'Busque a chave por nome, código, andar ou slot',
                    'Defina data, horário e confirme sua reserva',
                    'No horário agendado, chame os operadores pelo interfone e informe seu PIN ou QR Code para receber a chave',
                  ].map((step, idx) => (
                    <li key={step} className="flex items-start gap-3 text-sm text-slate-600">
                      <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] font-mono text-xs font-bold text-[var(--brand-primary)] tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Detalhes da Chave Selecionada */}
              <div className="border-t border-slate-100 pt-6 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    Detalhes da Chave
                  </h3>
                  {selectedKey && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${getStatusDotClass(selectedKey.status)}`}
                      />
                      {getStatusLabel(selectedKey.status)}
                    </span>
                  )}
                </div>

                {!selectedKey ? (
                  <p className="text-xs leading-relaxed text-slate-500">
                    Selecione ou pesquise uma chave no campo <strong className="font-semibold text-slate-700">Chave/Local</strong> ao lado para consultar localização no gabinete, código RFID e disponibilidade atual.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-[var(--brand-primary)]">
                          {selectedKey.code}
                        </span>
                        {selectedKey.isCritical && <CriticalKeyBadge />}
                      </div>
                      <p className="font-display text-base font-bold text-[#0F172A]">
                        {selectedKey.name}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                        {selectedKey.floor} · {selectedKey.sector}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                        Gabinete {selectedKey.cabinet} · Slot {selectedKey.slotFormatted} · {selectedKey.rfidTag}
                      </p>
                      {selectedKey.bundleKeys && selectedKey.bundleKeys.length > 0 && (
                        <div className="mt-2 rounded-lg border border-indigo-200/80 bg-indigo-50/70 px-2.5 py-2 text-[11px]">
                          <p className="font-bold text-indigo-800">
                            Molho com {selectedKey.bundleKeys.length} chaves na argola:
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {selectedKey.bundleKeys.map((sub) => (
                              <span
                                key={sub}
                                className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-indigo-900"
                              >
                                {sub}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {selectedKeyActiveReservations.length > 0 && (
                      <div className="border-t border-slate-100 pt-3 space-y-2.5">
                        {selectedKeyActiveReservations.map((res) => {
                          const isInUse = res.status === 'Em Uso' || res.status === 'Atrasada';
                          return (
                            <div key={res.id} className="space-y-1 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
                                  <User className="h-3 w-3" />
                                  {isInUse ? 'Retirada por' : 'Reservada por'}
                                </span>
                                <span
                                  className={`font-semibold ${
                                    res.status === 'Atrasada'
                                      ? 'text-[#DC2626]'
                                      : isInUse
                                        ? 'text-sky-700 dark:text-sky-300'
                                        : 'text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {res.status}
                                </span>
                              </div>
                              <p className="font-semibold text-[#0F172A]">{res.requester.fullName}</p>
                              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {res.requester.registration} · {res.requester.department}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {res.requester.phone} · {res.requester.email}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                                Devolução prevista:{' '}
                                {new Date(res.dueAt).toLocaleString('pt-BR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Clean Typographic Availability Summary */}
            <div className="border-t border-slate-100 pt-5 grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Disponíveis agora</p>
                <p className="mt-0.5 font-mono text-2xl font-bold text-[var(--brand-primary)] tabular-nums">
                  {availableKeys.length}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Reservadas / Em uso</p>
                <p className="mt-0.5 font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
                  {unavailableKeys.length}
                </p>
              </div>
            </div>
          </aside>
        </div>

        {hasEnteredRegistration && (
          <section
            id="minhas-chaves-e-reservas"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-7 space-y-5"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <KeyRound className="h-5 w-5 text-[var(--primary-color)]" />
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Minhas Chaves e Reservas
                  </h2>
                  <span className="rounded-lg bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--primary-color)]">
                    {normalizedEnteredRegistration}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Acompanhe suas reservas pendentes de retirada e chaves atualmente sob sua responsabilidade.
                </p>
              </div>

              <div className="flex items-center gap-3 font-mono text-xs font-semibold tabular-nums shrink-0">
                <span className="text-[var(--primary-color)]">
                  {selfServiceByRegistration.awaitingPickup.length} aguardando retirada
                </span>
                <span className="text-[var(--text-secondary)]">·</span>
                <span className="text-[var(--text-primary)]">
                  {selfServiceByRegistration.inPossession.length} em sua posse
                </span>
              </div>
            </div>

            {selfServiceByRegistration.awaitingPickup.length === 0 &&
            selfServiceByRegistration.inPossession.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-6 text-center">
                <p className="text-sm font-medium text-[var(--text-secondary)]">
                  Nenhuma reserva aguardando retirada ou chave em posse encontrada para a matrícula{' '}
                  <span className="font-mono font-bold text-[var(--text-primary)]">
                    {normalizedEnteredRegistration}
                  </span>
                  .
                </p>
              </div>
            ) : (
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Column 1: Reservas aguardando retirada */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Reservas Aguardando Retirada
                    </h3>
                    <span className="font-mono text-xs font-bold text-[var(--primary-color)] tabular-nums">
                      {selfServiceByRegistration.awaitingPickup.length}
                    </span>
                  </div>

                  {selfServiceByRegistration.awaitingPickup.length === 0 ? (
                    <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-5 text-xs text-[var(--text-secondary)]">
                      Nenhuma reserva aguardando retirada no momento.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selfServiceByRegistration.awaitingPickup.map((res) => {
                        const key = state.keys.find((k) => k.id === res.keyId);
                        if (!key) return null;
                        const expireAt = new Date(
                          new Date(res.pickupAt).getTime() +
                            RESERVATION_AUTO_EXPIRE_MINUTES * 60_000,
                        );
                        const isQrOpen = expandedQrResId === res.id;

                        return (
                          <div
                            key={res.id}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-4 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs font-bold text-[var(--primary-color)]">
                                    {key.code}
                                  </span>
                                  {key.isCritical && <CriticalKeyBadge compact />}
                                  <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                                    {key.name}
                                  </span>
                                </div>
                                <p className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                                  {key.floor} · Gabinete {key.cabinet} · Slot {key.slotFormatted}
                                </p>
                              </div>

                              <div className="text-right shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                                  PIN de Retirada
                                </span>
                                <span className="font-mono text-lg font-extrabold tracking-widest text-[var(--primary-color)] tabular-nums">
                                  {res.pin}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-secondary)]">
                              <div className="font-mono tabular-nums space-y-0.5">
                                <p>
                                  Retirada:{' '}
                                  <strong className="text-[var(--text-primary)]">
                                    {new Date(res.pickupAt).toLocaleString('pt-BR', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </strong>
                                </p>
                                <p className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                                  <span>
                                    Expira automaticamente às{' '}
                                    {expireAt.toLocaleTimeString('pt-BR', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}{' '}
                                    ({RESERVATION_AUTO_EXPIRE_MINUTES} min)
                                  </span>
                                  <HelpTooltip
                                    title={`Regra de Expiração de ${RESERVATION_AUTO_EXPIRE_MINUTES} Minutos`}
                                    text={`Se a chave não for retirada em até ${RESERVATION_AUTO_EXPIRE_MINUTES} minutos do horário marcado, o sistema cancela a reserva automaticamente.`}
                                  />
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setExpandedQrResId(isQrOpen ? null : res.id)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] cursor-pointer"
                                >
                                  <QrCode className="h-3.5 w-3.5" />
                                  {isQrOpen ? 'Ocultar QR' : 'QR'}
                                </button>

                                {confirmCancelResId === res.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleCancelReservation(res)}
                                      className="inline-flex min-h-[34px] items-center rounded-lg bg-[#DC2626] px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                                    >
                                      Confirmar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmCancelResId(null)}
                                      className="inline-flex min-h-[34px] items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                                    >
                                      Não
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelResId(res.id)}
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-[#DC2626] hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400 whitespace-nowrap cursor-pointer"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Cancelar Reserva
                                  </button>
                                )}
                              </div>
                            </div>

                            {isQrOpen && (
                              <div className="flex justify-center border-t border-[var(--border-subtle)] pt-3">
                                <QrCodeMatrix
                                  value={`KEYVAULT:${res.id}:${res.pin}:${key.code}`}
                                  size={128}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}


                  {isKeyDropdownOpen &&
                    isMobileViewport &&
                    typeof document !== 'undefined' &&
                    createPortal(
                      <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Selecionar Chave ou Local"
                        style={
                          mobileViewportBox
                            ? {
                                top: `${mobileViewportBox.top}px`,
                                height: `${mobileViewportBox.height}px`,
                              }
                            : undefined
                        }
                        className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] flex-col bg-white"
                      >
                        {/* Sticky Top Search Bar */}
                        <div className="shrink-0 border-b border-slate-200 bg-white px-4 pt-3 pb-2.5 space-y-2.5 shadow-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-primary)]">
                                <KeyRound className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-[#0F172A] truncate">
                                  Selecionar Chave / Local
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                  {searchableKeys.length}{' '}
                                  {searchableKeys.length === 1
                                    ? 'chave encontrada'
                                    : 'chaves encontradas'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setIsKeyDropdownOpen(false);
                                setKeyDropdownQuery('');
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              Fechar
                            </button>
                          </div>

                          <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-primary)]" />
                            <input
                              ref={mobileKeySearchRef}
                              type="search"
                              enterKeyHint="search"
                              autoComplete="off"
                              value={keyDropdownQuery}
                              onChange={(e) => {
                                setKeyDropdownQuery(e.target.value);
                                setHighlightedKeyIndex(0);
                              }}
                              placeholder="Buscar nome, código, andar, setor ou slot..."
                              className="min-h-[42px] w-full rounded-xl border border-[var(--brand-primary)] bg-[#F8FAFC] pl-9 pr-9 text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none"
                            />
                            {keyDropdownQuery && (
                              <button
                                type="button"
                                onClick={() => {
                                  setKeyDropdownQuery('');
                                  mobileKeySearchRef.current?.focus();
                                }}
                                aria-label="Limpar busca"
                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            )}
                          </div>

                          {/* Quick Floor Chips + Available Filter */}
                          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                            <button
                              type="button"
                              onClick={() => setMobileOnlyAvailable((v) => !v)}
                              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                mobileOnlyAvailable
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              Só disponíveis
                            </button>
                            <button
                              type="button"
                              onClick={() => setMobileFloorFilter('ALL')}
                              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                mobileFloorFilter === 'ALL'
                                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              Todos os andares
                            </button>
                            {availableFloorChips.map((floor) => (
                              <button
                                key={floor}
                                type="button"
                                onClick={() =>
                                  setMobileFloorFilter((prev) => (prev === floor ? 'ALL' : floor))
                                }
                                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  mobileFloorFilter === floor
                                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                {floor}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Full Remaining Height Scrollable List (auto-dismiss keyboard on scroll drag) */}
                        <div
                          onTouchMove={() => {
                            if (document.activeElement === mobileKeySearchRef.current) {
                              mobileKeySearchRef.current?.blur();
                            }
                          }}
                          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y divide-y divide-slate-100 bg-white"
                        >
                          {displayedSearchKeys.length === 0 ? (
                            <div className="px-5 py-10 text-center text-xs text-slate-500 space-y-2">
                              <p>Nenhuma chave encontrada para os filtros atuais.</p>
                              {(keyDropdownQuery || mobileFloorFilter !== 'ALL' || mobileOnlyAvailable) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setKeyDropdownQuery('');
                                    setMobileFloorFilter('ALL');
                                    setMobileOnlyAvailable(false);
                                  }}
                                  className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                                >
                                  Limpar filtros
                                </button>
                              )}
                            </div>
                          ) : (
                            displayedSearchKeys.map((k) => {
                              const isSelected = k.id === selectedKeyId;
                              return (
                                <button
                                  key={k.id}
                                  type="button"
                                  onClick={() => handleSelectKeyFromCombobox(k)}
                                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-slate-100 cursor-pointer ${
                                    isSelected ? 'bg-[var(--brand-soft-tint)]' : 'bg-white'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                                      <span className="font-mono text-xs text-[var(--brand-primary)] shrink-0">
                                        {k.code}
                                      </span>
                                      {k.isCritical && <CriticalKeyBadge compact />}
                                      <span className="truncate">— {k.name}</span>
                                    </div>
                                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 tabular-nums">
                                      {k.floor} · {k.sector} · Gabinete {k.cabinet} · Slot{' '}
                                      {k.slotFormatted}
                                    </p>
                                  </div>
                                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                                    <span
                                      className={`h-2 w-2 rounded-full ${getStatusDotClass(k.status)}`}
                                    />
                                    {getStatusLabel(k.status)}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>,
                      document.body,
                    )}
                </div>

                {/* Column 2: Chaves atualmente em sua posse */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Chaves Atualmente em Sua Posse
                    </h3>
                    <span className="font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums">
                      {selfServiceByRegistration.inPossession.length}
                    </span>
                  </div>

                  {selfServiceByRegistration.inPossession.length === 0 ? (
                    <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-5 text-xs text-[var(--text-secondary)]">
                      Nenhuma chave retirada sob sua posse neste momento.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selfServiceByRegistration.inPossession.map((res) => {
                        const key = state.keys.find((k) => k.id === res.keyId);
                        if (!key) return null;
                        const isOverdue = res.status === 'Atrasada';

                        return (
                          <div
                            key={res.id}
                            className={`rounded-xl border p-4 space-y-2.5 ${
                              isOverdue
                                ? 'border-red-300 bg-red-50/60 dark:border-red-900/70 dark:bg-red-950/25'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-muted)]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs font-bold text-[var(--primary-color)]">
                                    {key.code}
                                  </span>
                                  {key.isCritical && <CriticalKeyBadge compact />}
                                  <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                                    {key.name}
                                  </span>
                                </div>
                                <p className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                                  {key.floor} · Gabinete {key.cabinet} · Slot {key.slotFormatted}
                                </p>
                              </div>

                              <span
                                className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                  isOverdue
                                    ? 'bg-red-100 text-[#DC2626] dark:bg-red-950/60 dark:text-red-400'
                                    : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                }`}
                              >
                                {isOverdue ? 'Em Atraso' : 'Em Uso'}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                              <span className="text-xs font-medium text-[var(--text-secondary)]">
                                Horário limite de devolução
                              </span>
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                  isOverdue ? 'text-[#DC2626] dark:text-red-400' : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {new Date(res.dueAt).toLocaleString('pt-BR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}


                  {isKeyDropdownOpen &&
                    isMobileViewport &&
                    typeof document !== 'undefined' &&
                    createPortal(
                      <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Selecionar Chave ou Local"
                        style={
                          mobileViewportBox
                            ? {
                                top: `${mobileViewportBox.top}px`,
                                height: `${mobileViewportBox.height}px`,
                              }
                            : undefined
                        }
                        className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] flex-col bg-white"
                      >
                        {/* Sticky Top Search Bar */}
                        <div className="shrink-0 border-b border-slate-200 bg-white px-4 pt-3 pb-2.5 space-y-2.5 shadow-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-primary)]">
                                <KeyRound className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-[#0F172A] truncate">
                                  Selecionar Chave / Local
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                  {searchableKeys.length}{' '}
                                  {searchableKeys.length === 1
                                    ? 'chave encontrada'
                                    : 'chaves encontradas'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setIsKeyDropdownOpen(false);
                                setKeyDropdownQuery('');
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              Fechar
                            </button>
                          </div>

                          <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-primary)]" />
                            <input
                              ref={mobileKeySearchRef}
                              type="search"
                              enterKeyHint="search"
                              autoComplete="off"
                              value={keyDropdownQuery}
                              onChange={(e) => {
                                setKeyDropdownQuery(e.target.value);
                                setHighlightedKeyIndex(0);
                              }}
                              placeholder="Buscar nome, código, andar, setor ou slot..."
                              className="min-h-[42px] w-full rounded-xl border border-[var(--brand-primary)] bg-[#F8FAFC] pl-9 pr-9 text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none"
                            />
                            {keyDropdownQuery && (
                              <button
                                type="button"
                                onClick={() => {
                                  setKeyDropdownQuery('');
                                  mobileKeySearchRef.current?.focus();
                                }}
                                aria-label="Limpar busca"
                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            )}
                          </div>

                          {/* Quick Floor Chips + Available Filter */}
                          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                            <button
                              type="button"
                              onClick={() => setMobileOnlyAvailable((v) => !v)}
                              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                mobileOnlyAvailable
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              Só disponíveis
                            </button>
                            <button
                              type="button"
                              onClick={() => setMobileFloorFilter('ALL')}
                              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                mobileFloorFilter === 'ALL'
                                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              Todos os andares
                            </button>
                            {availableFloorChips.map((floor) => (
                              <button
                                key={floor}
                                type="button"
                                onClick={() =>
                                  setMobileFloorFilter((prev) => (prev === floor ? 'ALL' : floor))
                                }
                                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  mobileFloorFilter === floor
                                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                {floor}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Full Remaining Height Scrollable List (auto-dismiss keyboard on scroll drag) */}
                        <div
                          onTouchMove={() => {
                            if (document.activeElement === mobileKeySearchRef.current) {
                              mobileKeySearchRef.current?.blur();
                            }
                          }}
                          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y divide-y divide-slate-100 bg-white"
                        >
                          {displayedSearchKeys.length === 0 ? (
                            <div className="px-5 py-10 text-center text-xs text-slate-500 space-y-2">
                              <p>Nenhuma chave encontrada para os filtros atuais.</p>
                              {(keyDropdownQuery || mobileFloorFilter !== 'ALL' || mobileOnlyAvailable) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setKeyDropdownQuery('');
                                    setMobileFloorFilter('ALL');
                                    setMobileOnlyAvailable(false);
                                  }}
                                  className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                                >
                                  Limpar filtros
                                </button>
                              )}
                            </div>
                          ) : (
                            displayedSearchKeys.map((k) => {
                              const isSelected = k.id === selectedKeyId;
                              return (
                                <button
                                  key={k.id}
                                  type="button"
                                  onClick={() => handleSelectKeyFromCombobox(k)}
                                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-slate-100 cursor-pointer ${
                                    isSelected ? 'bg-[var(--brand-soft-tint)]' : 'bg-white'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                                      <span className="font-mono text-xs text-[var(--brand-primary)] shrink-0">
                                        {k.code}
                                      </span>
                                      {k.isCritical && <CriticalKeyBadge compact />}
                                      <span className="truncate">— {k.name}</span>
                                    </div>
                                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 tabular-nums">
                                      {k.floor} · {k.sector} · Gabinete {k.cabinet} · Slot{' '}
                                      {k.slotFormatted}
                                    </p>
                                  </div>
                                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                                    <span
                                      className={`h-2 w-2 rounded-full ${getStatusDotClass(k.status)}`}
                                    />
                                    {getStatusLabel(k.status)}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>,
                      document.body,
                    )}
                </div>
              </div>
            )}
          </section>
        )}
      </>
      ) : (
        /* Clean My Reservations View */
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={myRegFilter}
              onChange={(e) => setMyRegFilter(e.target.value)}
              placeholder="Digite sua matrícula, nome ou PIN (mín. 3 caracteres) para consultar..."
              aria-label="Consultar minhas reservas por matrícula, nome ou PIN"
              className="min-h-[46px] w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>

          {!hasValidMyRegQuery ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#0F172A]">
                Consulta protegida por matrícula ou nome
              </p>
              <p className="text-xs text-slate-500">
                Informe pelo menos 3 caracteres da sua matrícula, nome completo ou PIN no campo acima para visualizar seu comprovante e QR Code de retirada.
              </p>
            </div>
          ) : myReservationsList.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm text-slate-500">Nenhuma reserva encontrada para &quot;{myRegFilter}&quot;.</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {myReservationsList.map((res) => {
                const key = state.keys.find((k) => k.id === res.keyId);
                if (!key) return null;
                const isQrOpen = expandedQrResId === res.id;
                const floorTheme = getFloorIdentity(key.floor);

                return (
                  <div
                    key={res.id}
                    className={`group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-3.5 pt-4 space-y-2.5 transition-all duration-150 ${floorTheme.cardHoverBorder}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[3px] ${floorTheme.barBg}`}
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <KeyStatusIcon status={key.status} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <h3 className="font-display truncate text-sm font-bold text-[#0F172A]">
                              {key.name}
                            </h3>
                            {key.isCritical && <CriticalKeyBadge compact />}
                          </div>
                          <p className="truncate text-[11px] text-slate-500 font-mono tabular-nums">
                            <span className={`font-bold ${floorTheme.badgeText}`}>{key.floor}</span>
                            {' · '}
                            {key.code} · {key.cabinet}-{key.slotFormatted}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-semibold ${
                          res.status === 'Aprovada'
                            ? 'text-[var(--brand-primary)]'
                            : res.status === 'Atrasada'
                              ? 'text-[#DC2626]'
                              : 'text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {res.status}
                      </span>
                    </div>

                    <p className="truncate text-xs text-slate-600 font-mono tabular-nums">
                      {res.requester.fullName} · {res.requester.registration}
                    </p>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[11px] text-slate-400">PIN</span>
                        <span className="font-mono text-base font-bold tracking-wider text-[var(--brand-primary)] tabular-nums">
                          {res.pin}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setExpandedQrResId(isQrOpen ? null : res.id)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          {isQrOpen ? 'Ocultar' : 'QR'}
                        </button>

                        {res.status === 'Aprovada' && (
                          confirmCancelResId === res.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleCancelReservation(res)}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelResId(null)}
                                className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelResId(res.id)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-[#DC2626] hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/80 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancelar
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {isQrOpen && (
                      <div className="flex justify-center border-t border-slate-100 pt-3">
                        <QrCodeMatrix
                          value={`KEYVAULT:${res.id}:${res.pin}:${key.code}`}
                          size={132}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 30-Minute Auto-Expiration Rule Pop-Up */}
      {expirationPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expiration-popup-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2
                      id="expiration-popup-title"
                      className="font-display text-lg font-bold text-[var(--text-primary)]"
                    >
                      Regra de Expiração da Reserva
                    </h2>
                    <HelpTooltip
                      title={`Expiração Automática (${RESERVATION_AUTO_EXPIRE_MINUTES} min)`}
                      text="Você também pode cancelar antecipadamente no card 'Minhas Chaves e Reservas' informando sua matrícula."
                    />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Reserva confirmada para {expirationPopup.key.code} · {expirationPopup.key.name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpirationPopup(null)}
                aria-label="Fechar aviso"
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200 space-y-1.5">
              <p className="font-bold">
                Prazo máximo para retirada: {RESERVATION_AUTO_EXPIRE_MINUTES} minutos
              </p>
              <p>
                Reservas não retiradas após{' '}
                <strong>{RESERVATION_AUTO_EXPIRE_MINUTES} minutos</strong> do horário agendado são{' '}
                <strong>canceladas automaticamente</strong> para liberar a chave novamente no claviculário.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3.5 text-xs">
              <div>
                <span className="block text-[11px] text-[var(--text-secondary)]">PIN de Retirada</span>
                <span className="font-mono text-lg font-extrabold tracking-widest text-[var(--primary-color)] tabular-nums">
                  {expirationPopup.reservation.pin}
                </span>
              </div>
              <div className="text-right">
                <span className="block text-[11px] text-[var(--text-secondary)]">
                  Limite para Retirada
                </span>
                <span className="font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {new Date(
                    new Date(expirationPopup.reservation.pickupAt).getTime() +
                      RESERVATION_AUTO_EXPIRE_MINUTES * 60_000,
                  ).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setExpirationPopup(null)}
              className="min-h-[44px] w-full rounded-xl bg-[var(--primary-color)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
      <LgpdPolicyModal
        isOpen={lgpdModalOpen}
        onClose={() => setLgpdModalOpen(false)}
        companyName={state.companyName}
        retentionDays={state.lgpdSettings?.retentionDays}
      />
    </div>
  );
};
