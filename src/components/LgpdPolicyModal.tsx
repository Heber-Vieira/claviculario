import React from 'react';
import { ShieldCheck, X } from 'lucide-react';
import {
  buildLgpdPolicySections,
  DEFAULT_LGPD_RETENTION_DAYS,
  LGPD_POLICY_VERSION,
} from '../services/lgpdPolicy';

interface LgpdPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyName?: string;
  retentionDays?: number;
}

export const LgpdPolicyModal: React.FC<LgpdPolicyModalProps> = ({
  isOpen,
  onClose,
  companyName,
  retentionDays = DEFAULT_LGPD_RETENTION_DAYS,
}) => {
  if (!isOpen) return null;

  const sections = buildLgpdPolicySections(companyName ?? '');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lgpd-policy-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#0F172A] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 id="lgpd-policy-modal-title" className="font-display text-base font-bold">
                Política de Privacidade e Proteção de Dados (LGPD)
              </h3>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                Lei nº 13.709/2018 · Versão {LGPD_POLICY_VERSION} · Retenção padrão: {retentionDays} dias
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar política de privacidade"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
          {sections.map((section) => (
            <section
              key={section.id}
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-sm font-bold text-[#0F172A]">
                  {section.title}
                </h4>
                <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-500 border border-slate-200">
                  {section.articleRef}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">{section.summary}</p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-end border-t border-slate-200 px-5 py-3.5 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
