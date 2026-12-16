import React, { useState } from 'react';
import { Clock, Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck, X } from 'lucide-react';
import { createStaffSession } from '../services/notificationClient';
import {
  evaluateOperatorScheduleAt,
  formatScheduleSummary,
  getOperatorEffectiveSchedule,
} from '../services/workSchedule';
import type { OperatorUser } from '../types/keyVault';

interface StaffLoginModalProps {
  isOpen: boolean;
  operators: OperatorUser[];
  onClose: () => void;
  onLoginSuccess: (user: OperatorUser) => void;
}

export const StaffLoginModal: React.FC<StaffLoginModalProps> = ({
  isOpen,
  operators,
  onClose,
  onLoginSuccess,
}) => {
  const [registration, setRegistration] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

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
    setRegistration('');
    setPin('');
    setShowPassword(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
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
        // Offline / server unavailable fallback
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
    setFailedAttempts(0);
    setLockoutUntil(0);
    setRegistration('');
    setPin('');
    onLoginSuccess(user);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-login-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-xl my-auto space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--brand-primary)]">
              <Lock className="h-4 w-4" />
              ACESSO RESTRITO DA EQUIPE
            </div>
            <h2
              id="staff-login-title"
              className="mt-1 font-display text-2xl font-bold text-[#0F172A]"
            >
              Entrar como Operador ou Administrador
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Fechar login"
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="staff-reg"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Matrícula ou E-mail
            </label>
            <input
              id="staff-reg"
              type="text"
              required
              disabled={isLockedOut || submitting}
              value={registration}
              onChange={(e) => setRegistration(e.target.value)}
              placeholder="Ex: ADM-0001 ou nome@empresa.com.br"
              className="min-h-[50px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 font-mono text-base font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="staff-pin"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Senha de Acesso
            </label>
            <div className="relative">
              <input
                id="staff-pin"
                type={showPassword ? 'text' : 'password'}
                required
                disabled={isLockedOut || submitting}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Digite sua senha"
                className="min-h-[50px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] pl-4 pr-12 font-mono text-base font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                title={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isLockedOut || submitting}
            className="min-h-[52px] w-full rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-base font-bold text-white transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
          >
            {isLockedOut
              ? `Aguarde ${lockoutRemainingSec}s...`
              : submitting
                ? 'Autenticando...'
                : 'Validar Acesso'}
          </button>
        </form>

        {/* Quick Demo Access Cards */}
        {(sampleAdmin || sampleOperator) && (
          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <p className="text-xs font-bold text-slate-500">
              Acesso Rápido para Demonstração (1 Clique):
            </p>
            <div className="grid gap-2">
              {sampleOperator && (
                <button
                  type="button"
                  onClick={() => quickLogin(sampleOperator)}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-left hover:border-[var(--brand-primary)] hover:bg-[var(--brand-soft-tint)] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <KeyRound className="h-5 w-5 shrink-0 text-[var(--brand-primary)]" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#0F172A]">
                        Operador · {sampleOperator.fullName}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {sampleOperator.registration} · Senha {sampleOperator.pin}
                      </p>
                      {sampleOperatorSchedule && sampleOperatorEval && (
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] font-medium text-slate-500">
                          <Clock className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate">
                            {formatScheduleSummary(sampleOperatorSchedule, sampleOperator.shift)}
                          </span>
                          <span
                            className={`shrink-0 font-semibold ${
                              sampleOperatorEval.status === 'on_shift'
                                ? 'text-emerald-600'
                                : sampleOperatorEval.status === 'on_break'
                                  ? 'text-amber-600'
                                  : 'text-slate-500'
                            }`}
                          >
                            · {sampleOperatorEval.statusLabel}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="ml-2 shrink-0 text-xs font-bold text-[var(--brand-primary)]">Entrar</span>
                </button>
              )}

              {sampleAdmin && (
                <button
                  type="button"
                  onClick={() => quickLogin(sampleAdmin)}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-left hover:border-[var(--brand-primary)] hover:bg-[var(--brand-soft-tint)] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--brand-primary)]" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#0F172A]">
                        Administrador · {sampleAdmin.fullName}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {sampleAdmin.registration} · Senha {sampleAdmin.pin} (Acesso Total)
                      </p>
                    </div>
                  </div>
                  <span className="ml-2 shrink-0 text-xs font-bold text-[var(--brand-primary)]">Entrar</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <UserCheck className="h-4 w-4 shrink-0" />
          <span>Solicitantes não precisam de login para agendar chaves.</span>
        </div>
      </div>
    </div>
  );
};
