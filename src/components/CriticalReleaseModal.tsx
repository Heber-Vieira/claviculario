import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, ShieldAlert, X } from 'lucide-react';
import type { KeyReservation, VaultKey } from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';

interface CriticalReleaseModalProps {
  isOpen: boolean;
  keyItem: VaultKey | null;
  reservation: KeyReservation | null;
  onCancel: () => void;
  onConfirm: (justification: string) => void;
}

export const CriticalReleaseModal: React.FC<CriticalReleaseModalProps> = ({
  isOpen,
  keyItem,
  reservation,
  onCancel,
  onConfirm,
}) => {
  const [justification, setJustification] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setJustification('');
    setError(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, keyItem?.id, reservation?.id]);

  if (!isOpen || !keyItem) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = justification.trim();
    if (clean.length < 3) {
      setError('Informe o Motivo / Ordem de Serviço (mínimo 3 caracteres) para registrar na auditoria.');
      return;
    }
    onConfirm(clean);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="critical-release-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl my-auto space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="critical-release-title"
                className="font-display text-base font-bold text-[var(--text-primary)]"
              >
                Chave Crítica / Acesso Restrito
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Confirmação de justificativa obrigatória antes da liberação.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancelar liberação"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-amber-300/80 bg-amber-50/80 p-3.5 text-xs space-y-1.5 dark:border-amber-800/60 dark:bg-amber-950/40">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-bold text-[var(--text-primary)]">{keyItem.code}</span>
            <CriticalKeyBadge />
            <span className="font-semibold text-[var(--text-primary)]">· {keyItem.name}</span>
          </div>
          <p className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
            {keyItem.floor} · Gabinete {keyItem.cabinet} · Slot {keyItem.slotFormatted}
          </p>
          {reservation && (
            <p className="text-[11px] text-[var(--text-primary)] pt-1 border-t border-amber-200/70 dark:border-amber-800/40">
              Solicitante: <strong>{reservation.requester.fullName}</strong> (
              {reservation.requester.registration} · {reservation.requester.department})
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <div>
            <label
              htmlFor="critical-justification-input"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
            >
              Motivo / Ordem de Serviço <span className="text-red-500">*</span>
            </label>
            <input
              ref={inputRef}
              id="critical-justification-input"
              type="text"
              required
              maxLength={140}
              value={justification}
              onChange={(e) => {
                setJustification(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ex: OS-4821 · Manutenção preventiva no rack B"
              className={`min-h-[42px] w-full rounded-xl border bg-[var(--bg-app)] px-3.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none ${
                error
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
              }`}
            />
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Esta justificativa será gravada permanentemente na trilha de auditoria da chave.
            </p>
            {error && <p className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              style={{ backgroundColor: 'var(--primary-color)' }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Confirmar Liberação Restrita
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
