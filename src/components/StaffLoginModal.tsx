import React, { useState } from 'react';
import {
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { createStaffSession } from '../services/notificationClient';
import { useSmartLogo } from '../services/smartLogo';
import {
  evaluateOperatorScheduleAt,
  formatScheduleSummary,
  getOperatorEffectiveSchedule,
} from '../services/workSchedule';
import type { OperatorUser } from '../types/keyVault';

interface StaffLoginModalProps {
  isOpen: boolean;
  mode?: 'page' | 'modal';
  operators: OperatorUser[];
  companyName?: string;
  companyLogo?: string | null;
  showCompanyName?: boolean;
  onClose: () => void;
  onLoginSuccess: (user: OperatorUser) => void;
  onOpenRequesterPortal?: () => void;
  onOpenLgpdPolicy?: () => void;
  onOpenHelpCenter?: () => void;
}

export const StaffLoginModal: React.FC<StaffLoginModalProps> = ({
  isOpen,
  mode = 'modal',
  operators,
  companyName,
  companyLogo,
  showCompanyName,
  onClose,
  onLoginSuccess,
  onOpenRequesterPortal,
  onOpenLgpdPolicy,
  onOpenHelpCenter,
}) => {
  const [registration, setRegistration] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoAccess, setShowDemoAccess] = useState(false);
  const smartLogo = useSmartLogo(companyLogo);

  React.useEffect(() => {
    if (!isOpen || lockoutUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= lockoutUntil) {
        setLockoutUntil(0);
        setFailedAttempts(0);
        setError(null);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [isOpen, lockoutUntil]);

  if (!isOpen) return null;

  const lockoutRemainingSec = Math.max(0, Math.ceil((lockoutUntil - nowMs) / 1000));
  const isLockedOut = lockoutRemainingSec > 0;

  const activeStaff = operators.filter((o) => o.active);
  const sampleAdmin = activeStaff.find((o) => o.role === 'Administrador');
  const sampleOperator = activeStaff.find((o) => o.role === 'Operador');

  const sampleOperatorSchedule = sampleOperator
    ? getOperatorEffectiveSchedule(sampleOperator)
    : null;
  const sampleOperatorEval =
    sampleOperator && sampleOperatorSchedule
      ? evaluateOperatorScheduleAt(sampleOperatorSchedule, sampleOperator.shift)
      : null;

  const displayBrandName =
    showCompanyName && companyName?.trim() ? companyName.trim() : 'ClaviTech';

  const getScheduleBlockMessage = (user: OperatorUser): string | null => {
    if (user.role !== 'Operador') return null;
    const schedule = getOperatorEffectiveSchedule(user);
    const evalResult = evaluateOperatorScheduleAt(schedule, user.shift);
    if (evalResult.canAccess) return null;

    const summary = formatScheduleSummary(schedule, user.shift);
    const nextText = evalResult.nextShiftLabel
      ? ` Próximo turno previsto: ${evalResult.nextShiftLabel}.`
      : '';
    return `Acesso restrito fora do horário da escala (${summary}). Situação atual: ${evalResult.statusLabel}.${nextText}`;
  };

  const handleCloseModal = () => {
    setError(null);
    setInfoNotice(null);
    setRegistration('');
    setPin('');
    setShowPassword(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setInfoNotice(null);
    if (isLockedOut) {
      setError(`Muitas tentativas inválidas. Aguarde ${lockoutRemainingSec}s para tentar novamente.`);
      return;
    }

    const rawIdentifier = registration.trim();
    const normReg = rawIdentifier.toUpperCase();
    const normEmail = rawIdentifier.toLowerCase();
    const normPin = pin.trim();

    setSubmitting(true);
    let matched: OperatorUser | undefined;
    try {
      const serverSession = await createStaffSession(rawIdentifier, normPin);
      if (serverSession.ok && serverSession.user) {
        matched =
          operators.find((o) => o.id === serverSession.user!.id) ?? serverSession.user;
      } else if (serverSession.statusCode === 401 || serverSession.statusCode === 403) {
        matched = undefined;
      } else {
        matched = operators.find(
          (o) =>
            (o.registration.toUpperCase() === normReg ||
              o.email.trim().toLowerCase() === normEmail) &&
            o.pin === normPin,
        );
      }
    } finally {
      setSubmitting(false);
    }

    if (!matched) {
      const nextFailures = failedAttempts + 1;
      setFailedAttempts(nextFailures);
      if (nextFailures >= 5) {
        const until = Date.now() + 30_000;
        setLockoutUntil(until);
        setNowMs(Date.now());
        setError('Limite de 5 tentativas excedido. Acesso bloqueado temporariamente por 30 segundos.');
      } else {
        setError(
          `Matrícula/e-mail ou senha inválidos. Restam ${5 - nextFailures} tentativa(s) antes do bloqueio temporário.`,
        );
      }
      return;
    }

    if (!matched.active) {
      setError('Este cadastro está inativo. Solicite liberação a um Administrador.');
      return;
    }

    const scheduleBlockReason = getScheduleBlockMessage(matched);
    if (scheduleBlockReason) {
      setError(scheduleBlockReason);
      return;
    }

    setError(null);
    setInfoNotice(null);
    setFailedAttempts(0);
    setLockoutUntil(0);
    setRegistration('');
    setPin('');
    onLoginSuccess(matched);
  };

  const quickLogin = (user: OperatorUser) => {
    const scheduleBlockReason = getScheduleBlockMessage(user);
    if (scheduleBlockReason) {
      setError(scheduleBlockReason);
      return;
    }
    setError(null);
    setInfoNotice(null);
    setFailedAttempts(0);
    setLockoutUntil(0);
    setRegistration('');
    setPin('');
    onLoginSuccess(user);
  };

  const wrapperClass =
    mode === 'page'
      ? 'relative min-h-[100dvh] w-full flex items-center justify-center bg-[#EEF2F6] dark:bg-[#090D16] p-4 sm:p-6 overflow-y-auto'
      : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 sm:p-6 overflow-y-auto';

  return (
    <div
      className={wrapperClass}
      style={
        mode === 'page'
          ? {
              backgroundImage:
                'radial-gradient(circle at 15% 20%, color-mix(in srgb, var(--brand-primary) 12%, transparent), transparent 45%), radial-gradient(circle at 85% 80%, color-mix(in srgb, var(--brand-hover) 10%, transparent), transparent 45%)',
            }
          : undefined
      }
      role={mode === 'modal' ? 'dialog' : 'main'}
      aria-modal={mode === 'modal' ? true : undefined}
      aria-labelledby="staff-login-title"
    >
      <div className="relative w-full max-w-[960px] overflow-hidden rounded-[26px] border border-slate-200/90 bg-white shadow-[0_24px_65px_-16px_rgba(15,23,42,0.22)] dark:border-slate-800 dark:bg-[#111827] grid lg:grid-cols-[44%_56%] my-auto">
        {/* Left Brand Showcase Panel */}
        <div
          className="relative flex flex-col justify-between gap-8 p-7 sm:p-9 text-white overflow-hidden"
          style={{
            background:
              'linear-gradient(155deg, #0F172A 0%, color-mix(in srgb, var(--brand-primary) 82%, #0F172A) 55%, var(--brand-hover) 100%)',
          }}
        >
          {/* Subtle decorative light orbs */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-white/10 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-black/20 blur-2xl"
          />

          <div className="relative space-y-6">
            {/* Brand Identity */}
            <div className="flex flex-wrap items-center gap-4">
              {smartLogo ? (
                <div
                  className={`flex h-16 sm:h-[72px] min-w-[72px] max-w-[230px] items-center justify-center rounded-2xl border px-3.5 py-2 backdrop-blur-md shadow-lg transition-all ${
                    smartLogo.isDarkLogo
                      ? 'border-white/25 bg-white/15'
                      : 'border-white/20 bg-white/10'
                  }`}
                  style={
                    smartLogo.isDarkLogo
                      ? {
                          backgroundImage:
                            'radial-gradient(circle at center, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.08) 72%, transparent 100%)',
                        }
                      : undefined
                  }
                >
                  <img
                    src={smartLogo.src}
                    alt={displayBrandName}
                    className={`max-h-full max-w-full object-contain ${
                      smartLogo.isDarkLogo
                        ? 'drop-shadow-[0_1px_8px_rgba(255,255,255,0.45)]'
                        : 'drop-shadow-[0_2px_8px_rgba(15,23,42,0.28)]'
                    }`}
                  />
                </div>
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xs shadow-sm">
                  <KeyRound className="h-7 w-7 text-white" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-bold tracking-tight text-white">
                  {displayBrandName}
                </p>
                <p className="text-xs font-medium text-white/75">Gestão de Claviculário</p>
              </div>
            </div>

            {/* Access Pill */}
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 px-3 py-1 text-[10px] font-bold tracking-widest uppercase text-white/95 backdrop-blur-xs">
                PORTAL DE ACESSO
              </span>
            </div>

            {/* Hero Copy */}
            <div className="space-y-3">
              <h1 className="font-display text-2xl sm:text-[28px] font-extrabold leading-tight tracking-tight text-white">
                Gestão Inteligente de{' '}
                <span className="block text-emerald-200">Chaves &amp; Acessos</span>
              </h1>
              <p className="text-sm leading-relaxed text-white/80">
                Centralize a retirada e devolução de chaves, monitore prazos em tempo real e garanta controle total com rastreabilidade corporativa.
              </p>
            </div>
          </div>

          {/* Bottom Security Card */}
          <div className="relative rounded-2xl border border-white/18 bg-white/10 p-4 backdrop-blur-xs">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/20">
                <ShieldCheck className="h-4 w-4 text-emerald-200" />
              </div>
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold tracking-wider uppercase text-white">
                  SEGURANÇA NÍVEL CORPORATIVO
                </p>
                <p className="text-xs leading-relaxed text-white/75">
                  Sessão assinada, trilha de auditoria completa e conformidade com a LGPD.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="relative flex flex-col justify-between p-7 sm:p-10 bg-white dark:bg-[#111827]">
          {mode === 'modal' && (
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Fechar login"
              className="absolute right-5 top-5 rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}

          <div className="space-y-6">
            <div>
              <h2
                id="staff-login-title"
                className="font-display text-2xl sm:text-[28px] font-extrabold tracking-tight"
                style={{ color: 'var(--brand-primary)' }}
              >
                Bem-vindo de volta!
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Insira suas credenciais corporativas para acessar o painel de controle.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="staff-reg"
                  className="mb-1.5 block text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400"
                >
                  Matrícula ou E-mail Corporativo
                </label>
                <div className="relative flex items-center">
                  <Mail className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="staff-reg"
                    type="text"
                    required
                    disabled={isLockedOut || submitting}
                    value={registration}
                    onChange={(e) => setRegistration(e.target.value)}
                    placeholder="Ex: ADM-0001 ou nome@empresa.com.br"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200/80 bg-[#F1F5F9] pl-10 pr-4 text-sm font-medium text-[#0F172A] placeholder:text-slate-400 transition-colors focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white dark:focus:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="staff-pin"
                    className="block text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400"
                  >
                    Senha de Acesso
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setInfoNotice(
                        'Para redefinir sua senha, solicite ao Administrador do Claviculário no painel de Operadores e Escalas.',
                      );
                    }}
                    className="text-xs font-semibold hover:underline cursor-pointer"
                    style={{ color: 'var(--brand-primary)' }}
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="staff-pin"
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={isLockedOut || submitting}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Digite sua senha"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200/80 bg-[#F1F5F9] pl-10 pr-11 font-mono text-sm font-semibold text-[#0F172A] placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 transition-colors focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white dark:focus:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                    title={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                    className="absolute right-2 rounded-lg p-2 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  {error}
                </p>
              )}

              {infoNotice && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  {infoNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={isLockedOut || submitting}
                className="min-h-[50px] w-full rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-bold tracking-wide text-white shadow-md transition-all hover:bg-[var(--brand-primary)] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {isLockedOut
                    ? `AGUARDE ${lockoutRemainingSec}s...`
                    : submitting
                      ? 'AUTENTICANDO...'
                      : 'ENTRAR NO SISTEMA'}
                </span>
                {!isLockedOut && !submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            {/* Discreet Demo Quick Access Toggle */}
            {(sampleAdmin || sampleOperator) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowDemoAccess((prev) => !prev)}
                  className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                >
                  {showDemoAccess
                    ? 'Ocultar acesso rápido de demonstração'
                    : 'Acesso rápido de demonstração (1 clique)'}
                </button>

                {showDemoAccess && (
                  <div className="mt-2.5 grid gap-2">
                    {sampleOperator && (
                      <button
                        type="button"
                        onClick={() => quickLogin(sampleOperator)}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[var(--brand-primary)] hover:bg-[var(--brand-soft-tint)] dark:border-slate-700 dark:bg-slate-800/60 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <KeyRound className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#0F172A] dark:text-white">
                              Operador · {sampleOperator.fullName}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {sampleOperator.registration} · Senha {sampleOperator.pin}
                            </p>
                            {sampleOperatorSchedule && sampleOperatorEval && (
                              <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-medium text-slate-500">
                                <Clock className="h-3 w-3 shrink-0 text-slate-400" />
                                <span className="truncate">
                                  {formatScheduleSummary(
                                    sampleOperatorSchedule,
                                    sampleOperator.shift,
                                  )}
                                </span>
                                <span className="shrink-0 font-semibold">
                                  · {sampleOperatorEval.statusLabel}
                                </span>
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="ml-2 shrink-0 text-xs font-bold text-[var(--brand-primary)]">
                          Entrar
                        </span>
                      </button>
                    )}

                    {sampleAdmin && (
                      <button
                        type="button"
                        onClick={() => quickLogin(sampleAdmin)}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[var(--brand-primary)] hover:bg-[var(--brand-soft-tint)] dark:border-slate-700 dark:bg-slate-800/60 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#0F172A] dark:text-white">
                              Administrador · {sampleAdmin.fullName}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {sampleAdmin.registration} · Senha {sampleAdmin.pin}
                            </p>
                          </div>
                        </div>
                        <span className="ml-2 shrink-0 text-xs font-bold text-[var(--brand-primary)]">
                          Entrar
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Governance & Requester Portal Link */}
          <div className="mt-7 border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
              <button
                type="button"
                onClick={onOpenLgpdPolicy}
                className="text-left hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
              >
                Protegido por sessão assinada e LGPD
              </button>
              <div className="flex items-center gap-2 shrink-0">
                {onOpenHelpCenter && (
                  <button
                    type="button"
                    onClick={onOpenHelpCenter}
                    title="Central de Ajuda"
                    aria-label="Central de Ajuda"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F172A] dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                )}
                {onOpenLgpdPolicy && (
                  <button
                    type="button"
                    onClick={onOpenLgpdPolicy}
                    title="Política de Privacidade (LGPD)"
                    aria-label="Política de Privacidade (LGPD)"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F172A] dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {onOpenRequesterPortal && (
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2 pt-1 text-xs text-slate-500">
                <span>Precisa apenas agendar ou retirar uma chave?</span>
                <button
                  type="button"
                  onClick={onOpenRequesterPortal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-soft)] px-2.5 py-1 font-bold text-[var(--brand-primary)] transition-colors hover:bg-[var(--brand-primary)] hover:text-white cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>Portal do Solicitante</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
