import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  HelpCircle,
  KeyRound,
  Layers,
  Lock,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  UserCheck,
} from 'lucide-react';
import {
  buildCabinetMetaList,
  DEFAULT_STRUCTURE_CONFIG,
  formatSlot,
  keyVaultEngine,
  PHYSICAL_ORG_TRAINING_VERSION,
} from '../services/keyVaultEngine';
import type {
  KeyVaultState,
  OperatorUser,
  PhysicalOrgTrainingAck,
  VaultKey,
} from '../types/keyVault';

interface PhysicalOrgTrainingPanelProps {
  state: KeyVaultState;
  currentUser?: OperatorUser | null;
  isAdmin: boolean;
}

interface PillarItem {
  id: string;
  title: string;
  summary: string;
}

const TRAINING_PILLARS: PillarItem[] = [
  {
    id: 'pillar-slot-sync',
    title: '1. Correspondência exata 1:1 (Gancho Físico = Gabinete + Slot)',
    summary:
      'Cada gancho numerado no claviculário físico pertence exclusivamente ao mesmo número de Slot no sistema, sem trocas manuais de posição.',
  },
  {
    id: 'pillar-keychain',
    title: '2. Padronização do chaveiro (Etiqueta QR + Tag RFID + Colar Laranja)',
    summary:
      'Toda chave deve portar etiqueta QR legível, Tag/anel com o número exato do Slot e lacre/colar laranja quando for Chave Crítica.',
  },
  {
    id: 'pillar-status-harmony',
    title: '3. Harmonia visual entre o armário aberto e a tela do sistema',
    summary:
      'Chave Livre ou Reservada fica pendurada no gancho; gancho Vago permanece vazio; gancho vazio sem registro exige Modo Auditoria Física.',
  },
  {
    id: 'pillar-loss-replace',
    title: '4. Perda e substituição mantêm o mesmo gancho original',
    summary:
      'Em extravio, o registro no sistema gera novo código/Tag para o mesmo Slot, preservando a numeração física sequencial do gabinete.',
  },
];

interface QuizScenario {
  id: string;
  question: string;
  options: { id: string; label: string; isCorrect: boolean; feedback: string }[];
}

const QUIZ_SCENARIOS: QuizScenario[] = [
  {
    id: 'quiz-reserved',
    question:
      'Uma chave aparece em Âmbar ("Reservada") no mapa do Claviculário. Onde ela deve estar fisicamente antes do solicitante chegar?',
    options: [
      {
        id: 'a',
        label: 'Já separada em cima da mesa do operador.',
        isCorrect: false,
        feedback:
          'Incorreto. Reservas expiram automaticamente em 1 hora (60 minutos) se não retiradas e deixar fora do gancho gera risco de extravio.',
      },
      {
        id: 'b',
        label: 'Pendurada normalmente no seu gancho correspondente até validar o PIN/QR.',
        isCorrect: true,
        feedback:
          'Correto! A chave "Reservada" permanece no gancho físico e só é retirada no instante em que o operador libera via PIN ou QR Code.',
      },
    ],
  },
  {
    id: 'quiz-empty-hook',
    question:
      'Ao abrir o Gabinete A, você percebe o gancho 018 fisicamente vazio, mas na tela o Slot 018 consta como Verde ("Livre"). O que fazer?',
    options: [
      {
        id: 'a',
        label: 'Ativar o "Modo Auditoria Física", marcar o Slot 018 em âmbar e regularizar.',
        isCorrect: true,
        feedback:
          'Perfeito! O Modo Auditoria Física registra a divergência e permite atribuir retroativamente ao técnico ou abrir ocorrência oficial.',
      },
      {
        id: 'b',
        label: 'Pegar a chave reserva de outra sala e pendurar no gancho 018 para preencher.',
        isCorrect: false,
        feedback:
          'Nunca faça isso! Trocar ganchos quebra a integridade RFID, confunde o QR Code e compromete toda a rastreabilidade.',
      },
    ],
  },
  {
    id: 'quiz-critical',
    question:
      'Para facilitar a visualização no armário físico, como uma Chave Crítica (ex.: Data Center / Cofre) deve estar montada no gancho?',
    options: [
      {
        id: 'a',
        label: 'Com colar/lacre laranja identificador + etiqueta QR + Tag no slot correto.',
        isCorrect: true,
        feedback:
          'Exato! O colar laranja físico espelha o ponto/colar laranja do mapa digital e alerta o operador a exigir Ordem de Serviço/Motivo na entrega.',
      },
      {
        id: 'b',
        label: 'Guardada em uma gaveta separada fora do claviculário.',
        isCorrect: false,
        feedback:
          'Incorreto. Salvo determinação expressa da segurança, o controle eletrônico exige o chaveiro no seu slot com lacre laranja e registro no sistema.',
      },
    ],
  },
];

