import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Lock,
  Search,
  Server,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  computeDashboardMetrics,
  formatMinutesAsDuration,
  type DashboardBuildingScope,
  type DashboardPeriod,
} from '../services/dashboardAnalytics';
import {
  DEFAULT_NOTIFICATION_SERVERS_CONFIG,
  formatOverdueDuration,
  keyVaultEngine,
  renderCollectionTemplate,
} from '../services/keyVaultEngine';
import {
  dispatchOverdueNotification,
  fetchServerNotificationStatus,
} from '../services/notificationClient';
import { soundAlert } from '../services/soundAlert';
import type {
  KeyVaultState,
  NotificationDispatchLogEntry,
  OperatorUser,
  PortalRole,
} from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { KeyHistoryDrawer, resolveKeyForHistory } from './KeyHistoryDrawer';
import { OverdueChargeDrawer } from './OverdueChargeDrawer';
import { TablePagination, type PageSizeOption } from './TablePagination';

interface OperationalDashboardProps {
  state: KeyVaultState;
  currentUser: OperatorUser;
  onNavigatePortal: (portal: PortalRole) => void;
}

type WatchFilter = 'all' | 'overdue' | 'due-soon' | 'in-use' | 'awaiting-pickup';
type ChartView = 'flow' | 'hourly';
type FlowDimension = 'sector' | 'floor';
type ExecutiveListTab = 'top-keys' | 'occurrences' | 'cabinets';
type BottomFeedTab = 'all' | 'movements' | 'alerts' | 'governance';

