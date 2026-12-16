import { isGarageFloor } from './floorIdentity';
import { buildCabinetIds, DEFAULT_STRUCTURE_CONFIG, formatOverdueDuration, matchesKeySearch, matchesTokensInText } from './keyVaultEngine';
import type {
  AuditActionType,
  AuditLogEntry,
  KeyReservation,
  KeyVaultState,
  OperatorAccessRole,
  VaultKey,
} from '../types/keyVault';

export type DashboardPeriod = 'today' | '24h' | '7d' | 'all';
export type DashboardBuildingScope = 'todos' | 'sede' | 'garagem';

export interface HourlyFlowBucket {
  hour: number;
  label: string;
  pickups: number;
  returns: number;
  reservations: number;
  total: number;
}

export interface CabinetOccupancyItem {
  cabinet: string;
  total: number;
  available: number;
  inUse: number;
  reserved: number;
  overdue: number;
  lost: number;
  utilizationPct: number;
}

export interface FloorActivityItem {
  floor: string;
  totalKeys: number;
  activeCount: number;
  overdueCount: number;
  movementCount: number;
}

export interface TopKeyItem {
  key: VaultKey;
  count: number;
  activeNow: boolean;
}

export interface DepartmentDemandItem {
  department: string;
  totalLoans: number;
  activeLoans: number;
  overdueLoans: number;
}

export interface CriticalWatchItem {
  reservation: KeyReservation;
  key: VaultKey;
  urgency: 'overdue' | 'due-soon' | 'in-use' | 'awaiting-pickup';
  minutesDelta: number;
  statusLabel: string;
}

export interface OperationalRadarInsight {
  id: string;
  severity: 'critical' | 'warning' | 'nominal';
  title: string;
  detail: string;
  actionTarget?: 'operador' | 'servers' | 'losses';
}

export interface DashboardTimelineEntry {
  id: string;
  timestamp: string;
  action: AuditActionType;
  keyCode: string;
  slotFormatted: string;
  summary: string;
  actorLabel: string;
  isSensitiveAdminEvent: boolean;
}

export interface FlowComparisonItem {
  label: string;
  pickups: number;
  returns: number;
  activeCount: number;
  overdueCount: number;
  total: number;
}

export interface RecentOccurrenceItem {
  id: string;
  type: 'overdue' | 'loss';
  timestamp: string;
  keyCode: string;
  roomName: string;
  floor: string;
  severityLabel: string;
  detail: string;
  reservationId?: string;
}

export interface DashboardMetricsResult {
  kpis: {
    totalKeys: number;
    availableKeys: number;
    inUseKeys: number;
    reservedKeys: number;
    overdueKeys: number;
    lostKeys: number;
    occupancyPct: number;
    periodMovements: number;
    periodPickups: number;
    periodReturns: number;
    periodReservations: number;
    onTimeRatePct: number;
    completedCount: number;
    avgLoanDurationMinutes: number | null;
    dueSoonCount: number;
    chargesToday: number;
  };
  hourlyFlow: HourlyFlowBucket[];
  cabinetOccupancy: CabinetOccupancyItem[];
  topFloors: FloorActivityItem[];
  topKeys: TopKeyItem[];
  topDepartments: DepartmentDemandItem[];
  sectorFlow: FlowComparisonItem[];
  floorFlow: FlowComparisonItem[];
  recentOccurrences: RecentOccurrenceItem[];
  criticalWatchlist: CriticalWatchItem[];
  insights: OperationalRadarInsight[];
  timeline: DashboardTimelineEntry[];
}

const SENSITIVE_AUDIT_ACTIONS = new Set<AuditActionType>([
  'GESTÃO_OPERADOR',
  'BACKUP_SISTEMA',
  'COBRANÇA',
  'PERDA_SUBSTITUIÇÃO',
  'CADASTRO_CHAVE',
  'EDIÇÃO_CHAVE',
  'EXCLUSÃO_CHAVE',
]);

function getPeriodStartMs(period: DashboardPeriod, nowMs: number): number {
  if (period === 'all') return 0;
  if (period === 'today') {
    const start = new Date(nowMs);
    start.setHours(0, 0, 0, 0);
    return start.getTime();
  }
  if (period === '24h') return nowMs - 24 * 60 * 60_000;
  return nowMs - 7 * 24 * 60 * 60_000;
}