export const PhysicalOrgTrainingPanel: React.FC<PhysicalOrgTrainingPanelProps> = ({
  state,
  currentUser,
  isAdmin,
}) => {
  const structureConfig = state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
  const cabinets = useMemo(
    () => buildCabinetMetaList(structureConfig, state.keys),
    [structureConfig, state.keys],
  );

  const [activePillarTab, setActivePillarTab] = useState<'map' | 'keychain' | 'status' | 'quiz'>(
    'map',
  );
  const [selectedCabId, setSelectedCabId] = useState<string>(cabinets[0]?.id ?? 'A');
  const [selectedSampleSlot, setSelectedSampleSlot] = useState<number | null>(null);
  const [keychainPreviewType, setKeychainPreviewType] = useState<'standard' | 'critical'>('critical');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [readPillars, setReadPillars] = useState<Record<string, boolean>>({
    'pillar-slot-sync': true,
  });

  // Proof-of-read registry interaction state
  const [teamFilter, setTeamFilter] = useState<'all' | 'confirmed' | 'pending'>('all');
  const [declarationChecked, setDeclarationChecked] = useState(false);
  const [pinTargetOpId, setPinTargetOpId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [registryNotice, setRegistryNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmResetCycle, setConfirmResetCycle] = useState(false);

  const effectiveCabId = cabinets.some((c) => c.id === selectedCabId)
    ? selectedCabId
    : cabinets[0]?.id ?? 'A';

  const activeCabMeta = useMemo(
    () => cabinets.find((c) => c.id === effectiveCabId) ?? cabinets[0],
    [cabinets, effectiveCabId],
  );

  // Sample 12 real hooks from the selected cabinet (including free, critical, in-use, vacant if present)
  const sampleHooks = useMemo(() => {
    if (!activeCabMeta) return [];
    const bySlot = new Map<number, VaultKey>();
    for (const k of state.keys) {
      if (k.cabinet === activeCabMeta.id) bySlot.set(k.slot, k);
    }
    const items: { slot: number; slotFormatted: string; keyItem: VaultKey | null }[] = [];
    const start = activeCabMeta.startSlot;
    const end = Math.min(activeCabMeta.endSlot, start + 19);
    for (let s = start; s <= end && items.length < 10; s++) {
      items.push({
        slot: s,
        slotFormatted: formatSlot(s),
        keyItem: bySlot.get(s) ?? null,
      });
    }
    return items;
  }, [activeCabMeta, state.keys]);

  const activeHook = useMemo(() => {
    if (sampleHooks.length === 0) return null;
    return sampleHooks.find((h) => h.slot === selectedSampleSlot) ?? sampleHooks[0] ?? null;
  }, [sampleHooks, selectedSampleSlot]);

  const criticalKeysCount = useMemo(
    () => state.keys.filter((k) => Boolean(k.isCritical)).length,
    [state.keys],
  );

  // Registered active operators + acks
  const activeOperators = useMemo(
    () => state.operators.filter((op) => op.active),
    [state.operators],
  );

  const ackByOperatorId = useMemo(() => {
    const map = new Map<string, PhysicalOrgTrainingAck>();
    for (const ack of state.physicalTrainingAcks ?? []) {
      map.set(ack.operatorId, ack);
    }
    return map;
  }, [state.physicalTrainingAcks]);

  const confirmedCount = useMemo(
    () => activeOperators.filter((op) => ackByOperatorId.has(op.id)).length,
    [activeOperators, ackByOperatorId],
  );
  const totalOpsCount = activeOperators.length;
  const compliancePct =
    totalOpsCount > 0 ? Math.round((confirmedCount / totalOpsCount) * 100) : 0;
  const allConfirmed = totalOpsCount > 0 && confirmedCount === totalOpsCount;

  const filteredOperators = useMemo(() => {
    return activeOperators.filter((op) => {
      const hasAck = ackByOperatorId.has(op.id);
      if (teamFilter === 'confirmed') return hasAck;
      if (teamFilter === 'pending') return !hasAck;
      return true;
    });
  }, [activeOperators, ackByOperatorId, teamFilter]);

  const completedPillarsCount = TRAINING_PILLARS.filter((p) => Boolean(readPillars[p.id])).length;
  const quizCorrectCount = QUIZ_SCENARIOS.filter((sc) => {
    const chosen = quizAnswers[sc.id];
    return sc.options.some((o) => o.id === chosen && o.isCorrect);
  }).length;

  const currentUserAck = currentUser ? ackByOperatorId.get(currentUser.id) : undefined;

  useEffect(() => {
    if (!registryNotice) return;
    const t = window.setTimeout(() => setRegistryNotice(null), 6000);
    return () => window.clearTimeout(t);
  }, [registryNotice]);

  const handleTogglePillar = (id: string) => {
    setReadPillars((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleMarkAllPillarsRead = () => {
    const next: Record<string, boolean> = {};
    TRAINING_PILLARS.forEach((p) => {
      next[p.id] = true;
    });
    setReadPillars(next);
  };

  const handleSelfConfirm = () => {
    if (!currentUser) return;
    if (!declarationChecked) {
      setRegistryNotice({
        type: 'error',
        text: 'Marque a declaração de leitura e entendimento integral antes de confirmar.',
      });
      return;
    }
    handleMarkAllPillarsRead();
    const res = keyVaultEngine.acknowledgePhysicalOrgTraining({
      operatorId: currentUser.id,
      skipPinCheck: true,
      recordedBy: `${currentUser.fullName} (Sessão Autenticada)`,
      checklistCompletedCount: TRAINING_PILLARS.length,
      checklistTotalCount: TRAINING_PILLARS.length,
    });
    setRegistryNotice({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleConfirmWithPin = (op: OperatorUser, supervisedByAdmin = false) => {
    if (supervisedByAdmin && isAdmin && currentUser) {
      const res = keyVaultEngine.acknowledgePhysicalOrgTraining({
        operatorId: op.id,
        skipPinCheck: true,
        recordedBy: `Treinamento Presencial · ${currentUser.fullName} (Admin)`,
        checklistCompletedCount: Math.max(completedPillarsCount, TRAINING_PILLARS.length),
        checklistTotalCount: TRAINING_PILLARS.length,
      });
      setPinTargetOpId(null);
      setPinInput('');
      setRegistryNotice({
        type: res.ok ? 'success' : 'error',
        text: res.message,
      });
      return;
    }

    const res = keyVaultEngine.acknowledgePhysicalOrgTraining({
      operatorId: op.id,
      pin: pinInput,
      recordedBy: `${op.fullName} (Assinatura com PIN)`,
      checklistCompletedCount: Math.max(completedPillarsCount, TRAINING_PILLARS.length),
      checklistTotalCount: TRAINING_PILLARS.length,
    });
    if (res.ok) {
      setPinTargetOpId(null);
      setPinInput('');
    }
    setRegistryNotice({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleExportProofCsv = () => {
    const headers = [
      'Operador',
      'Matrícula',
      'Perfil',
      'Escala / Turno',
      'Status Leitura',
      'Data/Hora Confirmação',
      'Protocolo Comprobatório',
      'Versão Guia',
      'Tópicos Concluídos',
      'Registrado Por',
    ];
    const escapeCell = (val: string) => {
      const raw = String(val ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const rows = activeOperators.map((op) => {
      const ack = ackByOperatorId.get(op.id);
      return [
        op.fullName,
        op.registration,
        op.role,
        op.shift,
        ack ? 'CONFIRMADO (Sem dúvidas)' : 'PENDENTE',
        ack ? new Date(ack.acknowledgedAt).toLocaleString('pt-BR') : '—',
        ack ? ack.signatureCode : '—',
        ack ? ack.trainingVersion : PHYSICAL_ORG_TRAINING_VERSION,
        ack ? `${ack.checklistCompletedCount}/${ack.checklistTotalCount}` : '0/4',
        ack ? ack.recordedBy : 'Aguardando confirmação',
      ];
    });
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCell).join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ata-treinamento-claviculario-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintProofSheet = () => {
    document.body.classList.add('printing-training-proof');
    const cleanup = () => {
      document.body.classList.remove('printing-training-proof');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const cleanCompany = (state.companyName ?? '').trim();

  return (
    <div className="space-y-5">
      {/* Hero Banner Connected Live to Physical Cabinet Structure */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--brand-border-soft)] bg-gradient-to-br from-[var(--brand-soft)] via-[var(--bg-surface)] to-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{ backgroundColor: 'var(--primary-color)' }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
              >
                <Sparkles className="h-3 w-3" />
                Guia Oficial em Destaque · v{PHYSICAL_ORG_TRAINING_VERSION}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                  allConfirmed
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                }`}
              >
                {allConfirmed ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {confirmedCount}/{totalOpsCount} operadores confirmados ({compliancePct}%)
              </span>
            </div>

            <h3 className="font-display text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
              Como Organizar as Chaves no Claviculário Físico em Perfeita Harmonia com o Sistema
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)] max-w-3xl">
              Siga este padrão visual para garantir que cada gancho físico do armário corresponda
              100% ao mapa digital do sistema — evitando chaves trocadas, divergências na auditoria e
              atrasos no atendimento.
            </p>
          </div>

          {/* Live Facility Snapshot Pills */}
          <div className="grid grid-cols-3 gap-2 shrink-0">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-center">
              <span className="block font-mono text-sm font-extrabold text-[var(--primary-color)] tabular-nums">
                {cabinets.length}
              </span>
              <span className="block text-[10px] font-semibold text-[var(--text-secondary)]">
                Gabinetes
              </span>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-center">
              <span className="block font-mono text-sm font-extrabold text-[var(--text-primary)] tabular-nums">
                {state.keys.length}
              </span>
              <span className="block text-[10px] font-semibold text-[var(--text-secondary)]">
                Chaves Alocadas
              </span>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-center">
              <span className="block font-mono text-sm font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                {criticalKeysCount}
              </span>
              <span className="block text-[10px] font-semibold text-[var(--text-secondary)]">
                Críticas (Laranja)
              </span>
            </div>
          </div>
        </div>

        {/* Dynamic Cabinet Range Strip */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)]/70 pt-3">
          <span className="text-[11px] font-bold text-[var(--text-primary)]">
            Distribuição Atual do Prédio:
          </span>
          {cabinets.map((cab) => (
            <span
              key={cab.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-primary)] tabular-nums"
            >
              <span
                style={{ backgroundColor: 'var(--primary-color)' }}
                className="flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold text-white"
              >
                {cab.id}
              </span>
              Gabinete {cab.id}: Ganchos {cab.range}
            </span>
          ))}
        </div>
      </div>

      {/* Interactive 4-Module Workbench */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'map', label: '1. Mapa Físico 1:1 (Gancho = Slot)', icon: Layers },
                { id: 'keychain', label: '2. Padrão do Chaveiro & QR', icon: Tag },
                { id: 'status', label: '3. Status Armário vs. Tela', icon: KeyRound },
                {
                  id: 'quiz',
                  label: `4. Teste Prático (${quizCorrectCount}/${QUIZ_SCENARIOS.length})`,
                  icon: HelpCircle,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activePillarTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivePillarTab(tab.id)}
                  style={active ? { backgroundColor: 'var(--primary-color)' } : undefined}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'text-white shadow-2xs'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* MODULE 1: Interactive 1:1 Physical Pegboard Mapping */}
        {activePillarTab === 'map' && (
          <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Simulador Interativo de Ganchos Físicos (Clique em qualquer gancho)
                  </h4>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Os ganchos reais do armário devem ser numerados da esquerda para a direita, de
                    cima para baixo, respeitando exatamente a faixa de cada gabinete.
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-muted)] p-0.5">
                  {cabinets.map((cab) => {
                    const active = effectiveCabId === cab.id;
                    return (
                      <button
                        key={cab.id}
                        type="button"
                        onClick={() => {
                          setSelectedCabId(cab.id);
                          setSelectedSampleSlot(null);
                        }}
                        style={active ? { backgroundColor: 'var(--primary-color)' } : undefined}
                        className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'text-white'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Gab. {cab.id}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                <div className="mb-2 flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                  <span>
                    ARMÁRIO FÍSICO · GABINETE {effectiveCabId} (Ganchos {activeCabMeta?.range})
                  </span>
                  <span>Ordem: → Esquerda p/ Direita</span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {sampleHooks.map((hook) => {
                    const isSelected = activeHook?.slot === hook.slot;
                    const keyItem = hook.keyItem;
                    const statusLabel = !keyItem
                      ? 'Vago'
                      : keyItem.status === 'Disponível'
                        ? 'Livre'
                        : keyItem.status;

                    return (
                      <button
                        key={hook.slot}
                        type="button"
                        onClick={() => setSelectedSampleSlot(hook.slot)}
                        className={`flex flex-col items-center justify-center rounded-xl border p-2 text-center transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[var(--primary-color)] bg-[var(--brand-soft)] ring-2 ring-[var(--brand-border-soft)]'
                            : !keyItem
                              ? 'border-dashed border-cyan-400 bg-cyan-50/40 dark:border-cyan-700 dark:bg-cyan-950/20'
                              : keyItem.status === 'Disponível'
                                ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30'
                                : 'border-slate-300 bg-slate-100/80 dark:border-slate-700 dark:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-[11px] font-extrabold text-[var(--text-primary)] tabular-nums">
                            {hook.slotFormatted}
                          </span>
                          {keyItem?.isCritical && (
                            <span
                              title="Chave Crítica (Colar Laranja)"
                              className="h-2 w-2 rounded-full bg-orange-500"
                            />
                          )}
                        </div>
                        <span className="mt-1 text-[10px] font-semibold text-[var(--text-secondary)] truncate max-w-full">
                          {keyItem ? keyItem.code : 'Gancho Vazio'}
                        </span>
                        <span className="text-[9px] text-[var(--text-secondary)] opacity-80">
                          {statusLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[var(--brand-border-soft)] bg-[var(--bg-app)] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary-color)]">
                  Espelhamento Físico ↔ Sistema
                </span>
                {activeHook && (
                  <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--primary-color)]">
                    Gab. {effectiveCabId} · Gancho {activeHook.slotFormatted}
                  </span>
                )}
              </div>

              {activeHook?.keyItem ? (
                <div className="space-y-2.5 text-xs">
                  <p className="font-bold text-[var(--text-primary)]">
                    {activeHook.keyItem.code} — {activeHook.keyItem.name}
                  </p>
                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-[11px]">
                    <div>
                      <span className="block text-[var(--text-secondary)]">Andar / Setor</span>
                      <strong className="text-[var(--text-primary)]">
                        {activeHook.keyItem.floor}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[var(--text-secondary)]">Tag RFID</span>
                      <strong className="font-mono text-[var(--text-primary)]">
                        {activeHook.keyItem.rfidTag}
                      </strong>
                    </div>
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
                      <span>
                        No armário físico, esta chave pertence <strong>exclusivamente</strong> ao{' '}
                        <strong className="text-[var(--text-primary)]">
                          Gabinete {activeHook.keyItem.cabinet} · Gancho{' '}
                          {activeHook.slotFormatted}
                        </strong>
                        .
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
                      <span>
                        {activeHook.keyItem.isCritical
                          ? 'Por ser Chave Crítica, deve portar o colar/lacre laranja visível no chaveiro.'
                          : 'Chave padrão: mantenha a etiqueta QR Code e a Tag RFID presas ao mesmo anel.'}
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
                      <span>
                        <strong>Regra de Ouro:</strong> jamais pendure esta chave em outro gancho
                        vago mesmo que esteja mais perto.
                      </span>
                    </li>
                  </ul>
                </div>
              ) : (
                <div className="space-y-2 text-xs text-[var(--text-secondary)]">
                  <p className="font-bold text-cyan-700 dark:text-cyan-300">
                    Gancho {activeHook?.slotFormatted} — Posição Vaga para Alocação
                  </p>
                  <p className="leading-relaxed">
                    Este gancho deve permanecer <strong>completamente vazio</strong> no armário
                    físico até que o Administrador aloque uma nova chave diretamente pelo sistema.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODULE 2: Physical Keychain Anatomy */}
        {activePillarTab === 'keychain' && (
          <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Anatomia do Chaveiro Padrão
                </span>
                <div className="inline-flex rounded-lg bg-[var(--bg-muted)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setKeychainPreviewType('standard')}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold cursor-pointer ${
                      keychainPreviewType === 'standard'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Padrão
                  </button>
                  <button
                    type="button"
                    onClick={() => setKeychainPreviewType('critical')}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold cursor-pointer ${
                      keychainPreviewType === 'critical'
                        ? 'bg-orange-500 text-white shadow-2xs'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Crítica (Laranja)
                  </button>
                </div>
              </div>

              {/* Interactive Keychain Diagram */}
              <div className="flex flex-col items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-center gap-2 rounded-full border border-slate-300 bg-slate-100 px-3 py-1 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <span>Gancho Físico:</span>
                  <span className="text-[var(--primary-color)]">A-001</span>
                </div>
                <div className="h-4 w-0.5 bg-slate-400" />
                <div
                  className={`relative flex h-9 w-9 items-center justify-center rounded-full border-4 ${
                    keychainPreviewType === 'critical'
                      ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40'
                      : 'border-slate-400 bg-slate-50 dark:bg-slate-800'
                  }`}
                >
                  <KeyRound
                    className={`h-4 w-4 ${
                      keychainPreviewType === 'critical'
                        ? 'text-orange-600 dark:text-orange-400'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  />
                  {keychainPreviewType === 'critical' && (
                    <span className="absolute -right-2 -top-1 rounded-full bg-orange-500 px-1.5 py-0.2 text-[9px] font-extrabold text-white">
                      CRÍTICA
                    </span>
                  )}
                </div>
                <div className="mt-3 grid w-full grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2 text-center">
                    <QrCode className="mx-auto h-6 w-6 text-[var(--primary-color)]" />
                    <span className="mt-1 block font-mono text-[10px] font-bold text-[var(--text-primary)]">
                      CH-001
                    </span>
                    <span className="block text-[9px] text-[var(--text-secondary)]">
                      Etiqueta QR (Etiquetas)
                    </span>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2 text-center">
                    <Tag className="mx-auto h-6 w-6 text-sky-600 dark:text-sky-400" />
                    <span className="mt-1 block font-mono text-[10px] font-bold text-[var(--text-primary)]">
                      RF-884001 · 001
                    </span>
                    <span className="block text-[9px] text-[var(--text-secondary)]">
                      Tag RFID + Nº do Slot
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-2.5 text-xs">
              <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
                3 Regras Obrigatórias para Montagem dos Chaveiros Físicos
              </h4>
              <div className="space-y-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                  <p className="font-bold text-[var(--text-primary)]">
                    1. Etiqueta QR Code Impressa pelo Sistema (Administrador → Etiquetas)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Nunca use etiqueta escrita à mão quando houver etiqueta QR disponível. A leitura
                    do QR na barra rápida evita erros de devolução entre salas parecidos.
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3">
                  <p className="font-bold text-[var(--text-primary)]">
                    2. Tag / Plaqueta Numerada com o Slot Exato (001, 002, ..., 300)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    O número gravado na plaqueta da chave deve coincidir exatamente com o número do
                    gancho no gabinete físico e com o campo Slot no sistema.
                  </p>
                </div>
                <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3 dark:border-orange-900/60 dark:bg-orange-950/30">
                  <p className="font-bold text-orange-800 dark:text-orange-300">
                    3. Colar / Anel Laranja Exclusivo para Chaves Críticas (Restritas)
                  </p>
                  <p className="mt-0.5 text-[11px] text-orange-900/80 dark:text-orange-200/80">
                    Toda chave marcada no sistema com o ponto/colar laranja deve receber um lacre ou
                    argola laranja no chaveiro físico, lembrando o operador de exigir Ordem de
                    Serviço ou justificativa antes de entregar.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODULE 3: Visual Harmony Cheat Sheet */}
        {activePillarTab === 'status' && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                badge: 'Livre (Verde)',
                badgeClass:
                  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
                physical: 'Chave pendurada visível no seu gancho numerado.',
                rule: 'Pronta para Retirada Expressa ou agendamento normal.',
              },
              {
                badge: 'Reservada (Âmbar)',
                badgeClass:
                  'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
                physical: 'Chave CONTINUA pendurada no gancho!',
                rule: 'Não retire do gancho antes de o colaborador apresentar PIN ou QR.',
              },
              {
                badge: 'Em Uso / Técnica / Atraso',
                badgeClass: 'bg-slate-800 text-white dark:bg-slate-700',
                physical: 'Gancho fisicamente vazio COM registro ativo na tela.',
                rule: 'Ao receber de volta, bipe o QR/PIN primeiro e só então pendure no gancho original.',
              },
              {
                badge: 'Vago (Tracejado Azul)',
                badgeClass: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300',
                physical: 'Gancho obrigatoriamente vazio no armário.',
                rule: 'Reservado para futuras alocações de novas chaves pelo Administrador.',
              },
              {
                badge: 'Gancho Vazio Sem Registro',
                badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300',
                physical: 'Na tela consta Livre, mas o gancho físico está vazio!',
                rule: 'Ative "Modo Auditoria Física", clique no slot e regularize imediatamente.',
              },
              {
                badge: 'Perda / Substituição',
                badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300',
                physical: 'Nova cópia com nova etiqueta/Tag no MESMO gancho original.',
                rule: 'Registre na aba Perda para aposentar o código antigo e ativar o substituto no slot.',
              },
            ].map((card) => (
              <div
                key={card.badge}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 space-y-2"
              >
                <span
                  className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${card.badgeClass}`}
                >
                  {card.badge}
                </span>
                <p className="text-xs font-bold text-[var(--text-primary)]">{card.physical}</p>
                <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {card.rule}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* MODULE 4: Interactive Practical Quiz */}
        {activePillarTab === 'quiz' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[var(--text-secondary)]">
                Valide o entendimento completo respondendo aos 3 cenários práticos do dia a dia da
                portaria:
              </p>
              <span className="rounded-lg bg-[var(--brand-soft)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--primary-color)] tabular-nums">
                {quizCorrectCount}/{QUIZ_SCENARIOS.length} acertos
              </span>
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
              {QUIZ_SCENARIOS.map((sc, idx) => {
                const chosenId = quizAnswers[sc.id];
                const chosenOption = sc.options.find((o) => o.id === chosenId);
                return (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <span className="font-mono text-[10px] font-bold uppercase text-[var(--primary-color)]">
                        Cenário {idx + 1}
                      </span>
                      <p className="text-xs font-bold leading-snug text-[var(--text-primary)]">
                        {sc.question}
                      </p>
                      <div className="space-y-1.5">
                        {sc.options.map((opt) => {
                          const selected = chosenId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setQuizAnswers((prev) => ({ ...prev, [sc.id]: opt.id }))
                              }
                              className={`w-full rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                                selected
                                  ? opt.isCorrect
                                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                                    : 'border-red-500 bg-red-50 text-red-900 dark:bg-red-950/60 dark:text-red-200'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--primary-color)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {chosenOption && (
                      <div
                        className={`rounded-lg p-2.5 text-[11px] leading-relaxed ${
                          chosenOption.isCorrect
                            ? 'bg-emerald-100/80 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                            : 'bg-red-100/80 text-red-900 dark:bg-red-950/70 dark:text-red-200'
                        }`}
                      >
                        {chosenOption.feedback}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Understanding Checklist + Proof-of-Read Registry for ALL Registered Operators */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <Award className="h-4 w-4 text-[var(--primary-color)]" />
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                Registro Comprobatório de Leitura & Treinamento da Equipe
              </h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Controle oficial de ciência de que todos os operadores cadastrados leram as regras e
              compreenderam sem dúvidas a organização física do claviculário.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportProofCsv}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={handlePrintProofSheet}
              style={{ backgroundColor: 'var(--primary-color)' }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Ata Comprobatória
            </button>
          </div>
        </div>

        {/* Compliance Meter */}
        <div
          className={`rounded-xl border p-3.5 space-y-2 ${
            allConfirmed
              ? 'border-emerald-300 bg-emerald-50/75 dark:border-emerald-800 dark:bg-emerald-950/30'
              : 'border-amber-300 bg-amber-50/75 dark:border-amber-800 dark:bg-amber-950/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              {allConfirmed
                ? 'Conformidade Total (100%): Todos os operadores cadastrados confirmaram leitura sem dúvidas.'
                : `Aguardando confirmação: ${totalOpsCount - confirmedCount} de ${totalOpsCount} operador(es) ainda pendente(s).`}
            </span>
            <span className="font-mono font-extrabold text-[var(--text-primary)] tabular-nums">
              {confirmedCount}/{totalOpsCount} ({compliancePct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-900/70">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${compliancePct}%`,
                backgroundColor: allConfirmed ? '#059669' : 'var(--primary-color)',
              }}
            />
          </div>
        </div>

        {registryNotice && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              registryNotice.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
            }`}
          >
            {registryNotice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{registryNotice.text}</span>
          </div>
        )}

        {/* 4-Pillar Self-Check + Self-Signature Card */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Pontos de Leitura Obrigatória ({completedPillarsCount}/{TRAINING_PILLARS.length})
              </span>
              {completedPillarsCount < TRAINING_PILLARS.length && (
                <button
                  type="button"
                  onClick={handleMarkAllPillarsRead}
                  className="text-[11px] font-semibold text-[var(--primary-color)] hover:underline cursor-pointer"
                >
                  Marcar todos como lidos
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              {TRAINING_PILLARS.map((pillar) => {
                const checked = Boolean(readPillars[pillar.id]);
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => handleTogglePillar(pillar.id)}
                    className={`flex w-full items-start gap-2 rounded-lg border p-2 text-left transition-colors cursor-pointer ${
                      checked
                        ? 'border-[var(--brand-border-soft)] bg-[var(--bg-surface)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--primary-color)]'
                    }`}
                  >
                    <span
                      style={checked ? { backgroundColor: 'var(--primary-color)' } : undefined}
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-transparent text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-app)]'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[11px] font-bold text-[var(--text-primary)]">
                        {pillar.title}
                      </span>
                      <span className="block text-[10px] leading-snug text-[var(--text-secondary)]">
                        {pillar.summary}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between gap-3 rounded-xl border border-[var(--brand-border-soft)] bg-[var(--brand-soft-tint)] p-3.5">
            {currentUser ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <UserCheck className="h-4 w-4 text-[var(--primary-color)]" />
                      Sua Confirmação ({currentUser.fullName})
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--primary-color)]">
                      {currentUser.registration}
                    </span>
                  </div>

                  {currentUserAck ? (
                    <div className="rounded-lg border border-emerald-300 bg-emerald-50/85 p-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                      <p className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        Leitura confirmada em{' '}
                        {new Date(currentUserAck.acknowledgedAt).toLocaleString('pt-BR')}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px]">
                        Protocolo Comprobatório: <strong>{currentUserAck.signatureCode}</strong>
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      Confirme abaixo que leu todo o guia acima e entendeu sem dúvidas como manter
                      o claviculário físico sincronizado com o ClaviTech.
                    </p>
                  )}

                  <label className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-[11px] text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={declarationChecked}
                      onChange={(e) => setDeclarationChecked(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary-color)]"
                    />
                    <span>
                      Declaro que li integralmente as orientações de organização física do
                      claviculário e compreendi <strong>sem dúvidas</strong> todas as regras de
                      harmonia entre os ganchos físicos e o sistema.
                    </span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleSelfConfirm}
                  style={{ backgroundColor: 'var(--primary-color)' }}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  {currentUserAck
                    ? 'Renovar Minha Confirmação de Leitura'
                    : 'Confirmar Leitura e Gerar Protocolo'}
                </button>
              </>
            ) : (
              <div className="flex h-full flex-col justify-center space-y-2 text-xs text-[var(--text-secondary)]">
                <p className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                  <Lock className="h-4 w-4 text-[var(--primary-color)]" />
                  Assinatura Direta com PIN na Tabela Abaixo
                </p>
                <p className="leading-relaxed">
                  Qualquer operador cadastrado na lista abaixo pode clicar em{' '}
                  <strong>&quot;Assinar c/ PIN&quot;</strong> ao lado do próprio nome para registrar
                  a comprovação de leitura e entendimento sem precisar trocar de sessão.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* All Registered Operators Compliance Roster */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-muted)] p-0.5">
              {(
                [
                  { id: 'all', label: `Todos Cadastrados (${totalOpsCount})` },
                  { id: 'confirmed', label: `Confirmados (${confirmedCount})` },
                  { id: 'pending', label: `Pendentes (${totalOpsCount - confirmedCount})` },
                ] as const
              ).map((f) => {
                const active = teamFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTeamFilter(f.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {isAdmin && confirmedCount > 0 && (
              <div className="flex items-center gap-1.5">
                {!confirmResetCycle ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetCycle(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Nova Rodada de Reciclagem
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] dark:border-amber-800 dark:bg-amber-950/50">
                    <span className="font-semibold text-amber-900 dark:text-amber-200">
                      Zerar confirmações atuais?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const res = keyVaultEngine.resetPhysicalOrgTrainingAcks(
                          currentUser?.fullName ?? 'Administrador',
                        );
                        setConfirmResetCycle(false);
                        setRegistryNotice({ type: 'success', text: res.message });
                      }}
                      className="rounded bg-amber-600 px-2 py-0.5 font-bold text-white cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetCycle(false)}
                      className="rounded px-1.5 py-0.5 font-semibold text-[var(--text-secondary)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-app)] text-[11px] font-semibold text-[var(--text-secondary)]">
                  <th className="px-3.5 py-2.5">Operador Cadastrado</th>
                  <th className="px-3.5 py-2.5">Perfil / Escala</th>
                  <th className="px-3.5 py-2.5">Status da Leitura</th>
                  <th className="px-3.5 py-2.5">Protocolo & Data/Hora</th>
                  <th className="px-3.5 py-2.5 text-right">Comprovação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {filteredOperators.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-xs text-[var(--text-secondary)]"
                    >
                      Nenhum operador encontrado neste filtro.
                    </td>
                  </tr>
                ) : (
                  filteredOperators.map((op) => {
                    const ack = ackByOperatorId.get(op.id);
                    const isPinOpen = pinTargetOpId === op.id;
                    return (
                      <tr key={op.id} className="hover:bg-[var(--bg-app)]/60">
                        <td className="px-3.5 py-2.5">
                          <span className="block font-bold text-[var(--text-primary)]">
                            {op.fullName}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {op.registration}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              op.role === 'Administrador'
                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : 'bg-[var(--brand-soft)] text-[var(--primary-color)]'
                            }`}
                          >
                            {op.role}
                          </span>
                          <span className="mt-0.5 block text-[10px] text-[var(--text-secondary)]">
                            {op.shift}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          {ack ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              Leitura Confirmada
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Pendente
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] tabular-nums">
                          {ack ? (
                            <div>
                              <span className="block font-bold text-[var(--text-primary)]">
                                {ack.signatureCode}
                              </span>
                              <span className="block text-[10px] text-[var(--text-secondary)]">
                                {new Date(ack.acknowledgedAt).toLocaleString('pt-BR')} ·{' '}
                                {ack.recordedBy}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[var(--text-secondary)]">—</span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          {isPinOpen ? (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <input
                                type="password"
                                inputMode="numeric"
                                value={pinInput}
                                onChange={(e) => setPinInput(e.target.value)}
                                placeholder="PIN pessoal"
                                aria-label={`PIN de ${op.fullName}`}
                                className="w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleConfirmWithPin(op, false)}
                                style={{ backgroundColor: 'var(--primary-color)' }}
                                className="rounded-lg px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                              >
                                Assinar
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  title="Registrar treinamento presencial supervisionado pelo Administrador"
                                  onClick={() => handleConfirmWithPin(op, true)}
                                  className="rounded-lg border border-indigo-300 bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 cursor-pointer"
                                >
                                  Presencial
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setPinTargetOpId(null);
                                  setPinInput('');
                                }}
                                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setPinTargetOpId(op.id);
                                setPinInput('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                            >
                              <ClipboardCheck className="h-3 w-3" />
                              {ack ? 'Revalidar c/ PIN' : 'Assinar c/ PIN'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Printable White-Paper Ata Comprobatória Portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            id="training-proof-print-sheet"
            aria-hidden="true"
            className="hidden bg-white p-8 text-slate-900"
          >
            <div className="mb-6 flex items-center justify-between border-b-2 border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                {state.companyLogo ? (
                  <img
                    src={state.companyLogo}
                    alt={cleanCompany || 'Logotipo'}
                    className="h-10 max-w-[140px] object-contain"
                  />
                ) : (
                  <span className="font-display text-lg font-extrabold text-slate-900">
                    ClaviTech
                  </span>
                )}
                <div>
                  <h1 className="text-lg font-bold text-slate-900">
                    Ata Comprobatória de Treinamento — Organização Física do Claviculário
                  </h1>
                  <p className="text-xs text-slate-600">
                    {cleanCompany ? `${cleanCompany} · ` : ''}Guia Oficial v
                    {PHYSICAL_ORG_TRAINING_VERSION} · Emitido em{' '}
                    {new Date().toLocaleString('pt-BR')}
                  </p>
                </div>
              </div>
              <div className="text-right font-mono text-xs">
                <p className="font-bold text-slate-900">
                  Conformidade: {confirmedCount}/{totalOpsCount} ({compliancePct}%)
                </p>
                <p className="text-slate-600">
                  {cabinets.length} gabinetes · {state.keys.length} chaves
                </p>
              </div>
            </div>

            <p className="mb-4 text-xs leading-relaxed text-slate-700">
              Os operadores listados abaixo declaram ter lido integralmente as diretrizes de
              organização física do claviculário (correspondência 1:1 entre gancho físico e Slot no
              sistema, padronização de etiquetas QR/Tag RFID/colar laranja em chaves críticas,
              conferência física em auditoria e substituição no slot original) e compreendido sem
              dúvidas os procedimentos operacionais.
            </p>

            <table className="w-full border-collapse border border-slate-300 text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-800">
                  <th className="border border-slate-300 px-3 py-2">Operador</th>
                  <th className="border border-slate-300 px-3 py-2">Matrícula</th>
                  <th className="border border-slate-300 px-3 py-2">Perfil</th>
                  <th className="border border-slate-300 px-3 py-2">Status</th>
                  <th className="border border-slate-300 px-3 py-2">Data/Hora</th>
                  <th className="border border-slate-300 px-3 py-2">Protocolo / Método</th>
                </tr>
              </thead>
              <tbody>
                {activeOperators.map((op) => {
                  const ack = ackByOperatorId.get(op.id);
                  return (
                    <tr key={`print-${op.id}`}>
                      <td className="border border-slate-300 px-3 py-2 font-semibold">
                        {op.fullName}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-mono">
                        {op.registration}
                      </td>
                      <td className="border border-slate-300 px-3 py-2">{op.role}</td>
                      <td className="border border-slate-300 px-3 py-2 font-bold">
                        {ack ? 'CONFIRMADO (Sem dúvidas)' : 'PENDENTE'}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-mono">
                        {ack ? new Date(ack.acknowledgedAt).toLocaleString('pt-BR') : '—'}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-mono">
                        {ack ? `${ack.signatureCode} (${ack.recordedBy})` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>,
          document.body,
        )}
    </div>
  );
};