export const OperationalDashboard: React.FC<OperationalDashboardProps> = ({
  state,
  currentUser,
  onNavigatePortal,
}) => {
  const isAdmin = currentUser.role === 'Administrador';

  const [period, setPeriod] = useState<DashboardPeriod>('today');
  const [buildingScope, setBuildingScope] = useState<DashboardBuildingScope>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [chartView, setChartView] = useState<ChartView>('flow');
  const [flowDimension, setFlowDimension] = useState<FlowDimension>('sector');
  const [executiveTab, setExecutiveTab] = useState<ExecutiveListTab>('top-keys');
  const [watchFilter, setWatchFilter] = useState<WatchFilter>('all');
  const [watchPage, setWatchPage] = useState(1);
  const [watchPageSize, setWatchPageSize] = useState<PageSizeOption>(15);
  const [bottomTab, setBottomTab] = useState<BottomFeedTab>('all');
  const [timelinePage, setTimelinePage] = useState(1);
  const [timelinePageSize, setTimelinePageSize] = useState<PageSizeOption>(15);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const debouncedSearch = useDebouncedValue(searchQuery, 180);

  // Admin-only privacy shield, charge drawer & live server telemetry
  const [maskSensitiveInView, setMaskSensitiveInView] = useState(false);
  const [recentServerLogs, setRecentServerLogs] = useState<NotificationDispatchLogEntry[]>([]);
  const [chargingId, setChargingId] = useState<string | null>(null);
  const [chargeDrawerResId, setChargeDrawerResId] = useState<string | null>(null);
  const [historyKeyId, setHistoryKeyId] = useState<string | null>(null);
  const [dashboardNotice, setDashboardNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    fetchServerNotificationStatus().then((res) => {
      if (active && res.ok && res.snapshot) {
        setRecentServerLogs(res.snapshot.recentLogs);
      }
    });
    return () => {
      active = false;
    };
  }, [isAdmin, state.auditLogs.length]);

  const metrics = useMemo(
    () =>
      computeDashboardMetrics(state, {
        period,
        buildingScope,
        searchQuery: debouncedSearch,
        role: currentUser.role,
        nowMs,
      }),
    [state, period, buildingScope, debouncedSearch, currentUser.role, nowMs],
  );

  const showSensitiveData = isAdmin && !maskSensitiveInView;

  const activeChargeDrawerData = useMemo(() => {
    if (!chargeDrawerResId || !isAdmin) return null;
    const reservation = state.reservations.find((r) => r.id === chargeDrawerResId) ?? null;
    if (!reservation) return null;
    const keyItem = state.keys.find((k) => k.id === reservation.keyId) ?? null;
    if (!keyItem) return null;
    return { reservation, keyItem };
  }, [chargeDrawerResId, isAdmin, state.reservations, state.keys]);

  const historyKey = useMemo(
    () => (historyKeyId ? state.keys.find((k) => k.id === historyKeyId) ?? null : null),
    [historyKeyId, state.keys],
  );

  const openHistoryByCode = (code: string) => {
    const found = resolveKeyForHistory(state.keys, state.lossHistory, code);
    if (found) setHistoryKeyId(found.id);
  };

  const handleExportPeriodCsv = () => {
    const { csvContent, rowCount } = keyVaultEngine.exportFilteredReportCsv({
      period,
      buildingScope,
      searchQuery,
      isAdmin,
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `relatorio-clavitech-${period}-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    soundAlert.playSuccessChime();
    setDashboardNotice({
      type: 'success',
      text: `Relatório CSV exportado com ${rowCount} registro(s) do período selecionado.`,
    });
  };

  const activeFlowItems = useMemo(
    () => (flowDimension === 'sector' ? metrics.sectorFlow : metrics.floorFlow),
    [flowDimension, metrics.sectorFlow, metrics.floorFlow],
  );

  const maxFlowValue = useMemo(() => {
    let maxVal = 1;
    for (const item of activeFlowItems) {
      maxVal = Math.max(maxVal, item.pickups, item.returns);
    }
    return maxVal;
  }, [activeFlowItems]);

  const filteredWatchlist = useMemo(() => {
    return metrics.criticalWatchlist.filter((item) => {
      if (watchFilter === 'all') return true;
      return item.urgency === watchFilter;
    });
  }, [metrics.criticalWatchlist, watchFilter]);

  useEffect(() => {
    setWatchPage(1);
  }, [watchFilter, debouncedSearch, period, buildingScope, watchPageSize]);

  const paginatedWatchlist = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filteredWatchlist.length / watchPageSize));
    const safePage = Math.min(watchPage, totalPages);
    const start = (safePage - 1) * watchPageSize;
    return filteredWatchlist.slice(start, start + watchPageSize);
  }, [filteredWatchlist, watchPage, watchPageSize]);

  const filteredTimeline = useMemo(() => {
    return metrics.timeline.filter((entry) => {
      if (bottomTab === 'all' || bottomTab === 'governance') return true;
      if (bottomTab === 'movements') {
        return (
          entry.action === 'RESERVA' ||
          entry.action === 'LIBERAÇÃO' ||
          entry.action === 'DEVOLUÇÃO' ||
          entry.action === 'PRORROGAÇÃO'
        );
      }
      return (
        entry.action === 'ATRASO' ||
        entry.action === 'COBRANÇA' ||
        entry.action === 'PERDA_SUBSTITUIÇÃO' ||
        entry.action === 'CANCELAMENTO'
      );
    });
  }, [metrics.timeline, bottomTab]);

  useEffect(() => {
    setTimelinePage(1);
  }, [bottomTab, debouncedSearch, period, buildingScope, timelinePageSize]);

  const paginatedTimeline = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filteredTimeline.length / timelinePageSize));
    const safePage = Math.min(timelinePage, totalPages);
    const start = (safePage - 1) * timelinePageSize;
    return filteredTimeline.slice(start, start + timelinePageSize);
  }, [filteredTimeline, timelinePage, timelinePageSize]);

  const adminTeamStats = useMemo(() => {
    if (!isAdmin) return null;
    const activeOps = state.operators.filter((o) => o.active);
    return {
      total: state.operators.length,
      active: activeOps.length,
      inactiveCount: state.operators.length - activeOps.length,
      adminsCount: activeOps.filter((o) => o.role === 'Administrador').length,
      opsCount: activeOps.filter((o) => o.role === 'Operador').length,
    };
  }, [isAdmin, state.operators]);

  const activeServersList = useMemo(() => {
    if (!isAdmin) return [];
    const cfg = state.notificationServers ?? DEFAULT_NOTIFICATION_SERVERS_CONFIG;
    return [
      { id: 'smtp', label: 'E-mail (SMTP)', active: cfg.smtp.enabled, target: cfg.smtp.host || 'Não configurado' },
      { id: 'whatsapp', label: 'WhatsApp API', active: cfg.whatsapp.enabled, target: cfg.whatsapp.provider },
      { id: 'webhook', label: 'Webhook HTTP', active: cfg.webhook.enabled, target: cfg.webhook.endpointUrl || 'Não configurado' },
      { id: 'sms', label: 'Gateway SMS', active: cfg.sms.enabled, target: cfg.sms.provider },
    ];
  }, [isAdmin, state.notificationServers]);

  const handleAdminChargeFromDashboard = async (reservationId: string) => {
    if (!isAdmin) return;
    const updatedRes = keyVaultEngine.chargeOverdueRequester(
      reservationId,
      `${currentUser.fullName} (${currentUser.registration})`,
    );
    if (!updatedRes) return;

    const targetKey = state.keys.find((k) => k.id === updatedRes.keyId);
    const serverCfg = state.notificationServers ?? DEFAULT_NOTIFICATION_SERVERS_CONFIG;
    const overdueDuration = formatOverdueDuration(updatedRes.dueAt);
    const dueFormatted = new Date(updatedRes.dueAt).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    const vars = {
      nome: updatedRes.requester.fullName,
      matricula: updatedRes.requester.registration,
      chave: targetKey?.code ?? updatedRes.keyId,
      sala: targetKey?.name ?? '',
      andar: targetKey?.floor ?? '',
      atraso: overdueDuration,
      prazo: dueFormatted,
    };

    setChargingId(reservationId);
    try {
      const dispatchRes = await dispatchOverdueNotification({
        requester: updatedRes.requester,
        key: {
          code: targetKey?.code ?? updatedRes.keyId,
          name: targetKey?.name ?? 'Chave',
          floor: targetKey?.floor ?? '',
          cabinet: targetKey?.cabinet ?? '',
          slotFormatted: targetKey?.slotFormatted ?? '',
        },
        dueAt: updatedRes.dueAt,
        overdueDuration,
        chargeCount: updatedRes.chargeCount,
        isAutomatic: false,
        subjectText: renderCollectionTemplate(serverCfg.smtp.subjectTemplate, vars),
        messageText: renderCollectionTemplate(serverCfg.policy.messageTemplate, vars),
      });

      if (dispatchRes.recentLogs) {
        setRecentServerLogs(dispatchRes.recentLogs);
      }
      soundAlert.playSuccessChime();
      setDashboardNotice({
        type: dispatchRes.ok || dispatchRes.noServersConfigured ? 'success' : 'error',
        text: dispatchRes.summary,
      });
    } finally {
      setChargingId(null);
    }
  };

  const maxHourlyTotal = useMemo(
    () => Math.max(1, ...metrics.hourlyFlow.map((h) => h.total)),
    [metrics.hourlyFlow],
  );
  const activeHourBucket =
    hoveredHour !== null
      ? metrics.hourlyFlow[hoveredHour]
      : [...metrics.hourlyFlow].sort((a, b) => b.total - a.total)[0];

  return (
    <div className="space-y-5">
      {/* Header & Executive Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary-color)]">
              {isAdmin ? <ShieldCheck className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}
              {isAdmin ? 'Visão Executiva' : 'Visão Operacional'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isAdmin
                ? 'Indicadores gerenciais, fluxo e auditoria'
                : 'Dados sensíveis de solicitantes restritos à Administração'}
            </span>
          </div>

          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] [text-wrap:balance]">
            Dashboard Executivo
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setMaskSensitiveInView((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {maskSensitiveInView ? (
                <>
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                  Exibir Dados
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5 shrink-0" />
                  Ocultar Dados
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleExportPeriodCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            Exportar Relatório (CSV)
          </button>

          <button
            type="button"
            onClick={() => onNavigatePortal('operador')}
            style={{ backgroundColor: 'var(--primary-color)' }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            Ir para Claviculário
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigatePortal('administrador')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Administração
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {dashboardNotice && (
        <div
          className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
            dashboardNotice.type === 'success'
              ? 'border-[var(--brand-border-soft)] bg-[var(--brand-soft)] text-[#0F172A] dark:bg-[var(--bg-surface)] dark:text-[var(--text-primary)]'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300'
          }`}
        >
          <span>{dashboardNotice.text}</span>
          <button
            type="button"
            onClick={() => setDashboardNotice(null)}
            className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Unified Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Período de análise"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-muted)] p-1"
          >
            {(
              [
                { id: 'today', label: 'Hoje' },
                { id: '24h', label: '24h' },
                { id: '7d', label: '7 dias' },
                { id: 'all', label: 'Todo histórico' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  period === opt.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filtro por prédio"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-muted)] p-1"
          >
            {(
              [
                { id: 'todos', label: 'Todos os Prédios' },
                { id: 'sede', label: 'Edifício Sede' },
                { id: 'garagem', label: 'Garagem & Praça' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBuildingScope(opt.id)}
                style={buildingScope === opt.id ? { backgroundColor: 'var(--primary-color)' } : undefined}
                className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  buildingScope === opt.id
                    ? 'text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              showSensitiveData
                ? 'Filtrar chave, andar, setor ou solicitante...'
                : 'Filtrar chave, andar ou setor...'
            }
            aria-label="Filtrar painel"
            className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-9 pr-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
          />
        </div>
      </div>

      {/* ROW 1: 4 EXECUTIVE KPI CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Chaves Disponíveis
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-3xl font-bold text-[var(--primary-color)] tabular-nums">
                {metrics.kpis.availableKeys}
              </span>
              <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                / {metrics.kpis.totalKeys}
              </span>
            </div>
            <p className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
              Ocupação {metrics.kpis.occupancyPct}% · Pontualidade {metrics.kpis.onTimeRatePct}%
            </p>
          </div>
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--primary-color)]" />
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Em Uso Atual
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold text-[var(--text-primary)] tabular-nums">
                {metrics.kpis.inUseKeys}
              </span>
              {metrics.kpis.reservedKeys > 0 && (
                <span className="font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  +{metrics.kpis.reservedKeys} res.
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
              {metrics.kpis.periodPickups} ret. · {metrics.kpis.periodReturns} dev. · Média{' '}
              {formatMinutesAsDuration(metrics.kpis.avgLoanDurationMinutes)}
            </p>
          </div>
          <KeyRound className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
        </div>

        <div
          className={`rounded-2xl border bg-[var(--bg-surface)] p-5 flex items-start justify-between gap-3 ${
            metrics.kpis.overdueKeys > 0
              ? 'border-red-300 dark:border-red-900/70'
              : 'border-[var(--border-subtle)]'
          }`}
        >
          <div className="space-y-1 min-w-0">
            <span
              className={`text-xs font-semibold ${
                metrics.kpis.overdueKeys > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Em Atraso
            </span>
            <div className="flex items-baseline gap-2">
              <span
                className={`font-mono text-3xl font-bold tabular-nums ${
                  metrics.kpis.overdueKeys > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {metrics.kpis.overdueKeys}
              </span>
              {metrics.kpis.dueSoonCount > 0 && (
                <span className="font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  {metrics.kpis.dueSoonCount} vence ≤30m
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
              {metrics.kpis.overdueKeys > 0
                ? 'Cobrança imediata recomendada'
                : 'Nenhuma devolução vencida'}
            </p>
          </div>
          <AlertTriangle
            className={`h-5 w-5 shrink-0 ${
              metrics.kpis.overdueKeys > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-[var(--text-secondary)]'
            }`}
          />
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Perdidas / Manutenção
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold text-[var(--text-primary)] tabular-nums">
                {metrics.kpis.lostKeys}
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                ({state.lossHistory.length} histórico)
              </span>
            </div>
            <p className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
              Tags substituídas / bloqueadas
            </p>
          </div>
          <Wrench className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        </div>
      </div>

      {/* ROW 2: 2 CLEAN VISUAL BLOCKS (Chart + Executive Highlights) */}
      <div className="grid gap-5 lg:grid-cols-12 items-stretch">
        {/* Visual Block 1 (7 cols): Flow by Sector/Floor OR Hourly Rhythm */}
        <section className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                  {chartView === 'flow'
                    ? 'Volume de Retiradas e Devoluções'
                    : 'Ritmo de Movimentação por Hora'}
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {chartView === 'flow'
                  ? `Comparativo operacional por ${flowDimension === 'sector' ? 'setor solicitante' : 'andar do edifício'}.`
                  : 'Distribuição horária de retiradas, devoluções e reservas.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-muted)] p-1">
                <button
                  type="button"
                  onClick={() => setChartView('flow')}
                  style={chartView === 'flow' ? { backgroundColor: 'var(--primary-color)' } : undefined}
                  className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    chartView === 'flow'
                      ? 'text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Setor / Andar
                </button>
                <button
                  type="button"
                  onClick={() => setChartView('hourly')}
                  style={chartView === 'hourly' ? { backgroundColor: 'var(--primary-color)' } : undefined}
                  className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    chartView === 'hourly'
                      ? 'text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Por Hora
                </button>
              </div>

              {chartView === 'flow' && (
                <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-muted)] p-1">
                  <button
                    type="button"
                    onClick={() => setFlowDimension('sector')}
                    className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      flowDimension === 'sector'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Setor
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlowDimension('floor')}
                    className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      flowDimension === 'floor'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Andar
                  </button>
                </div>
              )}
            </div>
          </div>

          {chartView === 'flow' ? (
            activeFlowItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)] p-8 text-center text-xs text-[var(--text-secondary)]">
                Sem movimentações registradas para este filtro no período selecionado.
              </div>
            ) : (
              <div className="space-y-3.5">
                {activeFlowItems.map((item) => {
                  const pickupPct = Math.round((item.pickups / maxFlowValue) * 100);
                  const returnPct = Math.round((item.returns / maxFlowValue) * 100);
                  return (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--text-primary)] truncate">
                          {item.label}
                        </span>
                        <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                          <span>
                            <strong className="text-[var(--primary-color)]">{item.pickups}</strong> ret.
                          </span>
                          <span>·</span>
                          <span>
                            <strong className="text-sky-600 dark:text-sky-400">{item.returns}</strong> dev.
                          </span>
                          {item.overdueCount > 0 && (
                            <span className="text-red-600 dark:text-red-400 font-bold">
                              · {item.overdueCount} atr.
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${item.pickups > 0 ? Math.max(5, pickupPct) : 0}%`,
                              backgroundColor: 'var(--primary-color)',
                            }}
                          />
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div
                            className="h-full rounded-full bg-sky-500 transition-all duration-300"
                            style={{
                              width: `${item.returns > 0 ? Math.max(5, returnPct) : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-3">
              {activeHourBucket && (
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                  <span className="font-bold text-[var(--text-primary)]">
                    {hoveredHour !== null ? `Hora ${activeHourBucket.label}` : `Horário de pico ${activeHourBucket.label}`}
                  </span>
                  <span>
                    {activeHourBucket.pickups} ret. · {activeHourBucket.returns} dev. ·{' '}
                    {activeHourBucket.reservations} res.
                  </span>
                </div>
              )}

              <svg
                viewBox="0 0 720 190"
                className="w-full h-48 select-none"
                role="img"
                aria-label="Gráfico horário de retiradas, devoluções e reservas"
              >
                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = 152 - ratio * 132;
                  return (
                    <line
                      key={ratio}
                      x1={8}
                      y1={y}
                      x2={712}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                  );
                })}
                <line x1={8} y1={152} x2={712} y2={152} stroke="var(--border-subtle)" strokeWidth={1} />

                {metrics.hourlyFlow.map((bucket, idx) => {
                  const slotWidth = 700 / 24;
                  const x = 10 + idx * slotWidth;
                  const barWidth = 18;
                  const barX = x + (slotWidth - barWidth) / 2;
                  const chartHeight = 132;

                  const pickupH = (bucket.pickups / maxHourlyTotal) * chartHeight;
                  const returnH = (bucket.returns / maxHourlyTotal) * chartHeight;
                  const reserveH = (bucket.reservations / maxHourlyTotal) * chartHeight;

                  const yPickup = 152 - pickupH;
                  const yReturn = yPickup - returnH;
                  const yReserve = yReturn - reserveH;
                  const isHovered = hoveredHour === idx;

                  return (
                    <g
                      key={bucket.hour}
                      onMouseEnter={() => setHoveredHour(idx)}
                      onMouseLeave={() => setHoveredHour(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={x}
                        y={10}
                        width={slotWidth}
                        height={150}
                        rx={4}
                        fill={isHovered ? 'var(--bg-muted)' : 'transparent'}
                      />
                      {bucket.total === 0 && (
                        <rect
                          x={barX}
                          y={149}
                          width={barWidth}
                          height={3}
                          rx={1.5}
                          fill="var(--border-subtle)"
                        />
                      )}
                      {bucket.pickups > 0 && (
                        <rect
                          x={barX}
                          y={yPickup}
                          width={barWidth}
                          height={Math.max(2, pickupH)}
                          rx={2}
                          fill="var(--primary-color)"
                        />
                      )}
                      {bucket.returns > 0 && (
                        <rect
                          x={barX}
                          y={yReturn}
                          width={barWidth}
                          height={Math.max(2, returnH)}
                          rx={2}
                          fill="#0284C7"
                        />
                      )}
                      {bucket.reservations > 0 && (
                        <rect
                          x={barX}
                          y={yReserve}
                          width={barWidth}
                          height={Math.max(2, reserveH)}
                          rx={2}
                          fill="#D97706"
                        />
                      )}
                      {idx % 2 === 0 && (
                        <text
                          x={barX + barWidth / 2}
                          y={172}
                          textAnchor="middle"
                          fontSize={10}
                          fill={isHovered ? 'var(--text-primary)' : 'var(--text-secondary)'}
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight={isHovered ? 700 : 500}
                        >
                          {String(bucket.hour).padStart(2, '0')}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: 'var(--primary-color)' }}
                />
                Retiradas ({metrics.kpis.periodPickups})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-500" />
                Devoluções ({metrics.kpis.periodReturns})
              </span>
              {chartView === 'hourly' && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#D97706]" />
                  Reservas ({metrics.kpis.periodReservations})
                </span>
              )}
            </div>
            <span className="font-mono text-[11px] tabular-nums">
              {chartView === 'flow'
                ? `${activeFlowItems.length} ${flowDimension === 'sector' ? 'setores' : 'andares'}`
                : `${metrics.kpis.totalKeys} chaves no filtro`}
            </span>
          </div>
        </section>

        {/* Visual Block 2 (5 cols): Executive List — Chaves Mais Movimentadas, Ocorrências & Gabinetes */}
        <section className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">
                Painel Executivo
              </h2>

              <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-muted)] p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setExecutiveTab('top-keys')}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    executiveTab === 'top-keys'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Flame className="h-3 w-3 text-[var(--primary-color)]" />
                  Movimentadas
                </button>
                <button
                  type="button"
                  onClick={() => setExecutiveTab('occurrences')}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    executiveTab === 'occurrences'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <AlertTriangle className="h-3 w-3 text-red-500" />
                  Ocorrências ({metrics.recentOccurrences.length})
                </button>
                <button
                  type="button"
                  onClick={() => setExecutiveTab('cabinets')}
                  className={`inline-flex min-h-[30px] items-center rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    executiveTab === 'cabinets'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Gabinetes
                </button>
              </div>
            </div>

            {executiveTab === 'top-keys' && (
              metrics.topKeys.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)] p-6 text-center text-xs text-[var(--text-secondary)]">
                  Nenhuma movimentação de chave registrada até o momento.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {metrics.topKeys.map((item, idx) => (
                    <div key={item.key.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold"
                          style={
                            idx === 0
                              ? { backgroundColor: 'var(--brand-soft-tint)', color: 'var(--primary-color)' }
                              : undefined
                          }
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0 text-xs font-bold text-[var(--text-primary)]">
                            <button
                              type="button"
                              onClick={() => setHistoryKeyId(item.key.id)}
                              title={`Ver histórico e auditoria de ${item.key.code}`}
                              className="font-mono text-[var(--primary-color)] hover:underline shrink-0 cursor-pointer"
                            >
                              {item.key.code}
                            </button>
                            {item.key.isCritical && <CriticalKeyBadge compact />}
                            <span className="truncate">· {item.key.name}</span>
                          </div>
                          <p className="truncate text-[11px] text-[var(--text-secondary)]">
                            {item.key.floor} · Gab. {item.key.cabinet} · Slot {item.key.slotFormatted}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="block font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums">
                          {item.count} mov.
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            item.key.status === 'Disponível'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.key.status === 'Atrasada'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {item.key.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {executiveTab === 'occurrences' && (
              metrics.recentOccurrences.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)] p-6 text-center text-xs text-[var(--text-secondary)]">
                  Nenhuma perda ou atraso crítico registrado.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {metrics.recentOccurrences.map((occ) => (
                    <div key={occ.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`text-[11px] font-bold ${
                            occ.type === 'overdue'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {occ.type === 'overdue' ? 'Atraso Crítico' : 'Extravio / Substituição'}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-red-600 dark:text-red-400 tabular-nums">
                          {occ.severityLabel}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 text-xs font-bold text-[var(--text-primary)]">
                          <button
                            type="button"
                            onClick={() => openHistoryByCode(occ.keyCode)}
                            title={`Ver histórico e auditoria de ${occ.keyCode}`}
                            className="font-mono text-[var(--primary-color)] hover:underline shrink-0 cursor-pointer"
                          >
                            {occ.keyCode}
                          </button>
                          {resolveKeyForHistory(state.keys, state.lossHistory, occ.keyCode)?.isCritical && (
                            <CriticalKeyBadge compact />
                          )}
                          <span className="truncate">· {occ.roomName}</span>
                        </div>
                        {isAdmin && occ.type === 'overdue' && occ.reservationId && (
                          <button
                            type="button"
                            onClick={() => setChargeDrawerResId(occ.reservationId!)}
                            className="shrink-0 text-[11px] font-semibold text-red-600 hover:underline dark:text-red-400 cursor-pointer"
                          >
                            Cobrar
                          </button>
                        )}
                      </div>

                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {showSensitiveData || occ.type === 'overdue' ? occ.detail : 'Registro protegido — clique para auditoria'}
                      </p>
                    </div>
                  ))}
                </div>
              )
            )}

            {executiveTab === 'cabinets' && (
              <div className="space-y-3">
                {metrics.cabinetOccupancy.map((cab) => {
                  const inUsePct = cab.total > 0 ? (cab.inUse / cab.total) * 100 : 0;
                  const resPct = cab.total > 0 ? (cab.reserved / cab.total) * 100 : 0;
                  const overduePct = cab.total > 0 ? (cab.overdue / cab.total) * 100 : 0;
                  return (
                    <div key={cab.cabinet} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="font-semibold text-[var(--text-primary)]">
                          Gabinete {cab.cabinet}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {cab.available}/{cab.total} livres · {cab.utilizationPct}% ocupação
                        </span>
                      </div>
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                        {overduePct > 0 && (
                          <div style={{ width: `${overduePct}%` }} className="bg-red-500" />
                        )}
                        {inUsePct > 0 && (
                          <div style={{ width: `${inUsePct}%` }} className="bg-sky-500" />
                        )}
                        {resPct > 0 && (
                          <div style={{ width: `${resPct}%` }} className="bg-amber-500" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>
              {executiveTab === 'top-keys'
                ? 'Chaves com maior giro no período'
                : executiveTab === 'occurrences'
                  ? 'Atrasos ativos e perdas recentes'
                  : 'Capacidade por gabinete'}
            </span>
            <button
              type="button"
              onClick={() => onNavigatePortal('operador')}
              className="font-semibold text-[var(--primary-color)] hover:underline cursor-pointer"
            >
              Ver Operação
            </button>
          </div>
        </section>
      </div>

      {/* ROW 3: MONITOR DE PRAZOS E CHAVES EM CIRCULAÇÃO (FULL WIDTH — NO HORIZONTAL OR VERTICAL SCROLLBARS) */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="p-5 sm:px-6 sm:pt-6 sm:pb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">
              Monitor de Prazos e Chaves em Circulação
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Ordenado por criticidade: atrasos ativos, devoluções iminentes, em uso e retiradas agendadas.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-muted)] p-1 shrink-0">
            {(
              [
                { id: 'all', label: `Tudo (${metrics.criticalWatchlist.length})` },
                { id: 'overdue', label: 'Atraso' },
                { id: 'due-soon', label: '≤30m' },
                { id: 'in-use', label: 'Em Uso' },
                { id: 'awaiting-pickup', label: 'Retirada' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setWatchFilter(tab.id)}
                className={`min-h-[30px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  watchFilter === tab.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredWatchlist.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-xs text-[var(--text-secondary)]">
              Nenhuma movimentação ativa encontrada para este filtro no momento.
            </p>
          </div>
        ) : (
          <>
            <table className="w-full table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                  <th className="w-[42%] py-3 pl-5 sm:pl-6 pr-3">Chave / Local</th>
                  <th className="w-[33%] py-3 px-3">
                    {showSensitiveData ? 'Solicitante / Setor' : 'Setor Responsável'}
                  </th>
                  <th className="w-[25%] py-3 pl-3 pr-5 sm:pr-6 text-right">Prazo / Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {paginatedWatchlist.map(({ reservation, key, urgency, statusLabel }) => (
                  <tr key={reservation.id} className="hover:bg-[var(--bg-app)]/70">
                    <td className="py-3 pl-5 sm:pl-6 pr-3 align-middle">
                      <div className="flex items-center gap-1.5 min-w-0 font-semibold text-[var(--text-primary)]">
                        <button
                          type="button"
                          onClick={() => setHistoryKeyId(key.id)}
                          title={`Ver histórico e auditoria de ${key.code}`}
                          className="font-mono text-[var(--primary-color)] hover:underline shrink-0 cursor-pointer"
                        >
                          {key.code}
                        </button>
                        {key.isCritical && <CriticalKeyBadge compact />}
                        <span className="truncate">· {key.name}</span>
                      </div>
                      <div className="truncate font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {key.floor} · Gab. {key.cabinet} · Slot {key.slotFormatted}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-middle">
                      {showSensitiveData ? (
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--text-primary)]">
                            {reservation.requester.fullName}
                          </div>
                          <div className="truncate font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {reservation.requester.registration} · {reservation.requester.department}
                          </div>
                        </div>
                      ) : (
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--text-primary)]">
                            {reservation.requester.department}
                          </div>
                          <div className="truncate text-[11px] text-[var(--text-secondary)]">
                            Identificação protegida
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="py-3 pl-3 pr-5 sm:pr-6 align-middle text-right">
                      <div className="flex items-center justify-end gap-2.5">
                        <span
                          className={`truncate font-mono font-bold tabular-nums ${
                            urgency === 'overdue'
                              ? 'text-red-600 dark:text-red-400'
                              : urgency === 'due-soon'
                                ? 'text-amber-600 dark:text-amber-400'
                                : urgency === 'in-use'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-[var(--primary-color)]'
                          }`}
                        >
                          {statusLabel}
                        </span>
                        {isAdmin && urgency === 'overdue' && (
                          <button
                            type="button"
                            onClick={() => setChargeDrawerResId(reservation.id)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 whitespace-nowrap cursor-pointer"
                          >
                            <BellRing className="h-3 w-3 shrink-0" />
                            Cobrar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <TablePagination
              totalItems={filteredWatchlist.length}
              currentPage={watchPage}
              pageSize={watchPageSize}
              itemLabel="registros ativos"
              onPageChange={setWatchPage}
              onPageSizeChange={setWatchPageSize}
            />
          </>
        )}
      </section>

      {/* ROW 4: LINHA DO TEMPO & GOVERNANÇA CONSOLIDADA */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="p-5 sm:px-6 sm:pt-6 sm:pb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">
              Linha do Tempo Operacional
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {showSensitiveData
                ? 'Movimentações, cobranças e governança administrativa no período.'
                : 'Fluxo de retiradas, devoluções, reservas e prazos no período.'}
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-muted)] p-1 shrink-0">
            {(
              [
                { id: 'all', label: 'Tudo' },
                { id: 'movements', label: 'Movimentações' },
                { id: 'alerts', label: 'Alertas e Atrasos' },
                ...(isAdmin ? ([{ id: 'governance', label: 'Equipe & Servidores' }] as const) : []),
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBottomTab(tab.id)}
                className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  bottomTab === tab.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {bottomTab === 'governance' && isAdmin ? (
          <div className="p-5 sm:p-6 grid gap-6 lg:grid-cols-2">
            {adminTeamStats && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[var(--primary-color)]" />
                    <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                      Equipe e Permissões
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                    {adminTeamStats.active}/{adminTeamStats.total} ativos
                  </span>
                </div>

                <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] py-3 text-center">
                  <div className="px-1.5">
                    <span className="block font-mono text-lg font-bold text-[var(--text-primary)] tabular-nums">
                      {adminTeamStats.adminsCount}
                    </span>
                    <span className="block truncate text-[10px] sm:text-[11px] text-[var(--text-secondary)]">Administradores</span>
                  </div>
                  <div className="px-1.5">
                    <span className="block font-mono text-lg font-bold text-[var(--text-primary)] tabular-nums">
                      {adminTeamStats.opsCount}
                    </span>
                    <span className="block truncate text-[10px] sm:text-[11px] text-[var(--text-secondary)]">Operadores</span>
                  </div>
                  <div className="px-1.5">
                    <span className="block font-mono text-lg font-bold text-[var(--text-secondary)] tabular-nums">
                      {adminTeamStats.inactiveCount}
                    </span>
                    <span className="block truncate text-[10px] sm:text-[11px] text-[var(--text-secondary)]">Inativos</span>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-[var(--primary-color)]" />
                  <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Servidores de Cobrança
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {metrics.kpis.chargesToday} cobranças · {recentServerLogs.length} envios
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] px-4 text-xs">
                {activeServersList.map((srv) => (
                  <div key={srv.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--text-primary)]">{srv.label}</span>
                      <span className="block font-mono text-[11px] text-[var(--text-secondary)] truncate">
                        {showSensitiveData ? srv.target : 'Destino ocultado'}
                      </span>
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap shrink-0 ${
                        srv.active
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {srv.active ? 'Ativo' : 'Desativado'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : filteredTimeline.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
            Nenhum evento operacional registrado para o recorte selecionado.
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--border-subtle)] px-5 sm:px-6">
              {paginatedTimeline.map((entry) => {
                const resolvedKey = resolveKeyForHistory(
                  state.keys,
                  state.lossHistory,
                  entry.keyCode,
                );
                return (
                  <div
                    key={entry.id}
                    className="py-2.5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span
                          className={`font-mono font-bold ${
                            entry.action === 'ATRASO' || entry.action === 'PERDA_SUBSTITUIÇÃO'
                              ? 'text-red-600 dark:text-red-400'
                              : entry.action === 'LIBERAÇÃO' || entry.action === 'DEVOLUÇÃO'
                                ? 'text-[var(--primary-color)]'
                                : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {entry.action}
                        </span>
                        <span aria-hidden="true" className="text-[var(--text-secondary)]">
                          ·
                        </span>
                        {resolvedKey ? (
                          <button
                            type="button"
                            onClick={() => openHistoryByCode(entry.keyCode)}
                            title={`Ver histórico e auditoria de ${entry.keyCode}`}
                            className="font-mono font-semibold text-[var(--primary-color)] hover:underline cursor-pointer"
                          >
                            {entry.keyCode}
                          </button>
                        ) : (
                          <span className="font-mono font-semibold text-[var(--text-primary)]">
                            {entry.keyCode}
                          </span>
                        )}
                        {resolvedKey?.isCritical && <CriticalKeyBadge compact />}
                        <span aria-hidden="true" className="text-[var(--text-secondary)]">
                          ·
                        </span>
                        <span className="text-[var(--text-secondary)] truncate">
                          {showSensitiveData ? entry.actorLabel : 'Fluxo operacional'}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)] truncate">
                        {showSensitiveData || !entry.isSensitiveAdminEvent
                          ? entry.summary
                          : 'Evento administrativo restrito'}
                      </p>
                    </div>

                    <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {new Date(entry.timestamp).toLocaleString('pt-BR')}
                    </span>
                  </div>
                );
              })}
            </div>

            <TablePagination
              totalItems={filteredTimeline.length}
              currentPage={timelinePage}
              pageSize={timelinePageSize}
              itemLabel="eventos"
              onPageChange={setTimelinePage}
              onPageSizeChange={setTimelinePageSize}
            />
          </>
        )}
      </section>

      {!isAdmin && (
        <div className="flex items-center gap-2.5 px-1 text-xs text-[var(--text-secondary)]">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>
            Contatos de solicitantes, cobranças e servidores são visíveis apenas para perfis{' '}
            <strong className="text-[var(--text-primary)]">Administrador</strong>.
          </span>
        </div>
      )}

      {/* Admin Overdue Charge Drawer */}
      <OverdueChargeDrawer
        isOpen={Boolean(activeChargeDrawerData)}
        reservation={activeChargeDrawerData?.reservation ?? null}
        keyItem={activeChargeDrawerData?.keyItem ?? null}
        auditLogs={state.auditLogs}
        isSubmitting={Boolean(
          activeChargeDrawerData && chargingId === activeChargeDrawerData.reservation.id,
        )}
        onClose={() => setChargeDrawerResId(null)}
        onRegisterCharge={handleAdminChargeFromDashboard}
      />

      {/* Individual Key History & Audit Drawer */}
      <KeyHistoryDrawer
        isOpen={Boolean(historyKey)}
        keyItem={historyKey}
        state={state}
        maskSensitive={!showSensitiveData}
        onClose={() => setHistoryKeyId(null)}
      />
    </div>
  );
};
