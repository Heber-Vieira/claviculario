import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, X } from 'lucide-react';
import type { HelpProfileTab } from './HelpCenterModal';

export const TOUR_SEEN_STORAGE_KEY = 'clavitech_onboarding_tour_seen_v1';

interface TourStepDef {
  selector: string;
  title: string;
  description: string;
}

const TOUR_STEPS_BY_PROFILE: Record<HelpProfileTab, TourStepDef[]> = {
  operador: [
    {
      selector: '[data-tour="quick-scan-bar"]',
      title: 'Campo de Leitura Rápida',
      description:
        'Com foco automático para leitor de QR Code ou teclado: bipe a chave ou digite o PIN + Enter para liberar ou registrar devolução na hora.',
    },
    {
      selector: '[data-tour="overdue-banner"]',
      title: 'Painel de Chaves em Atraso',
      description:
        'Atrasos críticos aparecem aqui de forma recolhível. Clique em Cobrar para abrir o contato, copiar mensagem pronta e registrar a cobrança.',
    },
    {
      selector: '[data-tour="operator-workspace"]',
      title: 'Operação, Claviculário e Modo Essencial',
      description:
        'Alterne entre Claviculário, Liberar, Devoluções e Perda. Clique sobre qualquer chave no mapa para executar todas as ações (Retirada Expressa 1 clique, Reserva, Devolução, Perda, QR ou Histórico).',
    },
    {
      selector: '[data-tour="shift-handover"]',
      title: 'Botão de Passagem de Turno',
      description:
        'Ao assumir ou encerrar o plantão, confira o resumo das chaves em circulação (incluindo Equipe Técnica) e confirme o recebimento do turno no histórico.',
    },
    {
      selector: '[data-tour="theme-toggle"]',
      title: 'Seletor de Tema e Resiliência',
      description:
        'Alterne instantaneamente entre Modo Claro e Escuro. Ao lado, o indicador confirma se o sistema está Online ou em Modo Local.',
    },
  ],
  solicitante: [
    {
      selector: '[data-tour="requester-form"]',
      title: 'Formulário de Nova Reserva',
      description:
        'Informe seus dados corporativos e matrícula. Seus dados são validados na hora para gerar o PIN de retirada com segurança.',
    },
    {
      selector: '[data-tour="requester-key-search"]',
      title: 'Busca Inteligente de Chaves',
      description:
        'Pesquise pelo nome da sala, código, andar, setor ou slot. O sistema aponta disponibilidade imediata e alternativas livres.',
    },
    {
      selector: '[data-tour="requester-submit"]',
      title: 'Confirmação e Regra de 1 Hora (60 min)',
      description:
        'Ao confirmar, você recebe seu PIN e QR Code. Lembre-se: reservas não retiradas em 1 hora (60 minutos) são canceladas automaticamente.',
    },
    {
      selector: '[data-tour="requester-guide"]',
      title: 'Detalhes da Chave e Autoatendimento',
      description:
        'Consulte aqui a localização exata no gabinete. Após informar sua matrícula, o card Minhas Chaves e Reservas aparece logo abaixo.',
    },
    {
      selector: '[data-tour="theme-toggle"]',
      title: 'Tema Visual e Conexão',
      description:
        'Ajuste entre Modo Claro ou Escuro para maior conforto visual em totens ou estações de trabalho.',
    },
  ],
  administrador: [
    {
      selector: '[data-tour="admin-tabs"]',
      title: 'Módulos de Governança, Escalas e Auditoria',
      description:
        'Navegue entre Operação, Operadores (escalas 12x36, 5x2 e mais), Chaves, Etiquetas, Perdas, Auditoria, Servidores, Backup e Configurações.',
    },
    {
      selector: '[data-tour="admin-main"]',
      title: 'Gestão, Escalas, Servidores e Identidade Visual',
      description:
        'Configure escalas de turno, servidores de cobrança (SMTP/WhatsApp/SMS), logotipo e estrutura de andares, importe chaves via CSV e imprima etiquetas QR.',
    },
    {
      selector: '[data-tour="shift-handover"]',
      title: 'Conferência de Passagem de Turno',
      description:
        'Acompanhe chaves fora do claviculário, atrasos ativos e ocorrências do dia com registro de responsável.',
    },
    {
      selector: '[data-tour="network-status"]',
      title: 'Monitor de Resiliência Offline',
      description:
        'O sistema monitora sua rede em tempo real e mantém todas as operações gravadas localmente caso a conexão caia.',
    },
    {
      selector: '[data-tour="theme-toggle"]',
      title: 'Alternância Rápida Claro / Escuro',
      description:
        'Alterne o tema da interface a qualquer momento pelo cabeçalho superior ou defina o padrão corporativo em Configurações.',
    },
  ],
};

interface SpotlightTourOverlayProps {
  isOpen: boolean;
  profile: HelpProfileTab;
  onClose: () => void;
  onComplete: () => void;
}

