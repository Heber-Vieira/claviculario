import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { HelpTooltip } from './HelpTooltip';

interface CriticalKeyBadgeProps {
  compact?: boolean;
  showTooltip?: boolean;
  className?: string;
}

export const CriticalKeyBadge: React.FC<CriticalKeyBadgeProps> = ({
  compact = false,
  showTooltip,
  className = '',
}) => {
  const shouldShowTooltip = showTooltip ?? !compact;

  const badge = (
    <span
      title="Chave Crítica / Acesso Restrito — exige Motivo / Ordem de Serviço na liberação"
      className={`inline-flex items-center gap-1 rounded-md border border-amber-300/90 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-tight text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300 whitespace-nowrap align-middle ${className}`}
    >
      <ShieldAlert className="h-3 w-3 shrink-0" />
      {!compact && <span>Restrita</span>}
    </span>
  );

  if (!shouldShowTooltip) return badge;

  return (
    <span className="inline-flex items-center gap-1 align-middle">
      {badge}
      <HelpTooltip
        title="Chave Crítica / Acesso Restrito"
        text="Exige preenchimento obrigatório de Motivo / Ordem de Serviço pelo operador no momento da liberação e grava a justificativa na auditoria da chave."
      />
    </span>
  );
};
