import React, { useEffect, useState } from 'react';
import { CalendarClock, X } from 'lucide-react';
import { keyVaultEngine } from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import {
  evaluateOperatorScheduleAt,
  getOperatorEffectiveSchedule,
  validateWorkSchedule,
} from '../services/workSchedule';
import type { OperatorUser, OperatorWorkSchedule } from '../types/keyVault';
import { WorkScheduleEditor } from './WorkScheduleEditor';

interface OperatorScheduleModalProps {
  isOpen: boolean;
  operator: OperatorUser | null;
  bulkOperators?: OperatorUser[];
  adminLabel: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export const OperatorScheduleModal: React.FC<OperatorScheduleModalProps> = ({
  isOpen,
  operator,
  bulkOperators = [],
  adminLabel,
  onClose,
  onSaved,
}) => {
  const isBulkMode = !operator && bulkOperators.length > 0;
  const [schedule, setSchedule] = useState<OperatorWorkSchedule>(() =>
    operator
      ? getOperatorEffectiveSchedule(operator)
      : bulkOperators[0]
        ? getOperatorEffectiveSchedule(bulkOperators[0])
        : getOperatorEffectiveSchedule({
            id: 'tmp',
            fullName: 'Operador',
            registration: 'OP-000',
            email: 'op@empresa.com.br',
            shift: '',
            role: 'Operador',
            pin: '0000',
            active: true,
            createdAt: '',
          }),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (operator) {
      setSchedule(getOperatorEffectiveSchedule(operator));
    } else if (bulkOperators.length > 0) {
      setSchedule(getOperatorEffectiveSchedule(bulkOperators[0]));
    }
  }, [isOpen, operator, bulkOperators]);

  if (!isOpen || (!operator && !isBulkMode)) return null;

  const liveEval = evaluateOperatorScheduleAt(schedule, operator?.shift);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateWorkSchedule(schedule);
    if (!validation.valid) {
      setError(validation.message ?? 'Verifique os campos da escala antes de salvar.');
      return;
    }

    const res = operator
      ? keyVaultEngine.updateOperatorSchedule(operator.id, schedule, adminLabel)
      : keyVaultEngine.bulkApplyOperatorSchedule(
          bulkOperators.map((o) => o.id),
          schedule,
          adminLabel,
        );

    if (res.ok) {
      soundAlert.playSuccessChime();
      onSaved(res.message);
      onClose();
    } else {
      setError(res.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="op-schedule-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl my-auto overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-color)]">
              <CalendarClock className="h-4 w-4 shrink-0" />
              Configuração de Escala e Jornada
            </div>
            <h2
              id="op-schedule-modal-title"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] truncate"
            >
              {operator
                ? `${operator.fullName} (${operator.registration})`
                : `Aplicar Escala a ${bulkOperators.length} Operador(es)`}
            </h2>
            {operator ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Perfil: <strong className="text-[var(--text-primary)]">{operator.role}</strong> ·
                Situação simulada agora:{' '}
                <strong className="text-[var(--text-primary)]">{liveEval.statusLabel}</strong> (
                {liveEval.todayWindowLabel})
              </p>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] truncate">
                Selecionados: {bulkOperators.map((o) => o.fullName).join(', ')}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configuração de escala"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[78dvh] overflow-y-auto px-6 py-5 space-y-5">
          <WorkScheduleEditor
            value={schedule}
            onChange={(next) => {
              setSchedule(next);
              if (error) setError(null);
            }}
            isAdminUser={operator?.role === 'Administrador'}
          />

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              style={{ backgroundColor: 'var(--primary-color)' }}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              {isBulkMode ? 'Aplicar Escala Selecionada' : 'Salvar Horário de Trabalho'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