export const SpotlightTourOverlay: React.FC<SpotlightTourOverlayProps> = ({
  isOpen,
  profile,
  onClose,
  onComplete,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1440, h: 900 });

  const resolvedSteps = useMemo(() => {
    if (!isOpen || typeof document === 'undefined') return [];
    const base = TOUR_STEPS_BY_PROFILE[profile];
    const available = base.filter((s) => Boolean(document.querySelector(s.selector)));
    if (available.length > 0) return available;
    return [
      {
        selector: '[data-tour="theme-toggle"]',
        title: 'Seletor de Tema Claro / Escuro',
        description:
          'Alterne o tema visual do ClaviTech a qualquer momento no cabeçalho superior.',
      },
      {
        selector: '[data-tour="help-trigger"]',
        title: 'Central de Ajuda Contextual',
        description:
          'Pressione ? ou F1 a qualquer momento para consultar guias, simulador e perguntas frequentes.',
      },
    ];
  }, [isOpen, profile]);

  useEffect(() => {
    if (isOpen) {
      setStepIdx(0);
    }
  }, [isOpen, profile]);

  const safeIdx = Math.min(stepIdx, Math.max(0, resolvedSteps.length - 1));
  const currentStep = resolvedSteps[safeIdx] ?? null;

  useEffect(() => {
    if (!isOpen || !currentStep) return;

    const el = document.querySelector(currentStep.selector) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }

    const measure = () => {
      const target = document.querySelector(currentStep.selector) as HTMLElement | null;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      if (target) {
        setTargetRect(target.getBoundingClientRect());
      } else {
        setTargetRect(null);
      }
    };

    measure();
    const timer = window.setTimeout(measure, 260);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [isOpen, currentStep]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (safeIdx + 1 < resolvedSteps.length) setStepIdx(safeIdx + 1);
        else onComplete();
      } else if (e.key === 'ArrowLeft' && safeIdx > 0) {
        setStepIdx(safeIdx - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, safeIdx, resolvedSteps.length, onClose, onComplete]);

  if (!isOpen || !currentStep) return null;

  const pad = 8;
  const rx = targetRect ? Math.max(8, targetRect.left - pad) : viewport.w / 2 - 120;
  const ry = targetRect ? Math.max(8, targetRect.top - pad) : viewport.h / 2 - 40;
  const rw = targetRect ? Math.min(viewport.w - 16, targetRect.width + pad * 2) : 240;
  const rh = targetRect ? Math.min(viewport.h - 16, targetRect.height + pad * 2) : 80;

  const cardWidth = Math.min(360, viewport.w - 24);
  const spaceBelow = viewport.h - (ry + rh);
  const placeBelow = spaceBelow >= 210 || ry < 220;
  const cardTop = placeBelow
    ? Math.min(viewport.h - 210, ry + rh + 14)
    : Math.max(16, ry - 200);
  const cardLeft = Math.min(
    Math.max(12, rx + rw / 2 - cardWidth / 2),
    viewport.w - cardWidth - 12,
  );

  const isLast = safeIdx + 1 >= resolvedSteps.length;

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label="Tour guiado interativo pela tela"
    >
      {/* Dimmed Backdrop with SVG Spotlight Cutout */}
      <svg
        className="pointer-events-auto fixed inset-0 h-full w-full"
        width={viewport.w}
        height={viewport.h}
        onClick={onClose}
      >
        <defs>
          <mask id="clavitech-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <rect
              x={rx}
              y={ry}
              width={rw}
              height={rh}
              rx={14}
              fill="black"
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(2, 6, 23, 0.72)"
          mask="url(#clavitech-spotlight-mask)"
        />
      </svg>

      {/* Luminous Spotlight Ring */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: `${rx}px`,
          top: `${ry}px`,
          width: `${rw}px`,
          height: `${rh}px`,
          borderRadius: '14px',
          border: '2px solid var(--primary-color)',
          boxShadow:
            '0 0 0 4px color-mix(in srgb, var(--primary-color) 28%, transparent), 0 0 28px color-mix(in srgb, var(--primary-color) 45%, transparent)',
          pointerEvents: 'none',
          transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />

      {/* Floating Explanation Bubble */}
      <div
        style={{
          position: 'fixed',
          top: `${cardTop}px`,
          left: `${cardLeft}px`,
          width: `${cardWidth}px`,
          transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="z-[72] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl space-y-3.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: 'var(--primary-color)' }}
            >
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--primary-color)] tabular-nums">
                Tour Guiado · {safeIdx + 1}/{resolvedSteps.length}
              </span>
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                {currentStep.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Encerrar tour guiado"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {currentStep.description}
        </p>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Anterior
          </button>

          <button
            type="button"
            onClick={() => {
              if (isLast) onComplete();
              else setStepIdx((prev) => prev + 1);
            }}
            style={{ backgroundColor: 'var(--primary-color)' }}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3.5 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
          >
            {isLast ? (
              'Concluir'
            ) : (
              <>
                Próximo ({safeIdx + 1}/{resolvedSteps.length})
                <ChevronRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