function matchesBuildingScope(floor: string, scope: DashboardBuildingScope): boolean {
  if (scope === 'todos') return true;
  const garage = isGarageFloor(floor);
  return scope === 'garagem' ? garage : !garage;
}

export function formatMinutesAsDuration(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) return '—';
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}min`;
}

function sanitizeAuditDetailsForOperator(log: AuditLogEntry): string {
  if (log.action === 'RESERVA') {
    return 'Reserva registrada e aprovada no sistema.';
  }
  if (log.action === 'LIBERAÇÃO') {
    return `Chave retirada para uso (Slot ${log.slotFormatted}).`;
  }
  if (log.action === 'DEVOLUÇÃO') {
    return `Devolução confirmada no claviculário (Slot ${log.slotFormatted}).`;
  }
  if (log.action === 'PRORROGAÇÃO') {
    return 'Prazo de devolução prorrogado pela operação.';
  }
  if (log.action === 'CANCELAMENTO') {
    return 'Agendamento cancelado antes da retirada.';
  }
  if (log.action === 'ATRASO') {
    return 'Prazo de devolução excedido após tolerância configurada.';
  }
  return 'Movimentação registrada.';
}

export function computeDashboardMetrics(
  state: KeyVaultState,
  params: {
    period: DashboardPeriod;
    buildingScope: DashboardBuildingScope;
    searchQuery: string;
    role: OperatorAccessRole;
    nowMs?: number;
  },
): DashboardMetricsResult {
  const nowMs = params.nowMs ?? Date.now();
  const periodStartMs = getPeriodStartMs(params.period, nowMs);
  const isAdmin = params.role === 'Administrador';
  const query = params.searchQuery.trim();

  const keysById = new Map<string, VaultKey>();
  state.keys.forEach((k) => keysById.set(k.id, k));

  const scopedKeys = state.keys.filter((k) => {
    if (!matchesBuildingScope(k.floor, params.buildingScope)) return false;
    if (query && !matchesKeySearch(k, query)) return false;
    return true;
  });
  const scopedKeyIds = new Set(scopedKeys.map((k) => k.id));
  const scopedKeyCodes = new Set(scopedKeys.map((k) => k.code.toUpperCase()));

  const totalKeys = scopedKeys.length;
  const availableKeys = scopedKeys.filter((k) => k.status === 'Disponível').length;
  const inUseKeys = scopedKeys.filter((k) => k.status === 'Em Uso').length;
  const reservedKeys = scopedKeys.filter((k) => k.status === 'Reservada').length;
  const overdueKeys = scopedKeys.filter((k) => k.status === 'Atrasada').length;
  const lostKeys = scopedKeys.filter((k) => k.status === 'Substituída/Perdida').length;

  const activeTotal = inUseKeys + reservedKeys + overdueKeys;
  const occupancyPct = totalKeys > 0 ? Math.round((activeTotal / totalKeys) * 100) : 0;

  const scopedReservations = state.reservations.filter((r) => {
    const key = keysById.get(r.keyId);
    if (!key) return false;
    if (!matchesBuildingScope(key.floor, params.buildingScope)) return false;
    if (query) {
      const matchKey = scopedKeyIds.has(key.id);
      const matchReq = isAdmin
        ? matchesTokensInText(`${r.requester.fullName} ${r.requester.department} ${r.requester.registration}`, query)
        : matchesTokensInText(r.requester.department, query);
      if (!matchKey && !matchReq) return false;
    }
    return true;
  });

  const periodReservationsList = scopedReservations.filter(
    (r) => new Date(r.createdAt).getTime() >= periodStartMs,
  );
  const periodPickupsList = scopedReservations.filter(
    (r) => r.actualPickupAt && new Date(r.actualPickupAt).getTime() >= periodStartMs,
  );
  const periodReturnsList = scopedReservations.filter(
    (r) => r.returnedAt && new Date(r.returnedAt).getTime() >= periodStartMs,
  );

  const periodReservations = periodReservationsList.length;
  const periodPickups = periodPickupsList.length;
  const periodReturns = periodReturnsList.length;
  const periodMovements = periodReservations + periodPickups + periodReturns;

  // On-time SLA & average loan duration from returned loans (period or all fallback)
  const completedLoans = (periodReturnsList.length > 0 ? periodReturnsList : scopedReservations).filter(
    (r) => r.status === 'Devolvida' && r.returnedAt && r.dueAt,
  );
  const toleranceMs = (state.overdueToleranceMinutes ?? 15) * 60_000;
  let onTimeCount = 0;
  let durationSumMins = 0;
  let durationSamples = 0;

  completedLoans.forEach((r) => {
    const retMs = new Date(r.returnedAt!).getTime();
    const dueMs = new Date(r.dueAt).getTime();
    if (retMs <= dueMs + toleranceMs) onTimeCount += 1;
    if (r.actualPickupAt) {
      const startMs = new Date(r.actualPickupAt).getTime();
      if (retMs > startMs) {
        durationSumMins += (retMs - startMs) / 60_000;
        durationSamples += 1;
      }
    }
  });

  const onTimeRatePct =
    completedLoans.length > 0 ? Math.round((onTimeCount / completedLoans.length) * 100) : 100;
  const avgLoanDurationMinutes =
    durationSamples > 0 ? durationSumMins / durationSamples : null;

  // Hourly breakdown (00h..23h)
  const hourlyFlow: HourlyFlowBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}h`,
    pickups: 0,
    returns: 0,
    reservations: 0,
    total: 0,
  }));

  periodReservationsList.forEach((r) => {
    const h = new Date(r.createdAt).getHours();
    if (hourlyFlow[h]) {
      hourlyFlow[h].reservations += 1;
      hourlyFlow[h].total += 1;
    }
  });
  periodPickupsList.forEach((r) => {
    const h = new Date(r.actualPickupAt!).getHours();
    if (hourlyFlow[h]) {
      hourlyFlow[h].pickups += 1;
      hourlyFlow[h].total += 1;
    }
  });
  periodReturnsList.forEach((r) => {
    const h = new Date(r.returnedAt!).getHours();
    if (hourlyFlow[h]) {
      hourlyFlow[h].returns += 1;
      hourlyFlow[h].total += 1;
    }
  });

  // Cabinet Occupancy
  const structCfg = state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
  const cabinetIds = buildCabinetIds(structCfg.cabinetCount);
  const cabinetOccupancy: CabinetOccupancyItem[] = cabinetIds
    .map((cabinet) => {
      const cabKeys = scopedKeys.filter((k) => k.cabinet === cabinet);
      const total = cabKeys.length;
      const available = cabKeys.filter((k) => k.status === 'Disponível').length;
      const inUse = cabKeys.filter((k) => k.status === 'Em Uso').length;
      const reserved = cabKeys.filter((k) => k.status === 'Reservada').length;
      const overdue = cabKeys.filter((k) => k.status === 'Atrasada').length;
      const lost = cabKeys.filter((k) => k.status === 'Substituída/Perdida').length;
      const busy = inUse + reserved + overdue;
      return {
        cabinet,
        total,
        available,
        inUse,
        reserved,
        overdue,
        lost,
        utilizationPct: total > 0 ? Math.round((busy / total) * 100) : 0,
      };
    })
    .filter((c) => c.total > 0);

  // Critical Watchlist (Overdue -> Due Soon <= 30min -> In Use -> Approved awaiting pickup)
  const criticalWatchlist: CriticalWatchItem[] = [];
  let dueSoonCount = 0;

  scopedReservations.forEach((r) => {
    const key = keysById.get(r.keyId);
    if (!key) return;

    if (r.status === 'Atrasada') {
      const diffMins = Math.max(1, Math.round((nowMs - new Date(r.dueAt).getTime()) / 60_000));
      criticalWatchlist.push({
        reservation: r,
        key,
        urgency: 'overdue',
        minutesDelta: diffMins,
        statusLabel: `Atraso de ${formatOverdueDuration(r.dueAt, nowMs)}`,
      });
    } else if (r.status === 'Em Uso') {
      const remainingMins = Math.round((new Date(r.dueAt).getTime() - nowMs) / 60_000);
      if (remainingMins <= 30) dueSoonCount += 1;
      criticalWatchlist.push({
        reservation: r,
        key,
        urgency: remainingMins <= 30 ? 'due-soon' : 'in-use',
        minutesDelta: remainingMins,
        statusLabel:
          remainingMins <= 0
            ? 'Vencendo (em tolerância)'
            : remainingMins <= 60
              ? `Vence em ${remainingMins}min`
              : `Devolução às ${new Date(r.dueAt).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`,
      });
    } else if (r.status === 'Aprovada') {
      const minsToPickup = Math.round((new Date(r.pickupAt).getTime() - nowMs) / 60_000);
      criticalWatchlist.push({
        reservation: r,
        key,
        urgency: 'awaiting-pickup',
        minutesDelta: minsToPickup,
        statusLabel:
          minsToPickup <= 0
            ? 'Retirada liberada agora'
            : `Retirada às ${new Date(r.pickupAt).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}`,
      });
    }
  });

  const urgencyOrder: Record<CriticalWatchItem['urgency'], number> = {
    overdue: 0,
    'due-soon': 1,
    'in-use': 2,
    'awaiting-pickup': 3,
  };
  criticalWatchlist.sort((a, b) => {
    if (urgencyOrder[a.urgency] !== urgencyOrder[b.urgency]) {
      return urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
    }
    if (a.urgency === 'overdue') return b.minutesDelta - a.minutesDelta;
    return a.minutesDelta - b.minutesDelta;
  });

  // Floor activity breakdown
  const floorMap = new Map<string, FloorActivityItem>();
  scopedKeys.forEach((k) => {
    const existing = floorMap.get(k.floor) ?? {
      floor: k.floor,
      totalKeys: 0,
      activeCount: 0,
      overdueCount: 0,
      movementCount: 0,
    };
    existing.totalKeys += 1;
    if (k.status === 'Em Uso' || k.status === 'Reservada' || k.status === 'Atrasada') {
      existing.activeCount += 1;
    }
    if (k.status === 'Atrasada') existing.overdueCount += 1;
    floorMap.set(k.floor, existing);
  });
  scopedReservations.forEach((r) => {
    const key = keysById.get(r.keyId);
    if (!key) return;
    const entry = floorMap.get(key.floor);
    if (entry) entry.movementCount += 1;
  });

  const topFloors = Array.from(floorMap.values())
    .sort((a, b) => {
      if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
      if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
      return b.movementCount - a.movementCount;
    })
    .slice(0, 6);

  // Top most requested keys
  const keyUsageCount = new Map<string, number>();
  scopedReservations.forEach((r) => {
    keyUsageCount.set(r.keyId, (keyUsageCount.get(r.keyId) ?? 0) + 1);
  });
  const topKeys: TopKeyItem[] = Array.from(keyUsageCount.entries())
    .map(([keyId, count]) => {
      const key = keysById.get(keyId);
      if (!key) return null;
      return {
        key,
        count,
        activeNow: key.status !== 'Disponível',
      };
    })
    .filter((item): item is TopKeyItem => Boolean(item))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Department demand
  const deptMap = new Map<string, DepartmentDemandItem>();
  scopedReservations.forEach((r) => {
    const dept = r.requester.department || 'Geral';
    const item = deptMap.get(dept) ?? {
      department: dept,
      totalLoans: 0,
      activeLoans: 0,
      overdueLoans: 0,
    };
    item.totalLoans += 1;
    if (r.status === 'Em Uso' || r.status === 'Aprovada') item.activeLoans += 1;
    if (r.status === 'Atrasada') item.overdueLoans += 1;
    deptMap.set(dept, item);
  });
  const topDepartments = Array.from(deptMap.values())
    .sort((a, b) => b.totalLoans - a.totalLoans)
    .slice(0, 5);

  // Timeline (strictly filtered for Operador vs Administrador)
  const chargesToday = state.auditLogs.filter(
    (l) => l.action === 'COBRANÇA' && new Date(l.timestamp).getTime() >= periodStartMs,
  ).length;

  const timeline: DashboardTimelineEntry[] = state.auditLogs
    .filter((log) => {
      if (new Date(log.timestamp).getTime() < periodStartMs) return false;
      const isSensitive = SENSITIVE_AUDIT_ACTIONS.has(log.action);
      if (!isAdmin && isSensitive) return false;

      if (query) {
        const keyMatched = scopedKeyCodes.has(log.keyCode.toUpperCase());
        const textMatched = isAdmin
          ? matchesTokensInText(`${log.keyCode} ${log.actorName} ${log.requesterName} ${log.details}`, query)
          : matchesTokensInText(`${log.keyCode} ${log.action}`, query);
        if (!keyMatched && !textMatched) return false;
      }
      return true;
    })
    .slice(0, 40)
    .map((log) => {
      const isSensitive = SENSITIVE_AUDIT_ACTIONS.has(log.action);
      return {
        id: log.id,
        timestamp: log.timestamp,
        action: log.action,
        keyCode: log.keyCode,
        slotFormatted: log.slotFormatted,
        summary: isAdmin ? log.details : sanitizeAuditDetailsForOperator(log),
        actorLabel: isAdmin
          ? `${log.actorName}${log.requesterName && log.requesterName !== '—' ? ` · ${log.requesterName}` : ''}`
          : 'Operação do Claviculário',
        isSensitiveAdminEvent: isSensitive,
      };
    });

  // Rule-based intelligent insights
  const insights: OperationalRadarInsight[] = [];

  if (overdueKeys > 0) {
    insights.push({
      id: 'insight-overdue',
      severity: 'critical',
      title: `${overdueKeys} chave(s) com devolução em atraso crítico`,
      detail: isAdmin
        ? 'Acompanhe o dossiê de cobrança abaixo ou dispare notificação imediata pelos servidores configurados.'
        : 'Priorize o recebimento na aba Operador ou notifique a equipe responsável pela cobrança.',
      actionTarget: 'operador',
    });
  }

  if (dueSoonCount > 0) {
    insights.push({
      id: 'insight-duesoon',
      severity: 'warning',
      title: `${dueSoonCount} devolução(ões) vencendo nos próximos 30 minutos`,
      detail:
        'Acompanhe o retorno preventivo na fila de Devoluções ou prorrogue o prazo em +1h caso não haja reserva seguinte.',
      actionTarget: 'operador',
    });
  }

  if (reservedKeys > 0) {
    insights.push({
      id: 'insight-awaiting',
      severity: 'nominal',
      title: `${reservedKeys} reserva(s) aprovada(s) aguardando retirada`,
      detail:
        state.requireQrCodeForMovement ?? true
          ? 'Retirada condicionada à leitura do QR Code da chave e conferência do PIN.'
          : 'Prontas para liberação imediata no balcão do claviculário.',
      actionTarget: 'operador',
    });
  }

  if (isAdmin) {
    const activeServersCount = [
      state.notificationServers?.smtp.enabled,
      state.notificationServers?.whatsapp.enabled,
      state.notificationServers?.webhook.enabled,
      state.notificationServers?.sms.enabled,
    ].filter(Boolean).length;

    if (activeServersCount === 0) {
      insights.push({
        id: 'insight-servers-off',
        severity: 'warning',
        title: 'Nenhum servidor de cobrança externo ativado',
        detail:
          'Configure SMTP, WhatsApp, Webhook ou SMS em Servidores de Cobrança para automatizar alertas de atraso.',
        actionTarget: 'servers',
      });
    }

    if (lostKeys > 0) {
      insights.push({
        id: 'insight-losses',
        severity: 'warning',
        title: `${state.lossHistory.length} ocorrência(s) de extravio/substituição registrada(s)`,
        detail: 'Consulte a responsabilidade e trilha de substituição na auditoria administrativa.',
        actionTarget: 'losses',
      });
    }
  }

  if (insights.length === 0) {
    insights.push({
      id: 'insight-nominal',
      severity: 'nominal',
      title: 'Operação dentro da normalidade',
      detail: `${availableKeys} de ${totalKeys} chaves disponíveis e taxa de devolução pontual em ${onTimeRatePct}%.`,
    });
  }

  // Volume of Pickups & Returns by Sector / Department and by Floor
  const sectorFlowMap = new Map<string, FlowComparisonItem>();
  const floorFlowMap = new Map<string, FlowComparisonItem>();

  const ensureFlowItem = (map: Map<string, FlowComparisonItem>, label: string) => {
    const clean = label.trim() || 'Geral';
    let item = map.get(clean);
    if (!item) {
      item = { label: clean, pickups: 0, returns: 0, activeCount: 0, overdueCount: 0, total: 0 };
      map.set(clean, item);
    }
    return item;
  };

  scopedReservations.forEach((r) => {
    const key = keysById.get(r.keyId);
    if (!key) return;
    const deptLabel = r.requester.department || key.sector || 'Geral';
    const sectorEntry = ensureFlowItem(sectorFlowMap, deptLabel);
    const floorEntry = ensureFlowItem(floorFlowMap, key.floor);

    const hasPickup = Boolean(r.actualPickupAt && new Date(r.actualPickupAt).getTime() >= periodStartMs);
    const hasReturn = Boolean(r.returnedAt && new Date(r.returnedAt).getTime() >= periodStartMs);

    if (hasPickup) {
      sectorEntry.pickups += 1;
      floorEntry.pickups += 1;
    }
    if (hasReturn) {
      sectorEntry.returns += 1;
      floorEntry.returns += 1;
    }
    if (r.status === 'Em Uso' || r.status === 'Aprovada') {
      sectorEntry.activeCount += 1;
      floorEntry.activeCount += 1;
    }
    if (r.status === 'Atrasada') {
      sectorEntry.overdueCount += 1;
      floorEntry.overdueCount += 1;
    }
    sectorEntry.total = sectorEntry.pickups + sectorEntry.returns;
    floorEntry.total = floorEntry.pickups + floorEntry.returns;
  });

  const sectorFlow = Array.from(sectorFlowMap.values())
    .filter((item) => item.total > 0 || item.activeCount > 0 || item.overdueCount > 0)
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return b.activeCount + b.overdueCount - (a.activeCount + a.overdueCount);
    })
    .slice(0, 7);

  const floorFlow = Array.from(floorFlowMap.values())
    .filter((item) => item.total > 0 || item.activeCount > 0 || item.overdueCount > 0)
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return b.activeCount + b.overdueCount - (a.activeCount + a.overdueCount);
    })
    .slice(0, 7);

  // Recent Critical Occurrences (Active Overdue Keys + Loss History)
  const overdueOccurrences: RecentOccurrenceItem[] = criticalWatchlist
    .filter((item) => item.urgency === 'overdue')
    .map((item) => ({
      id: `occ-overdue-${item.reservation.id}`,
      type: 'overdue',
      timestamp: item.reservation.dueAt,
      keyCode: item.key.code,
      roomName: item.key.name,
      floor: item.key.floor,
      severityLabel: item.statusLabel,
      detail: isAdmin
        ? `${item.reservation.requester.fullName} · ${item.reservation.requester.department}`
        : `Setor ${item.reservation.requester.department} · Devolução em atraso crítico`,
      reservationId: item.reservation.id,
    }));

  const lossOccurrences: RecentOccurrenceItem[] = state.lossHistory
    .filter((loss) => {
      if (!matchesBuildingScope(loss.floor, params.buildingScope)) return false;
      if (query) {
        return matchesTokensInText(
          `${loss.oldKeyCode} ${loss.newKeyCode} ${loss.floor} ${loss.reason}`,
          query,
        );
      }
      return true;
    })
    .slice(0, 6)
    .map((loss) => ({
      id: `occ-loss-${loss.id}`,
      type: 'loss',
      timestamp: loss.recordedAt,
      keyCode: `${loss.oldKeyCode} → ${loss.newKeyCode}`,
      roomName: `Gabinete ${loss.cabinet} · Slot ${loss.slotFormatted}`,
      floor: loss.floor,
      severityLabel: 'Extravio / Substituição',
      detail: isAdmin
        ? `${loss.responsiblePerson.fullName} (${loss.responsiblePerson.registration}) — ${loss.reason}`
        : 'Chave substituída e tag reemitida no claviculário.',
    }));

  const recentOccurrences = [...overdueOccurrences, ...lossOccurrences].slice(0, 8);

  return {
    kpis: {
      totalKeys,
      availableKeys,
      inUseKeys,
      reservedKeys,
      overdueKeys,
      lostKeys,
      occupancyPct,
      periodMovements,
      periodPickups,
      periodReturns,
      periodReservations,
      onTimeRatePct,
      completedCount: completedLoans.length,
      avgLoanDurationMinutes,
      dueSoonCount,
      chargesToday,
    },
    hourlyFlow,
    cabinetOccupancy,
    topFloors,
    topKeys,
    topDepartments,
    sectorFlow,
    floorFlow,
    recentOccurrences,
    criticalWatchlist,
    insights,
    timeline,
  };
}
