import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileWarning,
  ShieldAlert,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { keyVaultEngine } from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import type { OperatorUser, VaultKey } from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { buildTechnicianQuickList } from './ExpressSlotModal';

interface PhysicalAuditReportModalProps {
  isOpen: boolean;
  discrepantKeys: VaultKey[];
  operators: OperatorUser[];
  operatorLabel: string;
  onClose: () => void;
  onResolveDiscrepancy: (keyId: string, feedbackMessage: string) => void;
  onOpenLossFlow?: (key: VaultKey) => void;
}

export const PhysicalAuditReportModal: React.FC<PhysicalAuditReportModalProps> = ({
  isOpen,
  discrepantKeys,
  operators,
  operatorLabel,
  onClose,
  onResolveDiscrepancy,
  onOpenLossFlow,
}) => {
  const quickTechs = useMemo(() => buildTechnicianQuickList(operators), [operators]);
  const [selectedTechByKey, setSelectedTechByKey] = useState<Record<string, string>>({});
  const [notesByKey, setNotesByKey] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const defaultTechId = quickTechs[0]?.id ?? '';

  const handleRetroactiveAssign = (key: VaultKey) => {
    const techId = selectedTechByKey[key.id] || defaultTechId;
    const tech = quickTechs.find((t) => t.id === techId);
    if (!tech) {
      setFeedback({ type: 'error', text: 'Selecione um técnico ou operador responsável.' });
      return;
    }

    const note = notesByKey[key.id]?.trim() || 'Regularização retroativa via Auditoria Física';
    const res = keyVaultEngine.expressMaintenanceCheckout({
      keyId: key.id,
      technicianName: tech.fullName,
      technicianRegistration: tech.registration,
      technicianDepartment: tech.department,
      technicianEmail: tech.email,
      technicianPhone: tech.phone,
      operatorName: operatorLabel,
      durationMinutes: 240,
      justification: note,
      retroactiveAudit: true,
    });

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.message });
      return;
    }

    soundAlert.playSuccessChime();
    setFeedback({ type: 'success', text: res.message });
    onResolveDiscrepancy(key.id, res.message);
  };

  const handleLogOccurrence = (key: VaultKey) => {
    const note = notesByKey[key.id]?.trim() || 'Gancho encontrado vazio durante conferência física.';
    const res = keyVaultEngine.recordPhysicalAuditDiscrepancy({
      keys: [key],
      operatorName: operatorLabel,
      notes: note,
    });
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
      onResolveDiscrepancy(key.id, res.message);
    }
  };

  const handleBulkLogAllOccurrences = () => {
    if (discrepantKeys.length === 0) return;
    const res = keyVaultEngine.recordPhysicalAuditDiscrepancy({
      keys: discrepantKeys,
      operatorName: operatorLabel,
      notes: 'Ocorrência consolidada em conferência física do claviculário.',
    });
    if (res.ok) {
      soundAlert.playSuccessChime();
      discrepantKeys.forEach((k) => onResolveDiscrepancy(k.id, res.message));
      setFeedback({ type: 'success', text: res.message });
    }
  };

  const handleExportDiscrepanciesCsv = () => {
    if (discrepantKeys.length === 0) return;
    const nowLabel = new Date().toLocaleString('pt-BR');
    const header = [
      'Data/Hora Auditoria',
      'Operador',
      'Gabinete',
      'Slot',
      'Código Chave',
      'Sala / Local',
      'Andar',
      'Setor',
      'Crítica',
      'Status Sistema',
      'Divergência Física',
      'Observação',
    ];
    const rows = discrepantKeys.map((k) => [
      nowLabel,
      operatorLabel,
      k.cabinet,
      k.slotFormatted,
      k.code,
      k.name,
      k.floor,
      k.sector,
      k.isCritical ? 'Sim' : 'Não',
      k.status,
      'Faltando no Gancho (Sem Registro)',
      notesByKey[k.id]?.trim() || '',
    ]);
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' + [header.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `clavitech-divergencias-auditoria-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    soundAlert.playSuccessChime();
    setFeedback({
      type: 'success',
      text: `Relatório CSV exportado com ${discrepantKeys.length} divergência(s) física(s).`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="physical-audit-report-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="physical-audit-report-title"
                className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate"
              >
                Relatório de Divergências · Regularização Física
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Atribua retroativamente ao técnico que retirou a chave ou registre ocorrência formal.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar relatório de divergências"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-[var(--bg-app)] p-5 space-y-4">
          {feedback && (
            <div
              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {discrepantKeys.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600 dark:text-emerald-400" />
              <p className="font-display text-base font-bold text-[var(--text-primary)]">
                Todas as divergências foram regularizadas
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Nenhuma chave pendente de conferência física no momento.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {discrepantKeys.map((key) => {
                const chosenTechId = selectedTechByKey[key.id] ?? defaultTechId;
                return (
                  <div
                    key={key.id}
                    className="rounded-xl border border-amber-300/80 bg-[var(--bg-surface)] p-4 space-y-3 dark:border-amber-800/70"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>Divergência: Faltando no Gancho</span>
                          <span>·</span>
                          <span>
                            Gab. {key.cabinet} · Slot {key.slotFormatted}
                          </span>
                        </div>
                        <h3 className="flex flex-wrap items-center gap-1.5 font-display text-sm font-bold text-[var(--text-primary)]">
                          <span className="font-mono">{key.code}</span>
                          <span>— {key.name}</span>
                          {key.isCritical && <CriticalKeyBadge compact />}
                        </h3>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {key.floor} · {key.sector}
                        </p>
                      </div>
                    </div>

                    {/* Inline Retroactive Assignment + Occurrence Controls */}
                    <div className="grid gap-2.5 md:grid-cols-12 md:items-end border-t border-[var(--border-subtle)] pt-3">
                      <div className="md:col-span-4 space-y-1">
                        <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                          Atribuir ao Técnico / Operador
                        </label>
                        <select
                          value={chosenTechId}
                          onChange={(e) =>
                            setSelectedTechByKey((prev) => ({
                              ...prev,
                              [key.id]: e.target.value,
                            }))
                          }
                          className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none cursor-pointer"
                        >
                          {quickTechs.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.fullName} ({t.registration})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-4 space-y-1">
                        <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                          Observação / OS {key.isCritical ? '(obrigatória se crítica)' : '(opcional)'}
                        </label>
                        <input
                          type="text"
                          value={notesByKey[key.id] ?? ''}
                          onChange={(e) =>
                            setNotesByKey((prev) => ({
                              ...prev,
                              [key.id]: e.target.value,
                            }))
                          }
                          placeholder="Ex: Retirada sem registro p/ reparo"
                          className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                        />
                      </div>

                      <div className="md:col-span-4 flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRetroactiveAssign(key)}
                          style={{ backgroundColor: 'var(--primary-color)' }}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                        >
                          <Wrench className="h-3.5 w-3.5 shrink-0" />
                          Atribuir Retroativo
                        </button>

                        <button
                          type="button"
                          onClick={() => handleLogOccurrence(key)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 whitespace-nowrap cursor-pointer"
                        >
                          <FileWarning className="h-3.5 w-3.5 shrink-0" />
                          Ocorrência
                        </button>

                        {onOpenLossFlow && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenLossFlow(key);
                              onClose();
                            }}
                            title="Abrir formulário de Perda e Substituição para esta chave"
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 whitespace-nowrap cursor-pointer"
                          >
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            Perda
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={discrepantKeys.length === 0}
              onClick={handleExportDiscrepanciesCsv}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              Exportar Relatório (CSV)
            </button>

            {discrepantKeys.length > 0 && (
              <button
                type="button"
                onClick={handleBulkLogAllOccurrences}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 whitespace-nowrap cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                Registrar Todas como Ocorrência ({discrepantKeys.length})
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
