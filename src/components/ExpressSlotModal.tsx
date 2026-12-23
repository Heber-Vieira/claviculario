import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  KeyRound,
  Lightbulb,
  Lock,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  UserCheck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { formatBrazilianPhone } from '../services/fieldValidation';
import { getFloorIdentity } from '../services/floorIdentity';
import {
  DEFAULT_RESERVATION_FORM_CONFIG,
  DEFAULT_TECHNICIANS,
  keyVaultEngine,
} from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import type {
  OperatorUser,
  ReservationFormConfig,
  TechnicianProfile,
  VaultKey,
} from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';

export interface QuickTechProfile {
  id: string;
  fullName: string;
  registration: string;
  department: string;
  roleLabel: string;
  email: string;
  phone: string;
}

export const INTERNAL_TECH_ROSTER: QuickTechProfile[] = [
  {
    id: 'tech-elec',
    fullName: 'Marcos Vinícius Lima',
    registration: 'TEC-3104',
    department: 'Manutenção Elétrica',
    roleLabel: 'Técnico',
    email: 'marcos.lima@empresa.com.br',
    phone: '(31) 99104-3104',
  },
  {
    id: 'tech-hvac',
    fullName: 'Renato Oliveira Costa',
    registration: 'TEC-3118',
    department: 'Manutenção Predial / HVAC',
    roleLabel: 'Técnico',
    email: 'renato.costa@empresa.com.br',
    phone: '(31) 99118-3118',
  },
  {
    id: 'tech-infra',
    fullName: 'Juliana Ferreira Alves',
    registration: 'TEC-3142',
    department: 'TI & Infraestrutura',
    roleLabel: 'Técnica',
    email: 'juliana.alves@empresa.com.br',
    phone: '(31) 99142-3142',
  },
];

export function buildTechnicianQuickList(
  operators: OperatorUser[],
  technicians?: TechnicianProfile[],
): QuickTechProfile[] {
  const seenRegs = new Set<string>();
  const combined: QuickTechProfile[] = [];

  const techList = technicians ?? DEFAULT_TECHNICIANS;
  for (const tech of techList) {
    if (!tech.active) continue;
    const reg = tech.registration.toUpperCase();
    if (seenRegs.has(reg)) continue;
    seenRegs.add(reg);
    combined.push({
      id: tech.id,
      fullName: tech.fullName,
      registration: reg,
      department: tech.roleTitle,
      roleLabel: tech.roleTitle,
      email: `${reg.toLowerCase()}@claviculario.local`,
      phone: '(31) 3100-1042',
    });
  }

  for (const op of operators) {
    if (!op.active) continue;
    const reg = op.registration.toUpperCase();
    if (seenRegs.has(reg)) continue;
    seenRegs.add(reg);
    combined.push({
      id: op.id,
      fullName: op.fullName,
      registration: reg,
      department:
        op.roleTitle?.trim() ||
        (op.role === 'Administrador' ? 'Gestão / Portaria' : 'Equipe Interna / Portaria'),
      roleLabel: op.roleTitle?.trim() || op.role,
      email: op.email,
      phone: '(31) 3100-1042',
    });
  }

  return combined;
}

interface ExpressSlotModalProps {
  isOpen: boolean;
  keyItem: VaultKey | null;
  operators: OperatorUser[];
  technicians?: TechnicianProfile[];
  reservationFormConfig?: ReservationFormConfig;
  operatorLabel: string;
  onClose: () => void;
  onExpressSuccess: (message: string, key: VaultKey) => void;
  onStandardBookingSuccess?: (message: string, key: VaultKey) => void;
  onOpenQr?: (key: VaultKey) => void;
  onReportLoss?: (key: VaultKey) => void;
  onSpareActionSuccess?: (message: string) => void;
}

const DURATION_OPTIONS = [
  { minutes: 120, label: '2h' },
  { minutes: 240, label: '4h' },
  { minutes: 480, label: '8h (Turno)' },
];

export const ExpressSlotModal: React.FC<ExpressSlotModalProps> = ({
  isOpen,
  keyItem,
  operators,
  technicians,
  reservationFormConfig,
  operatorLabel,
  onClose,
  onExpressSuccess,
  onStandardBookingSuccess,
  onOpenQr,
  onReportLoss,
  onSpareActionSuccess,
}) => {
  const [activeTab, setActiveTab] = useState<'express' | 'standard'>('express');
  const [selectedTechId, setSelectedTechId] = useState<string>('');
  const [badgeScanInput, setBadgeScanInput] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(240);
  const [justification, setJustification] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Standard reservation tab state
  const [stdName, setStdName] = useState('');
  const [stdReg, setStdReg] = useState('');
  const [stdDept, setStdDept] = useState('');
  const [stdEmail, setStdEmail] = useState('');
  const [stdPhone, setStdPhone] = useState('');
  const [stdDuration, setStdDuration] = useState(120);
  const [stdSuccessPin, setStdSuccessPin] = useState<string | null>(null);

  const badgeInputRef = useRef<HTMLInputElement | null>(null);

  const quickList = useMemo(() => {
    const allPeople = buildTechnicianQuickList(operators, technicians);
    if (!keyItem?.isCritical || !keyItem.restrictedAccessMode || keyItem.restrictedAccessMode === 'all') {
      return allPeople;
    }

    if (keyItem.restrictedAccessMode === 'technicians_only') {
      return buildTechnicianQuickList([], technicians);
    }

    const normText = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

    const authorized = keyItem.authorizedPeople ?? [];
    return authorized.map((person) => {
      const pName = normText(person.fullName);
      const pReg = (person.registration ?? '').trim().toUpperCase();
      const matched = allPeople.find(
        (candidate) =>
          (pReg && candidate.registration.toUpperCase() === pReg) ||
          (pName && normText(candidate.fullName) === pName),
      );
      if (matched) return matched;
      return {
        id: person.id,
        fullName: person.fullName,
        registration: pReg || 'AUTORIZADO',
        department: person.roleTitle?.trim() || 'Autorizado para retirada',
        roleLabel: person.roleTitle?.trim() || 'Autorizado',
        email: '',
        phone: '',
      };
    });
  }, [operators, technicians, keyItem]);

  useEffect(() => {
    if (isOpen && keyItem) {
      setActiveTab('express');
      setSelectedTechId(quickList[0]?.id ?? '');
      setBadgeScanInput('');
      setDurationMinutes(240);
      setJustification('');
      setErrorMsg(null);
      setStdSuccessPin(null);
      setStdName('');
      setStdReg('');
      setStdDept('');
      setStdEmail('');
      setStdPhone('');
      setStdDuration(120);
    }
  }, [isOpen, keyItem, quickList]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const selectedTech = useMemo(
    () => quickList.find((t) => t.id === selectedTechId) ?? null,
    [quickList, selectedTechId],
  );

  if (!isOpen || !keyItem) return null;

  const floorTheme = getFloorIdentity(keyItem.floor);

  const handleBadgeInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const raw = badgeScanInput.trim();
    if (!raw) return;

    const upper = raw.toUpperCase();
    // Parse possible badge QR format like BADGE:TEC-3104 or direct matrícula/name
    const cleanedToken = upper.replace(/^BADGE:|^CRACHA:|^KEYVAULT:/i, '').trim();
    const match = quickList.find(
      (t) =>
        t.registration.toUpperCase() === cleanedToken ||
        t.fullName.toUpperCase().includes(cleanedToken),
    );
    if (match) {
      setSelectedTechId(match.id);
      setBadgeScanInput('');
      setErrorMsg(null);
      soundAlert.playSuccessChime();
    } else {
      setErrorMsg(null);
    }
  };

  const handleConfirmExpress = () => {
    setErrorMsg(null);
    const rawBadge = badgeScanInput.trim();

    let techName = selectedTech?.fullName ?? '';
    let techReg = selectedTech?.registration ?? '';
    let techDept = selectedTech?.department ?? 'Manutenção / Equipe Técnica';
    let techEmail = selectedTech?.email ?? 'manutencao@empresa.com.br';
    let techPhone = selectedTech?.phone ?? '(31) 3100-1042';

    if (rawBadge) {
      const cleaned = rawBadge.replace(/^BADGE:|^CRACHA:/i, '').trim();
      const matched = quickList.find(
        (t) =>
          t.registration.toUpperCase() === cleaned.toUpperCase() ||
          t.fullName.toUpperCase() === cleaned.toUpperCase(),
      );
      if (matched) {
        techName = matched.fullName;
        techReg = matched.registration;
        techDept = matched.department;
        techEmail = matched.email;
        techPhone = matched.phone;
      } else {
        // Support scanned/typed ad-hoc badge like "TEC-4010" or "Carlos Silva - TEC-4010"
        const parts = cleaned.split(/[-|·]/).map((s) => s.trim()).filter(Boolean);
        if (parts.length >= 2) {
          techName = parts[0];
          techReg = parts[1].toUpperCase();
        } else {
          techName = `Técnico Crachá ${cleaned.toUpperCase()}`;
          techReg = cleaned.toUpperCase();
        }
        techDept = 'Manutenção / Equipe Técnica';
      }
    }

    const res = keyVaultEngine.expressMaintenanceCheckout({
      keyId: keyItem.id,
      technicianName: techName,
      technicianRegistration: techReg,
      technicianDepartment: techDept,
      technicianEmail: techEmail,
      technicianPhone: techPhone,
      operatorName: operatorLabel,
      durationMinutes,
      justification,
    });

    if (!res.ok || !res.key) {
      setErrorMsg(res.message);
      return;
    }

    soundAlert.playSuccessChime();
    onExpressSuccess(res.message, res.key);
    onClose();
  };

  const formConfig =
    reservationFormConfig ??
    keyVaultEngine.getState().reservationFormConfig ??
    DEFAULT_RESERVATION_FORM_CONFIG;

  const handleConfirmStandardBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const now = new Date();
    const due = new Date(now.getTime() + stdDuration * 60_000);

    const res = keyVaultEngine.requestReservation({
      keyId: keyItem.id,
      requester: {
        fullName: stdName,
        registration: formConfig.showRegistration ? stdReg : '',
        department: formConfig.showDepartment ? stdDept : '',
        email: formConfig.showTeams ? stdEmail : '',
        phone: formConfig.showPhone ? stdPhone : '',
      },
      pickupAt: now.toISOString(),
      dueAt: due.toISOString(),
    });

    if (!res.approved || !res.reservation || !res.key) {
      setErrorMsg(res.reason ?? 'Não foi possível criar a reserva padrão.');
      return;
    }

    soundAlert.playSuccessChime();
    setStdSuccessPin(res.reservation.pin);
    onStandardBookingSuccess?.(
      `Reserva padrão criada para ${keyItem.code} · PIN ${res.reservation.pin}.`,
      res.key,
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="express-slot-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
              <span className="inline-flex items-center gap-1 text-[var(--primary-color)] font-bold">
                <Lightbulb className="h-3.5 w-3.5" />
                Gab. {keyItem.cabinet} · Slot {keyItem.slotFormatted}
              </span>
              <span>·</span>
              <span className={`font-bold ${floorTheme.badgeText}`}>{keyItem.floor}</span>
              <span>·</span>
              <span>Livre no Claviculário</span>
              {keyItem.hasSpareKey && (
                <>
                  <span>·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-bold ${
                      keyItem.spareKeyStatus === 'Em Uso (Emergência)'
                        ? 'text-orange-600 dark:text-orange-400'
                        : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    <Lock className="h-3 w-3" />
                    {keyItem.spareKeyStatus === 'Em Uso (Emergência)'
                      ? 'Reserva em Uso'
                      : `Reserva: ${keyItem.spareVaultLocation || 'Cofre'}`}
                  </span>
                </>
              )}
            </div>
            <h2
              id="express-slot-modal-title"
              className="flex flex-wrap items-center gap-2 font-display text-base sm:text-lg font-bold text-[var(--text-primary)]"
            >
              <span className="font-mono">{keyItem.code}</span>
              <span>— {keyItem.name}</span>
              {keyItem.isCritical && <CriticalKeyBadge />}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onReportLoss && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReportLoss(keyItem);
                }}
                title="Registrar Perda / Substituição"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-red-300 hover:text-[#DC2626] cursor-pointer"
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Perda</span>
              </button>
            )}
            {onOpenQr && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenQr(keyItem);
                }}
                title="Gerar Etiqueta QR Code"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">QR</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela de retirada"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {keyItem.hasSpareKey && keyItem.spareKeyStatus === 'Em Uso (Emergência)' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-200 bg-orange-50/85 px-5 py-2 text-xs dark:border-orange-900/60 dark:bg-orange-950/35">
            <span className="font-semibold text-orange-900 dark:text-orange-200">
              Cópia reserva em uso emergencial por{' '}
              <strong>{keyItem.spareHolderName || 'Responsável'}</strong> (
              {keyItem.spareVaultLocation || 'Cofre'}).
            </span>
            <button
              type="button"
              onClick={() => {
                const res = keyVaultEngine.returnSpareKeyToVault(keyItem.id, operatorLabel);
                if (res.ok) {
                  soundAlert.playSuccessChime();
                  onSpareActionSuccess?.(res.message);
                } else {
                  setErrorMsg(res.message);
                }
              }}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-orange-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Devolver ao Cofre
            </button>
          </div>
        )}

        {/* 2-Tab Switcher */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-app)] px-5 py-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('express');
                setErrorMsg(null);
              }}
              style={activeTab === 'express' ? { backgroundColor: 'var(--primary-color)' } : undefined}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'express'
                  ? 'text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Wrench className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Retirada Rápida (Equipe Interna)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('standard');
                setErrorMsg(null);
              }}
              style={activeTab === 'standard' ? { backgroundColor: 'var(--primary-color)' } : undefined}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'standard'
                  ? 'text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Reserva Padrão</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {keyItem.bundleKeys && keyItem.bundleKeys.length > 0 && (
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-2.5 text-xs space-y-1.5 dark:border-indigo-800/70 dark:bg-indigo-950/30">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-indigo-900 dark:text-indigo-200">
                  <KeyRound className="h-3.5 w-3.5" />
                  Molho com {keyItem.bundleKeys.length}{' '}
                  {keyItem.bundleKeys.length === 1 ? 'chave' : 'chaves'} na mesma argola
                </span>
                <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                  Saem juntas
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {keyItem.bundleKeys.map((sub) => (
                  <span
                    key={sub}
                    className="rounded border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-900 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-100"
                  >
                    {sub}
                  </span>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'express' ? (
            <>
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300">
                  <Zap className="h-3.5 w-3.5 shrink-0" />
                  Retirada Expressa (1 Clique) · Sem reserva prévia ou PIN
                </span>
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3 shrink-0" />
                  {DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.minutes}
                      type="button"
                      onClick={() => setDurationMinutes(opt.minutes)}
                      className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                        durationMinutes === opt.minutes
                          ? 'bg-indigo-600 text-white'
                          : 'bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Badge / QR Reader Input */}
              <div className="relative">
                <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-600 dark:text-indigo-400" />
                <input
                  ref={badgeInputRef}
                  type="text"
                  value={badgeScanInput}
                  onChange={(e) => setBadgeScanInput(e.target.value)}
                  onKeyDown={handleBadgeInputKeyDown}
                  placeholder="Ler QR / crachá do técnico ou digitar matrícula (ex: TEC-3104)..."
                  aria-label="Ler QR ou crachá do técnico"
                  className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-9 pr-3 font-mono text-xs text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
                />
              </div>

              {/* 1-Click Quick-Select Roster (Compact & Minimalist) */}
              <div className="space-y-1">
                <span className="block text-[10px] font-bold tracking-wide uppercase text-[var(--text-secondary)]">
                  {keyItem.isCritical && keyItem.restrictedAccessMode === 'authorized_list'
                    ? `Acesso Restrito — Liberados para Retirada (${quickList.length})`
                    : keyItem.isCritical && keyItem.restrictedAccessMode === 'technicians_only'
                      ? `Acesso Restrito — Somente Técnicos (${quickList.length})`
                      : `Seleção Rápida — Técnicos e Operadores (${quickList.length})`}
                </span>
                {quickList.length === 0 ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Nenhuma pessoa autorizada cadastrada para retirar esta chave restrita.
                  </p>
                ) : (
                <div className="grid max-h-[136px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-3">
                  {quickList.map((tech) => {
                    const isSelected = selectedTechId === tech.id && !badgeScanInput.trim();
                    return (
                      <button
                        key={tech.id}
                        type="button"
                        onClick={() => {
                          setSelectedTechId(tech.id);
                          setBadgeScanInput('');
                          setErrorMsg(null);
                        }}
                        title={`${tech.fullName} · ${tech.registration} · ${tech.department}`}
                        className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--primary-color)] bg-[var(--brand-soft-tint)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[var(--primary-color)]/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold leading-tight text-[var(--text-primary)]">
                            {tech.fullName}
                          </p>
                          <p className="truncate text-[10px] leading-tight text-[var(--text-secondary)]">
                            <span className="font-mono font-semibold text-[var(--primary-color)] tabular-nums">
                              {tech.registration}
                            </span>{' '}
                            · {tech.department}
                          </p>
                        </div>
                        {isSelected && (
                          <UserCheck className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
                )}
              </div>

              {/* Optional / Required Justification */}
              <div className="space-y-1">
                <label
                  htmlFor="express-justification"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
                >
                  {keyItem.isCritical &&
                  (!keyItem.restrictedAccessMode || keyItem.restrictedAccessMode === 'all') ? (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                      <span>
                        Motivo / Ordem de Serviço{' '}
                        <span className="text-red-600 dark:text-red-400">* (Chave Restrita)</span>
                      </span>
                    </>
                  ) : (
                    <span>Motivo / Ordem de Serviço (opcional)</span>
                  )}
                </label>
                <input
                  id="express-justification"
                  type="text"
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Ex: Manutenção preventiva quadro elétrico · OS #4821"
                  className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
                />
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmExpress}
                  style={{ backgroundColor: 'var(--primary-color)' }}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl px-5 py-2 text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <KeyRound className="h-4 w-4 shrink-0" />
                  Confirmar Retirada Agora
                </button>
              </div>
            </>
          ) : stdSuccessPin ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--primary-color)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Reserva Padrão Criada
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  A chave <strong>{keyItem.code}</strong> está reservada. O solicitante deve apresentar o <strong>crachá</strong> no claviculário para retirada.
                </p>
              </div>
              <div className="inline-flex flex-col items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-5 py-2.5">
                <span className="text-[10px] text-[var(--text-secondary)]">PIN opcional de conferência</span>
                <span className="font-mono text-lg font-bold tracking-widest text-[var(--text-primary)] tabular-nums">
                  {stdSuccessPin}
                </span>
              </div>
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  style={{ backgroundColor: 'var(--primary-color)' }}
                  className="min-h-[40px] rounded-xl px-5 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                >
                  Concluir
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirmStandardBooking} className="space-y-3">
              {/* Row 1: Nome Completo + Teams */}
              <div className={`grid gap-3 ${formConfig.showTeams ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={stdName}
                    onChange={(e) => setStdName(e.target.value)}
                    placeholder="Nome e sobrenome"
                    className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                  />
                </div>
                {formConfig.showTeams && (
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Teams *
                    </label>
                    <input
                      type="text"
                      required
                      value={stdEmail}
                      onChange={(e) => setStdEmail(e.target.value)}
                      placeholder="@nome.sobrenome ou nome@empresa.com.br"
                      className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Row 2: Telefone + Área/Departamento */}
              {(formConfig.showPhone || formConfig.showDepartment) && (
                <div
                  className={`grid gap-3 ${
                    formConfig.showPhone && formConfig.showDepartment
                      ? 'sm:grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {formConfig.showPhone && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Telefone *
                      </label>
                      <input
                        type="tel"
                        required
                        value={stdPhone}
                        onChange={(e) => setStdPhone(formatBrazilianPhone(e.target.value))}
                        placeholder="(31) 99815-4420"
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>
                  )}
                  {formConfig.showDepartment && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Área/Departamento *
                      </label>
                      <input
                        type="text"
                        required
                        value={stdDept}
                        onChange={(e) => setStdDept(e.target.value)}
                        placeholder="Ex: Operações, Engenharia"
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Row 3: Matrícula + Duração */}
              <div
                className={`grid gap-3 ${
                  formConfig.showRegistration ? 'sm:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {formConfig.showRegistration && (
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Matrícula *
                    </label>
                    <input
                      type="text"
                      required
                      value={stdReg}
                      onChange={(e) => setStdReg(e.target.value.toUpperCase())}
                      placeholder="Ex: MAT-84512"
                      className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Duração (horas)
                  </label>
                  <select
                    value={stdDuration}
                    onChange={(e) => setStdDuration(Number(e.target.value))}
                    className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none cursor-pointer"
                  >
                    <option value={120}>2 horas</option>
                    <option value={180}>3 horas</option>
                    <option value={240}>4 horas</option>
                    <option value={360}>6 horas</option>
                    <option value={480}>8 horas</option>
                    <option value={540}>9 horas</option>
                  </select>
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                  Gerar Reserva com PIN
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
