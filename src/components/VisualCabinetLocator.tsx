import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  KeyRound,
  Lightbulb,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { getFloorIdentity } from '../services/floorIdentity';
import {
  buildBuildingFloors,
  buildCabinetMetaList,
  DEFAULT_STRUCTURE_CONFIG,
  formatOverdueDuration,
  formatSlot,
  keyVaultEngine,
  matchesEmptySlotSearch,
  matchesKeySearch,
} from '../services/keyVaultEngine';
import type { CabinetId, FloorName, KeyReservation, KeyVaultState, VaultKey } from '../types/keyVault';
import { AllocateSlotModal } from './AllocateSlotModal';
import { CabinetEmptySlot } from './CabinetEmptySlot';
import { CabinetKeyHookSlot } from './CabinetKeyHookSlot';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { ExpressSlotModal } from './ExpressSlotModal';
import { HelpTooltip } from './HelpTooltip';
import { KeyQrTagModal } from './KeyQrTagModal';
import { KeySlotActionModal } from './KeySlotActionModal';
import { PhysicalAuditReportModal } from './PhysicalAuditReportModal';

interface VisualCabinetLocatorProps {
  state: KeyVaultState;
  operatorLabel?: string;
  canAllocateSlots?: boolean;
  compactMode?: boolean;
  externalMatchKeyIds?: string[];
  onActionReturn?: (reservation: KeyReservation, key: VaultKey) => void;
  onActionRelease?: (reservation: KeyReservation, key: VaultKey) => void;
  onActionReportLoss?: (key: VaultKey) => void;
}

type AvailabilityFilter = 'all' | 'available' | 'unavailable' | 'maintenance' | 'unallocated';

interface EmptySlotItem {
  cabinet: CabinetId;
  slot: number;
  slotFormatted: string;
}

export const VisualCabinetLocator: React.FC<VisualCabinetLocatorProps> = ({
  state,
  operatorLabel = 'Operador de Plantão',
  canAllocateSlots = false,
  compactMode = false,
  externalMatchKeyIds,
  onActionReturn,
  onActionRelease,
  onActionReportLoss,
}) => {
  const [query, setQuery] = useState('');
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const [floorFilter, setFloorFilter] = useState<FloorName | 'Todos'>('Todos');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [activeCabinet, setActiveCabinet] = useState<CabinetId>('A');
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(state.highlightedSlotId);
  const [selectedEmptySlot, setSelectedEmptySlot] = useState<number | null>(null);
  const [qrTagKey, setQrTagKey] = useState<VaultKey | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<{
    keyId: string;
    rect: { top: number; bottom: number; left: number; width: number };
  } | null>(null);
  const [hoveredEmptySlot, setHoveredEmptySlot] = useState<{
    cabinet: CabinetId;
    slot: number;
    slotFormatted: string;
    rect: { top: number; bottom: number; left: number; width: number };
  } | null>(null);

  // Express Checkout Modal (for clicking any free slot)
  const [expressModalKeyId, setExpressModalKeyId] = useState<string | null>(null);
  // Key Action Modal (for clicking any occupied/reserved/overdue/lost key slot)
  const [actionModalKeyId, setActionModalKeyId] = useState<string | null>(null);
  // Allocate Key Modal (for clicking an unallocated slot as Admin)
  const [allocateSlotTarget, setAllocateSlotTarget] = useState<EmptySlotItem | null>(null);

  // Physical Audit Mode
  const [auditMode, setAuditMode] = useState<boolean>(false);
  const effectiveAuditMode = compactMode ? false : auditMode;
  const [discrepancyIds, setDiscrepancyIds] = useState<string[]>([]);
  const [auditReportOpen, setAuditReportOpen] = useState<boolean>(false);

  // Subtle operation feedback toast
  const [locatorToast, setLocatorToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setLocatorToast(msg);
  };

  useEffect(() => {
    if (!locatorToast) return;
    const t = window.setTimeout(() => setLocatorToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [locatorToast]);

  const structureConfig = state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
  const { sedeFloors, garageFloors, allFloors: floors } = useMemo(
    () => buildBuildingFloors(structureConfig),
    [structureConfig],
  );
  const cabinets = useMemo(
    () => buildCabinetMetaList(structureConfig, state.keys),
    [structureConfig, state.keys],
  );
  const effectiveFloorFilter =
    floorFilter !== 'Todos' && !floors.includes(floorFilter) ? 'Todos' : floorFilter;

  const activeReservationByKeyId = useMemo(() => {
    const map = new Map<string, KeyReservation>();
    for (const r of state.reservations) {
      if (r.status === 'Atrasada' || r.status === 'Em Uso' || r.status === 'Aprovada') {
        const existing = map.get(r.keyId);
        // Prioritize Atrasada > Em Uso > Aprovada
        if (
          !existing ||
          r.status === 'Atrasada' ||
          (r.status === 'Em Uso' && existing.status === 'Aprovada')
        ) {
          map.set(r.keyId, r);
        }
      }
    }
    return map;
  }, [state.reservations]);

  const maintenanceKeyIds = useMemo(() => {
    const set = new Set<string>();
    activeReservationByKeyId.forEach((res, keyId) => {
      if (res.isInternalMaintenance && (res.status === 'Em Uso' || res.status === 'Atrasada')) {
        set.add(keyId);
      }
    });
    return set;
  }, [activeReservationByKeyId]);

  // Keep discrepancies strictly synced to keys that are still 'Disponível'
  const validDiscrepancySet = useMemo(() => {
    const availableIds = new Set(
      state.keys.filter((k) => k.status === 'Disponível').map((k) => k.id),
    );
    return new Set(discrepancyIds.filter((id) => availableIds.has(id)));
  }, [discrepancyIds, state.keys]);

  const discrepantKeys = useMemo(
    () => state.keys.filter((k) => validDiscrepancySet.has(k.id)),
    [state.keys, validDiscrepancySet],
  );

  const allocatedBySlot = useMemo(() => {
    const map = new Map<number, VaultKey>();
    for (const k of state.keys) {
      map.set(k.slot, k);
    }
    return map;
  }, [state.keys]);

  const { unallocatedByCabinet, allUnallocatedSlots } = useMemo(() => {
    const byCab = new Map<CabinetId, EmptySlotItem[]>();
    const all: EmptySlotItem[] = [];
    for (const cab of cabinets) {
      const list: EmptySlotItem[] = [];
      for (let slot = cab.startSlot; slot <= cab.endSlot; slot++) {
        if (!allocatedBySlot.has(slot)) {
          const item: EmptySlotItem = {
            cabinet: cab.id,
            slot,
            slotFormatted: formatSlot(slot),
          };
          list.push(item);
          all.push(item);
        }
      }
      byCab.set(cab.id, list);
    }
    return { unallocatedByCabinet: byCab, allUnallocatedSlots: all };
  }, [cabinets, allocatedBySlot]);

  const debouncedQuery = query;

  useEffect(() => {
    if (!searchDropdownOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [searchDropdownOpen]);

  const externalMatchSet = useMemo(
    () => (externalMatchKeyIds && externalMatchKeyIds.length > 0 ? new Set(externalMatchKeyIds) : null),
    [externalMatchKeyIds],
  );

  const hasLocalFilter =
    debouncedQuery.trim().length > 0 ||
    effectiveFloorFilter !== 'Todos' ||
    availabilityFilter !== 'all';

  const hasActiveFilter = hasLocalFilter || externalMatchSet !== null;

  const matchingKeys = useMemo(() => {
    if (!hasActiveFilter) return [];
    if (availabilityFilter === 'unallocated') return [];
    return state.keys.filter((k) => {
      if (externalMatchSet && !externalMatchSet.has(k.id)) return false;
      if (effectiveFloorFilter !== 'Todos' && k.floor !== effectiveFloorFilter) return false;
      if (availabilityFilter === 'available' && k.status !== 'Disponível') return false;
      if (availabilityFilter === 'unavailable' && k.status === 'Disponível') return false;
      if (availabilityFilter === 'maintenance' && !maintenanceKeyIds.has(k.id)) return false;
      return matchesKeySearch(k, debouncedQuery);
    });
  }, [
    state.keys,
    debouncedQuery,
    effectiveFloorFilter,
    availabilityFilter,
    hasActiveFilter,
    externalMatchSet,
    maintenanceKeyIds,
  ]);

  const matchingEmptySlots = useMemo(() => {
    if (!hasActiveFilter) return [];
    if (effectiveFloorFilter !== 'Todos') return [];
    if (
      availabilityFilter === 'available' ||
      availabilityFilter === 'unavailable' ||
      availabilityFilter === 'maintenance'
    ) {
      return [];
    }
    if (availabilityFilter === 'unallocated') {
      return debouncedQuery.trim().length > 0
        ? allUnallocatedSlots.filter((s) => matchesEmptySlotSearch(s, debouncedQuery))
        : allUnallocatedSlots;
    }
    // When filter is 'all' and a query is typed, also match unallocated slots (e.g. "265" or "vago")
    if (debouncedQuery.trim().length > 0) {
      return allUnallocatedSlots.filter((s) => matchesEmptySlotSearch(s, debouncedQuery));
    }
    return [];
  }, [
    hasActiveFilter,
    effectiveFloorFilter,
    availabilityFilter,
    debouncedQuery,
    allUnallocatedSlots,
  ]);

  const matchingKeyIds = useMemo(() => new Set(matchingKeys.map((k) => k.id)), [matchingKeys]);
  const matchingEmptySlotNums = useMemo(
    () => new Set(matchingEmptySlots.map((s) => s.slot)),
    [matchingEmptySlots],
  );
  const totalMatchCount = matchingKeys.length + matchingEmptySlots.length;

  // Auto-focus cabinet when search/filters change and current cabinet has no matches
  useEffect(() => {
    if (!hasActiveFilter || totalMatchCount === 0) return;
    const inCurrent =
      matchingKeys.some((k) => k.cabinet === activeCabinet) ||
      matchingEmptySlots.some((s) => s.cabinet === activeCabinet);
    if (!inCurrent) {
      const nextCab = matchingKeys[0]?.cabinet ?? matchingEmptySlots[0]?.cabinet;
      if (nextCab) setActiveCabinet(nextCab);
    }
  }, [
    hasActiveFilter,
    totalMatchCount,
    matchingKeys,
    matchingEmptySlots,
    debouncedQuery,
    effectiveFloorFilter,
    availabilityFilter,
  ]);

  const displayedCabinet = useMemo(() => {
    if (cabinets.some((c) => c.id === activeCabinet)) return activeCabinet;
    return cabinets[0]?.id ?? 'A';
  }, [activeCabinet, cabinets]);

  const activeCabinetIndex = useMemo(() => {
    const idx = cabinets.findIndex((c) => c.id === displayedCabinet);
    return idx >= 0 ? idx : 0;
  }, [cabinets, displayedCabinet]);

  const prefersReducedMotion = useReducedMotion();
  const [inertiaState, setInertiaState] = useState<{
    cabId: CabinetId;
    direction: 'next' | 'prev';
    seq: number;
  } | null>(null);
  const [lockSeq, setLockSeq] = useState(0);
  const prevIndexRef = useRef<number>(activeCabinetIndex);
  const bayRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [viewportHeight, setViewportHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const prevIdx = prevIndexRef.current;
    if (prevIdx === activeCabinetIndex) return;

    const direction: 'next' | 'prev' = activeCabinetIndex < prevIdx ? 'prev' : 'next';
    prevIndexRef.current = activeCabinetIndex;
    setHoveredSlot(null);
    setHoveredEmptySlot(null);
    setLockSeq((s) => s + 1);
    setInertiaState((prev) => ({
      cabId: displayedCabinet,
      direction,
      seq: (prev?.seq ?? 0) + 1,
    }));

    const timer = window.setTimeout(() => {
      setInertiaState(null);
    }, 760);

    return () => window.clearTimeout(timer);
  }, [activeCabinetIndex, displayedCabinet]);

  useEffect(() => {
    const el = bayRefs.current[displayedCabinet];
    if (!el) return;

    const updateHeight = () => {
      const h = el.offsetHeight;
      if (h > 0) setViewportHeight(h);
    };

    updateHeight();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [displayedCabinet, state.keys.length, compactMode]);

  useEffect(() => {
    if (compactMode && (availabilityFilter === 'maintenance' || availabilityFilter === 'unallocated')) {
      setAvailabilityFilter('all');
    }
  }, [compactMode, availabilityFilter]);

  const handleSwitchCabinet = (cabId: CabinetId) => {
    if (cabId === displayedCabinet) return;
    setHoveredSlot(null);
    setHoveredEmptySlot(null);
    setActiveCabinet(cabId);
  };

  const cabinetStatsById = useMemo(() => {
    const map = new Map<
      CabinetId,
      {
        freeCount: number;
        totalCount: number;
        unallocatedCount: number;
        overdueCount: number;
        matchCount: number;
      }
    >();
    for (const cab of cabinets) {
      map.set(cab.id, {
        freeCount: 0,
        totalCount: 0,
        unallocatedCount: unallocatedByCabinet.get(cab.id)?.length ?? 0,
        overdueCount: 0,
        matchCount: 0,
      });
    }
    for (const k of state.keys) {
      const entry = map.get(k.cabinet);
      if (!entry) continue;
      entry.totalCount += 1;
      if (k.status === 'Disponível') entry.freeCount += 1;
      if (k.status === 'Atrasada') entry.overdueCount += 1;
      if (hasActiveFilter && matchingKeyIds.has(k.id)) entry.matchCount += 1;
    }
    if (hasActiveFilter) {
      for (const s of matchingEmptySlots) {
        const entry = map.get(s.cabinet);
        if (entry) entry.matchCount += 1;
      }
    }
    return map;
  }, [
    cabinets,
    unallocatedByCabinet,
    state.keys,
    hasActiveFilter,
    matchingKeyIds,
    matchingEmptySlots,
  ]);

  const activeKey = useMemo(() => {
    if (hasActiveFilter) {
      if (selectedKeyId && matchingKeyIds.has(selectedKeyId)) {
        return state.keys.find((k) => k.id === selectedKeyId) ?? null;
      }
      if (matchingKeys.length === 1 && matchingEmptySlots.length === 0) return matchingKeys[0];
      return null;
    }
    const id = selectedKeyId ?? state.highlightedSlotId;
    if (id) return state.keys.find((k) => k.id === id) ?? null;
    return null;
  }, [
    hasActiveFilter,
    matchingKeyIds,
    matchingKeys,
    matchingEmptySlots.length,
    selectedKeyId,
    state.highlightedSlotId,
    state.keys,
  ]);

  const activeEmptySlot = useMemo<EmptySlotItem | null>(() => {
    if (activeKey) return null;
    if (hasActiveFilter) {
      if (selectedEmptySlot !== null && matchingEmptySlotNums.has(selectedEmptySlot)) {
        return allUnallocatedSlots.find((s) => s.slot === selectedEmptySlot) ?? null;
      }
      if (matchingKeys.length === 0 && matchingEmptySlots.length === 1) {
        return matchingEmptySlots[0];
      }
      return null;
    }
    if (selectedEmptySlot !== null) {
      return allUnallocatedSlots.find((s) => s.slot === selectedEmptySlot) ?? null;
    }
    return null;
  }, [
    activeKey,
    hasActiveFilter,
    selectedEmptySlot,
    matchingEmptySlotNums,
    matchingKeys.length,
    matchingEmptySlots,
    allUnallocatedSlots,
  ]);

  const activeReservation = useMemo(() => {
    if (!activeKey) return null;
    return activeReservationByKeyId.get(activeKey.id) ?? null;
  }, [activeKey, activeReservationByKeyId]);

  const expressModalKey = useMemo(
    () => (expressModalKeyId ? state.keys.find((k) => k.id === expressModalKeyId) ?? null : null),
    [expressModalKeyId, state.keys],
  );

  const actionModalKey = useMemo(
    () => (actionModalKeyId ? state.keys.find((k) => k.id === actionModalKeyId) ?? null : null),
    [actionModalKeyId, state.keys],
  );

  const actionModalReservation = useMemo(
    () => (actionModalKey ? activeReservationByKeyId.get(actionModalKey.id) ?? null : null),
    [actionModalKey, activeReservationByKeyId],
  );

  const actionModalLossEntry = useMemo(
    () =>
      actionModalKey?.status === 'Substituída/Perdida'
        ? state.lossHistory.find(
            (l) => l.oldKeyId === actionModalKey.id || l.newKeyId === actionModalKey.id,
          ) ?? null
        : null,
    [actionModalKey, state.lossHistory],
  );

  const keysByCabinet = useMemo(() => {
    const map = new Map<CabinetId, VaultKey[]>();
    for (const cab of cabinets) {
      map.set(cab.id, []);
    }
    for (const k of state.keys) {
      const list = map.get(k.cabinet);
      if (list) list.push(k);
    }
    return map;
  }, [cabinets, state.keys]);

  const cabKeys = useMemo(
    () => keysByCabinet.get(displayedCabinet) ?? [],
    [keysByCabinet, displayedCabinet],
  );

  const cabFreeCount = useMemo(
    () => cabKeys.filter((k) => k.status === 'Disponível').length,
    [cabKeys],
  );

  const cabUnallocatedCount = useMemo(
    () => unallocatedByCabinet.get(displayedCabinet)?.length ?? 0,
    [unallocatedByCabinet, displayedCabinet],
  );

  const hoveredKeyData = useMemo(() => {
    if (!hoveredSlot) return null;
    const key = state.keys.find((k) => k.id === hoveredSlot.keyId);
    if (!key) return null;

    const isLedActive =
      !effectiveAuditMode &&
      (hasActiveFilter
        ? matchingKeyIds.has(key.id)
        : activeKey?.id === key.id || state.highlightedSlotId === key.id);

    const reservation = activeReservationByKeyId.get(key.id) ?? null;
    const isMaintenance = Boolean(
      reservation?.isInternalMaintenance &&
        (reservation.status === 'Em Uso' || reservation.status === 'Atrasada'),
    );
    const isDiscrepancy = effectiveAuditMode && validDiscrepancySet.has(key.id);

    const lastCompleted =
      !reservation
        ? state.reservations.find((r) => r.keyId === key.id && r.status === 'Devolvida') ?? null
        : null;
    const lossEntry =
      key.status === 'Substituída/Perdida'
        ? state.lossHistory.find((l) => l.oldKeyId === key.id || l.newKeyId === key.id) ?? null
        : null;

    return {
      key,
      isLedActive,
      isMaintenance,
      isDiscrepancy,
      reservation,
      lastCompleted,
      lossEntry,
      rect: hoveredSlot.rect,
    };
  }, [
    hoveredSlot,
    state.keys,
    state.highlightedSlotId,
    state.reservations,
    state.lossHistory,
    activeKey,
    hasActiveFilter,
    matchingKeyIds,
    activeReservationByKeyId,
    effectiveAuditMode,
    validDiscrepancySet,
  ]);

  const handleSelectSlot = (key: VaultKey) => {
    setSelectedEmptySlot(null);
    if (effectiveAuditMode) {
      if (key.status === 'Disponível') {
        setDiscrepancyIds((prev) =>
          prev.includes(key.id) ? prev.filter((id) => id !== key.id) : [...prev, key.id],
        );
      } else {
        setSelectedKeyId(key.id);
      }
      return;
    }

    setSelectedKeyId(key.id);
    keyVaultEngine.setHighlightedSlot(key.id);
    setHoveredSlot(null);
    setHoveredEmptySlot(null);
    if (key.status === 'Disponível') {
      setActionModalKeyId(null);
      setExpressModalKeyId(key.id);
    } else {
      setExpressModalKeyId(null);
      setActionModalKeyId(key.id);
    }
  };

  const handleSelectEmptySlot = (emptySlot: EmptySlotItem) => {
    if (effectiveAuditMode) return;
    setSelectedKeyId(null);
    keyVaultEngine.setHighlightedSlot(null);
    setSelectedEmptySlot(emptySlot.slot);
    if (canAllocateSlots) {
      setHoveredSlot(null);
      setHoveredEmptySlot(null);
      setAllocateSlotTarget(emptySlot);
    }
  };

  const handleSlotHover = (keyId: string, el: HTMLButtonElement) => {
    setHoveredEmptySlot(null);
    const r = el.getBoundingClientRect();
    setHoveredSlot((prev) => {
      if (
        prev &&
        prev.keyId === keyId &&
        prev.rect.top === r.top &&
        prev.rect.left === r.left
      ) {
        return prev;
      }
      return {
        keyId,
        rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width },
      };
    });
  };

  const handleEmptySlotHover = (emptySlot: EmptySlotItem, el: HTMLButtonElement) => {
    setHoveredSlot(null);
    const r = el.getBoundingClientRect();
    setHoveredEmptySlot((prev) => {
      if (
        prev &&
        prev.slot === emptySlot.slot &&
        prev.rect.top === r.top &&
        prev.rect.left === r.left
      ) {
        return prev;
      }
      return {
        ...emptySlot,
        rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width },
      };
    });
  };

  useEffect(() => {
    if (!hoveredSlot && !hoveredEmptySlot) return;
    const clearHover = () => {
      setHoveredSlot(null);
      setHoveredEmptySlot(null);
    };
    window.addEventListener('scroll', clearHover, { passive: true, capture: true });
    window.addEventListener('resize', clearHover, { passive: true });
    return () => {
      window.removeEventListener('scroll', clearHover, { capture: true });
      window.removeEventListener('resize', clearHover);
    };
  }, [hoveredSlot, hoveredEmptySlot]);

  const renderDynamicSearchInput = (isCompact: boolean) => {
    const trimmed = query.trim();
    const previewKeys = trimmed.length > 0 ? matchingKeys.slice(0, 8) : [];
    const remainingSlots = Math.max(0, 8 - previewKeys.length);
    const previewEmpty =
      trimmed.length > 0 && remainingSlots > 0 ? matchingEmptySlots.slice(0, remainingSlots) : [];
    const showDropdown = searchDropdownOpen && trimmed.length > 0;

    return (
      <div
        ref={searchContainerRef}
        className={isCompact ? 'relative flex-1 min-w-[170px]' : 'relative flex-1 min-w-0'}
      >
        <Search
          className={`pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)] ${
            isCompact ? 'left-2.5' : 'left-3'
          }`}
        />
        <input
          type="text"
          value={query}
          onFocus={() => {
            if (trimmed.length > 0) setSearchDropdownOpen(true);
          }}
          onChange={(e) => {
            const nextValue = e.target.value;
            setQuery(nextValue);
            setSearchDropdownOpen(nextValue.trim().length > 0);
            if (selectedKeyId !== null) setSelectedKeyId(null);
            if (selectedEmptySlot !== null) setSelectedEmptySlot(null);
            if (state.highlightedSlotId !== null) keyVaultEngine.setHighlightedSlot(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setSearchDropdownOpen(false);
              return;
            }
            if (e.key === 'Enter' && trimmed.length > 0) {
              e.preventDefault();
              if (matchingKeys.length > 0) {
                const firstKey = matchingKeys[0];
                setActiveCabinet(firstKey.cabinet);
                handleSelectSlot(firstKey);
                setSearchDropdownOpen(false);
              } else if (matchingEmptySlots.length > 0) {
                const firstEmpty = matchingEmptySlots[0];
                setActiveCabinet(firstEmpty.cabinet);
                handleSelectEmptySlot(firstEmpty);
                setSearchDropdownOpen(false);
              }
            }
          }}
          placeholder={
            isCompact
              ? 'Buscar slot, código ou sala...'
              : "Buscar slot, código, sala, andar ou 'vago'..."
          }
          aria-label="Localizar chave nos gabinetes"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          className={
            isCompact
              ? 'min-h-[32px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-8 pr-16 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--primary-color)]'
              : 'min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-9 pr-20 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--primary-color)]'
          }
        />

        {trimmed.length > 0 && (
          <div
            className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-1 ${
              isCompact ? 'right-1.5' : 'right-2'
            }`}
          >
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                totalMatchCount > 0
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-red-500/15 text-red-600 dark:text-red-400'
              }`}
            >
              {totalMatchCount}
            </span>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSearchDropdownOpen(false);
                setSelectedKeyId(null);
                setSelectedEmptySlot(null);
              }}
              aria-label="Limpar busca"
              className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className={isCompact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
            </button>
          </div>
        )}

        {showDropdown && (
          <div
            role="listbox"
            aria-label="Resultados da busca dinâmica"
            className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span>
                {totalMatchCount === 0
                  ? `Nenhum resultado para "${trimmed}"`
                  : `${totalMatchCount} ${totalMatchCount === 1 ? 'resultado encontrado' : 'resultados encontrados'}`}
              </span>
              {totalMatchCount > 8 && (
                <span className="text-[10px] opacity-80">Mostrando 8 primeiros</span>
              )}
            </div>

            {previewKeys.map((key) => {
              const statusColor =
                key.status === 'Disponível'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : key.status === 'Em Uso' || key.status === 'Atrasada'
                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                    : key.status === 'Reservada'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : 'bg-slate-500/15 text-slate-500';
              return (
                <button
                  key={key.id}
                  type="button"
                  role="option"
                  aria-selected={selectedKeyId === key.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setActiveCabinet(key.cabinet);
                    handleSelectSlot(key);
                    setSearchDropdownOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-subtle)]/60 px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-muted)] last:border-b-0 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                      {key.cabinet}·{formatSlot(key.slot)}
                    </span>
                    <span className="font-mono font-semibold text-[var(--primary-color)] shrink-0">
                      {key.code}
                    </span>
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {key.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="hidden sm:inline text-[11px] text-[var(--text-secondary)]">
                      {key.floor}
                    </span>
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${statusColor}`}>
                      {key.status}
                    </span>
                  </div>
                </button>
              );
            })}

            {previewEmpty.map((emptyItem) => (
              <button
                key={`empty-opt-${emptyItem.cabinet}-${emptyItem.slot}`}
                type="button"
                role="option"
                aria-selected={selectedEmptySlot === emptyItem.slot}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setActiveCabinet(emptyItem.cabinet);
                  handleSelectEmptySlot(emptyItem);
                  setSearchDropdownOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-subtle)]/60 px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-muted)] last:border-b-0 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-600 dark:text-cyan-400 tabular-nums shrink-0">
                    {emptyItem.cabinet}·{emptyItem.slotFormatted}
                  </span>
                  <span className="truncate font-medium text-[var(--text-secondary)]">
                    Gancho vago (sem chave alocada)
                  </span>
                </div>
                <span className="rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-600 dark:text-cyan-400 shrink-0">
                  Vago
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={compactMode ? 'space-y-1.5' : 'space-y-3'}>
      {/* Inline Operation Feedback */}
      {locatorToast && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--brand-border-soft)] bg-[var(--brand-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
            <span className="truncate">{locatorToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setLocatorToast(null)}
            aria-label="Fechar aviso"
            className="rounded p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {compactMode ? (
        /* Ultra-Minimalist Single-Strip Locator Controls + Cabinet Tabs */
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5">
          {/* Individual Framed Cabinet Tabs (high-visibility bay selector) */}
          <div
            role="tablist"
            aria-label="Selecionar gabinete do claviculário"
            className="inline-flex items-center gap-1.5 shrink-0"
          >
            {cabinets.map((cab, idx) => {
              const isSelected = displayedCabinet === cab.id;
              const cabStats = cabinetStatsById.get(cab.id);
              const hasMatches = hasActiveFilter && (cabStats?.matchCount ?? 0) > 0;
              const hasOverdue = (cabStats?.overdueCount ?? 0) > 0;
              return (
                <button
                  key={cab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  title={`Gabinete ${cab.id} (${cab.range}) · ${cabStats?.freeCount ?? 0} livres de ${cabStats?.totalCount ?? 0} alocadas`}
                  onClick={() => handleSwitchCabinet(cab.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      const nextCab = cabinets[(idx + 1) % cabinets.length];
                      if (nextCab) handleSwitchCabinet(nextCab.id);
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      const prevCab = cabinets[(idx - 1 + cabinets.length) % cabinets.length];
                      if (prevCab) handleSwitchCabinet(prevCab.id);
                    }
                  }}
                  style={
                    isSelected
                      ? {
                          borderColor: 'var(--primary-color)',
                          backgroundColor: 'var(--brand-soft)',
                        }
                      : undefined
                  }
                  className={`relative inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition-all whitespace-nowrap cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primary-color)] ${
                    isSelected
                      ? 'font-bold text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--brand-border-soft)]'
                      : 'border-slate-300/95 bg-[var(--bg-muted)]/85 font-semibold text-[var(--text-primary)]/80 hover:border-slate-400 hover:bg-[var(--bg-app)] hover:text-[var(--text-primary)] dark:border-slate-600/85 dark:bg-slate-800/80 dark:hover:border-slate-500'
                  }`}
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: 'var(--primary-color)' }}
                      className="absolute inset-x-1.5 bottom-0 h-[2.5px] rounded-t-full"
                    />
                  )}
                  <span
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--primary-color)',
                            borderColor: 'var(--primary-color)',
                          }
                        : undefined
                    }
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-extrabold transition-colors ${
                      isSelected
                        ? 'text-white shadow-2xs'
                        : 'border-slate-300 bg-[var(--bg-surface)] text-[var(--text-primary)] dark:border-slate-600'
                    }`}
                  >
                    {cab.id}
                  </span>
                  <span
                    style={isSelected ? { color: 'var(--brand-accent-text)' } : undefined}
                    className="font-display font-bold"
                  >
                    Gab. {cab.id}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      isSelected
                        ? 'border border-[var(--brand-border-soft)] bg-[var(--bg-surface)] font-bold text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface)]/85 font-medium text-[var(--text-secondary)]'
                    }`}
                  >
                    {cabStats?.freeCount ?? 0}/{cabStats?.totalCount ?? 0}
                  </span>
                  {hasOverdue && (
                    <span
                      title={`${cabStats?.overdueCount} chave(s) em atraso neste gabinete`}
                      className="h-2 w-2 shrink-0 rounded-full bg-[#DC2626] ring-1 ring-white dark:ring-slate-900"
                    />
                  )}
                  {hasMatches && !hasOverdue && (
                    <span
                      title={`${cabStats?.matchCount} resultado(s) neste gabinete`}
                      style={{ backgroundColor: 'var(--primary-color)' }}
                      className="h-2 w-2 shrink-0 rounded-full ring-1 ring-white dark:ring-slate-900"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Inline Dynamic Search */}
          {renderDynamicSearchInput(true)}

          {/* Compact Floor Select */}
          <select
            value={effectiveFloorFilter}
            onChange={(e) => setFloorFilter(e.target.value as FloorName | 'Todos')}
            aria-label="Filtrar por andar"
            className="min-h-[32px] w-36 sm:w-44 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs font-medium text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--primary-color)] cursor-pointer"
          >
            <option value="Todos">Todos andares</option>
            <optgroup label="Edifício Sede">
              {sedeFloors.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </optgroup>
            {garageFloors.length > 0 && (
              <optgroup label="Edifício Garagem & Praça">
                {garageFloors.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          {/* Compact Essential Status Filter */}
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--bg-muted)] p-0.5 shrink-0">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'available', label: 'Livres' },
                { id: 'unavailable', label: 'Em Uso' },
              ] as const
            ).map((item) => {
              const isActive = availabilityFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAvailabilityFilter(item.id)}
                  className={`min-h-[28px] rounded-md px-2 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Compact Live Summary / Clear */}
          <div className="flex items-center gap-1.5 text-[11px] ml-auto shrink-0 tabular-nums">
            {hasActiveFilter ? (
              <>
                <span className="font-mono font-semibold text-[var(--primary-color)]">
                  {totalMatchCount} {totalMatchCount === 1 ? 'achada' : 'achadas'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setFloorFilter('Todos');
                    setAvailabilityFilter('all');
                    setSelectedKeyId(null);
                    setSelectedEmptySlot(null);
                    if (state.highlightedSlotId !== null) keyVaultEngine.setHighlightedSlot(null);
                  }}
                  aria-label="Limpar filtros"
                  className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Limpar
                </button>
              </>
            ) : (
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {cabFreeCount}/{cabKeys.length} livres
              </span>
            )}
          </div>
        </div>
      ) : (
      /* Structured Toolbar: Row 1 (Search + Floor + Audit) · Row 2 (Discrete Quick Filters + Summary) */
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 space-y-2">
        {/* Row 1: Primary Search, Floor Filter & Physical Audit Mode */}
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          {renderDynamicSearchInput(false)}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:shrink-0">
            <select
              value={effectiveFloorFilter}
              onChange={(e) => setFloorFilter(e.target.value as FloorName | 'Todos')}
              aria-label="Filtrar por andar"
              className="min-h-[38px] w-full sm:w-56 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs font-medium text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--primary-color)] cursor-pointer"
            >
              <option value="Todos">Todos os andares</option>
              <optgroup label="Edifício Sede">
                {sedeFloors.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </optgroup>
              {garageFloors.length > 0 && (
                <optgroup label="Edifício Garagem & Praça">
                  {garageFloors.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            <div className="inline-flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAuditMode((prev) => !prev);
                  setHoveredSlot(null);
                  setHoveredEmptySlot(null);
                }}
                className={`inline-flex min-h-[38px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  auditMode
                    ? 'border-amber-500 bg-amber-500 text-white shadow-xs'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-primary)] hover:border-amber-500 hover:bg-[var(--bg-surface)] hover:text-amber-700 dark:hover:text-amber-300'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                {auditMode ? 'Modo Auditoria Ativo' : 'Modo Auditoria Física'}
              </button>
              <HelpTooltip
                title="Modo Auditoria Física (Conferência)"
                text="Destaca os slots que constam como Livres no sistema. Se algum gancho estiver vazio no armário físico, clique no slot para marcar como Divergência e depois regularize atribuindo ao técnico ou abrindo ocorrência."
              />
            </div>
          </div>
        </div>

        {/* Row 2: Discrete Quick Status Filters + Compact Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/50 pt-1.5">
          <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'available', label: 'Disponíveis' },
                { id: 'unavailable', label: 'Indisponíveis' },
                {
                  id: 'maintenance',
                  label: `Equipe Técnica${maintenanceKeyIds.size > 0 ? ` (${maintenanceKeyIds.size})` : ''}`,
                },
                {
                  id: 'unallocated',
                  label: `Para Alocar (${allUnallocatedSlots.length})`,
                },
              ] as const
            ).map((item) => {
              const isActive = availabilityFilter === item.id;
              let activeClass =
                'bg-[var(--bg-muted)] text-[var(--text-primary)] font-semibold';
              if (item.id === 'available') {
                activeClass =
                  'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/70 font-semibold';
              } else if (item.id === 'unavailable') {
                activeClass =
                  'bg-slate-100 text-slate-800 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600 font-semibold';
              } else if (item.id === 'maintenance') {
                activeClass =
                  'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:ring-indigo-800/70 font-semibold';
              } else if (item.id === 'unallocated') {
                activeClass =
                  'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:ring-cyan-800/70 font-semibold';
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAvailabilityFilter(item.id)}
                  className={`rounded-md px-2 py-0.5 text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? activeClass
                      : 'font-medium text-[var(--text-secondary)]/85 hover:bg-[var(--bg-muted)]/60 hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] ml-auto">
            {hasActiveFilter ? (
              <>
                <span className="font-mono font-semibold text-[var(--primary-color)] tabular-nums">
                  {totalMatchCount} {totalMatchCount === 1 ? 'encontrado' : 'encontrados'}
                </span>
                <span aria-hidden="true" className="text-[var(--border-subtle)]">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setFloorFilter('Todos');
                    setAvailabilityFilter('all');
                    setSelectedKeyId(null);
                    setSelectedEmptySlot(null);
                    if (state.highlightedSlotId !== null) keyVaultEngine.setHighlightedSlot(null);
                  }}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Limpar
                </button>
              </>
            ) : (
              <span className="text-[11px] text-[var(--text-secondary)]/80 tabular-nums">
                {state.keys.length} alocadas · {allUnallocatedSlots.length} vagas ·{' '}
                {cabinets.length} gabinetes
              </span>
            )}
          </div>
        </div>

      </div>
      )}

      {/* Physical Audit Summary Bar (Top of Grid when Audit Mode is ON) */}
      {effectiveAuditMode && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/90 px-4 py-3 dark:border-amber-800/80 dark:bg-amber-950/35 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-bold text-amber-950 dark:text-amber-100">
                Conferência Física Ativa ·{' '}
                <span className="font-mono tabular-nums">
                  {discrepantKeys.length}{' '}
                  {discrepantKeys.length === 1 ? 'divergência marcada' : 'divergências marcadas'}
                </span>
              </p>
              <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80">
                Clique em qualquer slot destacado como Livre ({cabFreeCount} no Gab. {displayedCabinet}) cujo gancho físico esteja vazio sem registro.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {discrepantKeys.length > 0 && (
              <button
                type="button"
                onClick={() => setDiscrepancyIds([])}
                className="min-h-[34px] rounded-lg border border-amber-300 bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 dark:border-amber-800 dark:text-amber-200 dark:hover:bg-amber-950/60 whitespace-nowrap cursor-pointer"
              >
                Limpar ({discrepantKeys.length})
              </button>
            )}

            <button
              type="button"
              disabled={discrepantKeys.length === 0}
              onClick={() => setAuditReportOpen(true)}
              style={
                discrepantKeys.length > 0 ? { backgroundColor: 'var(--primary-color)' } : undefined
              }
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-slate-300 px-3.5 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer dark:bg-slate-700"
            >
              <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
              Gerar Relatório de Divergências / Regularizar
            </button>
          </div>
        </div>
      )}

      {/* Selected Slot Detail Strip removed per user request; key actions triggered directly upon clicking slots */}

      {/* Selected Unallocated Slot Detail Strip */}
      {activeEmptySlot && !activeKey && !effectiveAuditMode && (
        <div className="group relative overflow-hidden rounded-xl border border-cyan-300/80 bg-cyan-50/75 px-3.5 py-2.5 dark:border-cyan-800/80 dark:bg-cyan-950/30">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px] bg-cyan-500" />
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-300 bg-white text-cyan-700 dark:border-cyan-700 dark:bg-cyan-950 dark:text-cyan-300">
                <Plus className="h-4 w-4" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                  <span>
                    SLOT VAGO {activeEmptySlot.cabinet}-{activeEmptySlot.slotFormatted}
                  </span>
                  <span className="text-[var(--text-secondary)]">·</span>
                  <span>Gabinete {activeEmptySlot.cabinet}</span>
                  <span className="text-[var(--text-secondary)]">·</span>
                  <span>Sem chave alocada</span>
                </div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Slot {activeEmptySlot.slotFormatted} — Disponível para Alocação de Chave
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Posição física livre no claviculário, pronta para vincular uma nova chave e Tag RFID.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {canAllocateSlots ? (
                <button
                  type="button"
                  onClick={() => setAllocateSlotTarget(activeEmptySlot)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-cyan-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  Alocar Chave Neste Slot
                </button>
              ) : (
                <span className="rounded-lg border border-cyan-200 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-cyan-800 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300">
                  Alocação via perfil Administrador
                </span>
              )}

              <button
                type="button"
                onClick={() => setSelectedEmptySlot(null)}
                className="min-h-[32px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] whitespace-nowrap cursor-pointer"
              >
                Limpar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smart Pegboard Cabinet Matrix with Attached Top-Left Index Tabs & Directional Swap */}
      <div className="space-y-0">
        {/* Physical Folder-Style Cabinet Tabs (Top Edge Access — omitted in compactMode since unified above) */}
        {!compactMode && (
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div
            role="tablist"
            aria-label="Selecionar gabinete do claviculário"
            className="flex flex-wrap items-end gap-1.5 sm:gap-2"
          >
            {cabinets.map((cab, idx) => {
              const isSelected = displayedCabinet === cab.id;
              const cabStats = cabinetStatsById.get(cab.id);
              const hasMatches = hasActiveFilter && (cabStats?.matchCount ?? 0) > 0;
              const hasOverdue = (cabStats?.overdueCount ?? 0) > 0;

              return (
                <button
                  key={cab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSwitchCabinet(cab.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      const nextCab = cabinets[(idx + 1) % cabinets.length];
                      if (nextCab) handleSwitchCabinet(nextCab.id);
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      const prevCab = cabinets[(idx - 1 + cabinets.length) % cabinets.length];
                      if (prevCab) handleSwitchCabinet(prevCab.id);
                    }
                  }}
                  style={
                    isSelected
                      ? {
                          borderTopColor: 'var(--primary-color)',
                          borderLeftColor: 'var(--brand-border-soft)',
                          borderRightColor: 'var(--brand-border-soft)',
                        }
                      : undefined
                  }
                  className={`group/tab relative -mb-px flex items-center gap-1.5 sm:gap-2 rounded-t-xl border px-2.5 sm:px-3.5 transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primary-color)] ${
                    isSelected
                      ? 'z-20 border-b-[var(--bg-surface)] bg-gradient-to-b from-[var(--brand-soft)] to-[var(--bg-surface)] pt-2.5 pb-2.5 text-[var(--text-primary)] shadow-[0_-2px_10px_rgba(0,0,0,0.05)]'
                      : 'z-0 border-slate-300/95 bg-[var(--bg-muted)]/90 pt-2 pb-2 text-[var(--text-primary)]/80 hover:border-slate-400 hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] dark:border-slate-600/85 dark:bg-slate-800/80 dark:hover:border-slate-500'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="cabinet-active-tab-bar"
                      aria-hidden="true"
                      style={{ backgroundColor: 'var(--primary-color)' }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 380, damping: 32 }
                      }
                      className="absolute inset-x-0 top-0 h-[3.5px] rounded-t-xl"
                    />
                  )}

                  <span
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--primary-color)',
                            borderColor: 'var(--primary-color)',
                          }
                        : undefined
                    }
                    className={`flex h-5 w-5 items-center justify-center rounded-md border font-mono text-[11px] font-extrabold transition-colors ${
                      isSelected
                        ? 'text-white shadow-2xs'
                        : 'border-slate-300 bg-[var(--bg-surface)] text-[var(--text-primary)] dark:border-slate-600'
                    }`}
                  >
                    {cab.id}
                  </span>

                  <div className="flex items-baseline gap-1.5">
                    <span
                      style={isSelected ? { color: 'var(--brand-accent-text)' } : undefined}
                      className="font-display text-xs font-bold sm:hidden"
                    >
                      Gab. {cab.id}
                    </span>
                    <span
                      style={isSelected ? { color: 'var(--brand-accent-text)' } : undefined}
                      className="hidden font-display text-xs font-bold sm:inline"
                    >
                      Gabinete {cab.id}
                    </span>
                    <span className="hidden md:inline font-mono text-[10px] opacity-75 tabular-nums">
                      {cab.range}
                    </span>
                  </div>

                  <span
                    title={`${cabStats?.freeCount ?? 0} livre(s) de ${cabStats?.totalCount ?? 0} alocada(s)${(cabStats?.unallocatedCount ?? 0) > 0 ? ` · ${cabStats?.unallocatedCount} slot(s) para alocação` : ''}`}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      isSelected
                        ? 'border border-[var(--brand-border-soft)] bg-[var(--bg-surface)] font-bold text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface)]/85 font-semibold text-[var(--text-secondary)]'
                    }`}
                  >
                    {cabStats?.freeCount ?? 0}/{cabStats?.totalCount ?? 0}
                  </span>

                  {(cabStats?.unallocatedCount ?? 0) > 0 && (
                    <span
                      title={`${cabStats?.unallocatedCount} slot(s) disponíveis para alocação`}
                      className="rounded bg-cyan-100 px-1 py-0.5 font-mono text-[9px] font-bold text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300 tabular-nums"
                    >
                      +{cabStats?.unallocatedCount}
                    </span>
                  )}

                  {hasOverdue && (
                    <span
                      title={`${cabStats?.overdueCount} chave(s) em atraso`}
                      className="h-2 w-2 rounded-full bg-[#DC2626]"
                    />
                  )}
                  {hasMatches && !hasOverdue && (
                    <span
                      title={`${cabStats?.matchCount} item(ns) encontrado(s)`}
                      style={{ backgroundColor: 'var(--primary-color)' }}
                      className="h-2 w-2 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <span className="hidden lg:inline pb-2 pr-1 text-[11px] text-[var(--text-secondary)]">
            Clique nas abas para deslizar pelo trilho dos gabinetes
          </span>
        </div>
        )}

        {/* Cabinet Body joined seamlessly below the active tab */}
        <div
          role="tabpanel"
          aria-label={`Gabinete ${displayedCabinet}`}
          className={`relative z-10 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${
            compactMode
              ? 'p-1.5 space-y-1.5'
              : `p-3 space-y-2.5 ${displayedCabinet === cabinets[0]?.id ? 'rounded-tl-none' : ''}`
          }`}
        >
          {!compactMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-[var(--text-primary)]">
                Gabinete {displayedCabinet} · Slots{' '}
                {cabinets.find((c) => c.id === displayedCabinet)?.range ?? '—'}
              </span>
              {!effectiveAuditMode && (
                <span className="hidden sm:inline text-[11px] text-[var(--text-secondary)]">
                  · Chave no gancho = disponível · Gancho vazio = em uso · Tracejado = disponível para alocação
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[var(--text-secondary)] tabular-nums">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {cabFreeCount} de {cabKeys.length} chaves livres
              </span>
              {cabUnallocatedCount > 0 && (
                <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                  · {cabUnallocatedCount}{' '}
                  {cabUnallocatedCount === 1
                    ? 'slot disponível p/ alocação'
                    : 'slots disponíveis p/ alocação'}
                </span>
              )}
            </div>
          </div>
          )}

          {/* Physical Mechanical Smart-Vault Rail Frame */}
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/75">
            {/* Top Brushed-Steel Sliding Guide Rail + Lock Beacon */}
            {!compactMode && (
            <div
              aria-hidden="true"
              className="relative flex h-2.5 items-center justify-between border-b border-[var(--border-subtle)] bg-gradient-to-b from-slate-200/80 to-slate-100/60 px-3 dark:from-slate-800/90 dark:to-slate-900/80"
            >
              <span className="h-1 w-1 rounded-full bg-slate-400 dark:bg-slate-600" />
              <div className="flex items-center gap-1.5">
                {cabinets.map((cab) => (
                  <span
                    key={cab.id}
                    style={
                      displayedCabinet === cab.id
                        ? { backgroundColor: 'var(--primary-color)' }
                        : undefined
                    }
                    className={`h-1 rounded-full transition-all duration-300 ${
                      displayedCabinet === cab.id
                        ? 'w-5'
                        : 'w-1.5 bg-slate-300 dark:bg-slate-600'
                    }`}
                  />
                ))}
              </div>
              <span className="h-1 w-1 rounded-full bg-slate-400 dark:bg-slate-600" />

              {lockSeq > 0 && (
                <div
                  key={`beacon-${lockSeq}`}
                  style={{ backgroundColor: 'var(--primary-color)' }}
                  className="cabinet-lock-beacon pointer-events-none absolute inset-x-0 bottom-0 h-[2px] opacity-0"
                />
              )}
            </div>
            )}

            {/* Viewport Window for Continuous Horizontal Cabinet Rail */}
            <div
              className="cabinet-viewport-height relative overflow-hidden"
              style={viewportHeight ? { height: `${viewportHeight}px` } : undefined}
            >
              <motion.div
                initial={false}
                className="flex w-full items-start"
                animate={{ x: `-${activeCabinetIndex * 100}%` }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 250, damping: 28, mass: 0.92 }
                }
              >
                {cabinets.map((cab) => {
                  const bayKeys = keysByCabinet.get(cab.id) ?? [];
                  const bayKeyBySlot = new Map<number, VaultKey>();
                  for (const bk of bayKeys) {
                    bayKeyBySlot.set(bk.slot, bk);
                  }
                  const baySlotNumbers: number[] = [];
                  for (let slotNum = cab.startSlot; slotNum <= cab.endSlot; slotNum++) {
                    baySlotNumbers.push(slotNum);
                  }
                  for (const bk of bayKeys) {
                    if (bk.slot < cab.startSlot || bk.slot > cab.endSlot) {
                      baySlotNumbers.push(bk.slot);
                    }
                  }
                  baySlotNumbers.sort((a, b) => a - b);

                  const isCurrentBay = cab.id === displayedCabinet;
                  const bayInertiaClass =
                    inertiaState?.cabId === cab.id
                      ? inertiaState.direction === 'next'
                        ? 'cabinet-inertia-next'
                        : 'cabinet-inertia-prev'
                      : '';

                  return (
                    <div
                      key={cab.id}
                      ref={(el) => {
                        bayRefs.current[cab.id] = el;
                      }}
                      aria-hidden={!isCurrentBay}
                      className={`w-full shrink-0 border-x-2 border-slate-300/70 ${
                        compactMode ? 'p-1.5' : 'p-2'
                      } dark:border-slate-700/70 ${bayInertiaClass} ${
                        !isCurrentBay ? 'pointer-events-none select-none' : ''
                      }`}
                    >
                      <div
                        className={`grid grid-cols-5 sm:grid-cols-10 ${
                          compactMode
                            ? 'gap-1 xl:grid-cols-[repeat(20,minmax(0,1fr))] 2xl:grid-cols-[repeat(25,minmax(0,1fr))]'
                            : 'gap-1.5 xl:grid-cols-[repeat(20,minmax(0,1fr))]'
                        }`}
                      >
                        {baySlotNumbers.map((slotNum) => {
                          const key = bayKeyBySlot.get(slotNum);
                          if (!key) {
                            const emptyItem: EmptySlotItem = {
                              cabinet: cab.id,
                              slot: slotNum,
                              slotFormatted: formatSlot(slotNum),
                            };
                            const isHighlighted =
                              !effectiveAuditMode &&
                              (hasActiveFilter
                                ? matchingEmptySlotNums.has(slotNum)
                                : activeEmptySlot?.slot === slotNum);
                            const isDimmed = effectiveAuditMode
                              ? true
                              : hasActiveFilter && !matchingEmptySlotNums.has(slotNum);

                            return (
                              <CabinetEmptySlot
                                key={`empty-${cab.id}-${slotNum}`}
                                cabinet={cab.id}
                                slot={slotNum}
                                slotFormatted={emptyItem.slotFormatted}
                                isHighlighted={isHighlighted}
                                isDimmed={isDimmed}
                                isHiddenBay={!isCurrentBay}
                                canAllocate={canAllocateSlots}
                                onSelect={() => handleSelectEmptySlot(emptyItem)}
                                onHover={(el) => handleEmptySlotHover(emptyItem, el)}
                                onBlurOrLeave={() =>
                                  setHoveredEmptySlot((prev) =>
                                    prev?.slot === slotNum ? null : prev,
                                  )
                                }
                              />
                            );
                          }

                          const isMaintenance = maintenanceKeyIds.has(key.id);
                          const isDiscrepancy = effectiveAuditMode && validDiscrepancySet.has(key.id);
                          const isLedActive =
                            !effectiveAuditMode &&
                            (hasActiveFilter
                              ? matchingKeyIds.has(key.id)
                              : activeKey?.id === key.id || state.highlightedSlotId === key.id);

                          const isDimmed = effectiveAuditMode
                            ? key.status !== 'Disponível'
                            : hasActiveFilter && !matchingKeyIds.has(key.id);

                          return (
                            <CabinetKeyHookSlot
                              key={key.id}
                              keyItem={key}
                              isMaintenance={isMaintenance}
                              isDiscrepancy={isDiscrepancy}
                              isLedActive={isLedActive}
                              isDimmed={isDimmed}
                              auditMode={effectiveAuditMode}
                              isHiddenBay={!isCurrentBay}
                              onSelect={() => handleSelectSlot(key)}
                              onHover={(el) => handleSlotHover(key.id, el)}
                              onBlurOrLeave={() =>
                                setHoveredSlot((prev) => (prev?.keyId === key.id ? null : prev))
                              }
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </motion.div>
            </div>
          </div>

          {/* Clean Uniform Visual Legend placed at the bottom of the cabinet frame (1:1 miniature slot icons) */}
          <div
            className={`flex flex-wrap lg:flex-nowrap items-center lg:justify-between border-t border-[var(--border-subtle)] px-1 font-medium text-[var(--text-secondary)] ${
              compactMode
                ? 'gap-x-2.5 gap-y-1.5 pt-1.5 text-[11px]'
                : 'gap-x-3 gap-y-2 pt-2.5 text-[11px]'
            }`}
          >
            <span className="font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0">
              Legenda:
            </span>

            {/* Livre (no gancho) */}
            <span
              title="Livre (chave disponível no gancho)"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-emerald-300/85 bg-emerald-50/75 dark:border-emerald-700/75 dark:bg-emerald-950/35">
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <path d="M10 1.5V4.5C10 6 11.8 6 11.8 4.8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" className="text-slate-500 dark:text-slate-300" />
                  <path d="M9 14.5V21.5L10.2 22.8L11.4 21.5V19L12.7 18L11.4 16.8V14.5Z" className="fill-emerald-300 stroke-emerald-600 dark:fill-emerald-700 dark:stroke-emerald-400" strokeWidth="0.9" />
                  <circle cx="10" cy="10.2" r="4.8" className="fill-emerald-200 stroke-emerald-600 dark:fill-emerald-900 dark:stroke-emerald-400" strokeWidth="1.2" />
                </svg>
              </span>
              Livre
            </span>

            {/* Reservada */}
            <span
              title="Reservada aguardando retirada"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-amber-300 bg-amber-50/85 dark:border-amber-700 dark:bg-amber-950/45">
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <rect x="1.5" y="2.5" width="6" height="2.8" rx="1" className="fill-amber-500 dark:fill-amber-400" />
                  <path d="M10 1.5V4.5C10 6 11.8 6 11.8 4.8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" className="text-amber-600 dark:text-amber-400" />
                  <path d="M9 14.5V21.5L10.2 22.8L11.4 21.5V19L12.7 18L11.4 16.8V14.5Z" className="fill-amber-300 stroke-amber-600 dark:fill-amber-700 dark:stroke-amber-400" strokeWidth="0.9" />
                  <circle cx="10" cy="10.2" r="4.8" className="fill-amber-200 stroke-amber-600 dark:fill-amber-900 dark:stroke-amber-400" strokeWidth="1.2" />
                </svg>
              </span>
              Reservada
            </span>

            {/* Em Uso (gancho vazio) */}
            <span
              title="Em Uso (gancho vazio)"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-800">
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <path d="M10 3V10C10 12.6 13.4 12.6 13.4 10.4" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
                  <rect x="3" y="15.5" width="14" height="6" rx="1.6" fill="#FFFFFF" />
                </svg>
              </span>
              Em Uso
            </span>

            {/* Equipe Técnica */}
            <span
              title="Em Uso pela Equipe Técnica / Manutenção"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-indigo-500 bg-indigo-600">
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <path d="M9 3V10C9 12.4 12 12.4 12 10.4" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
                  <path d="M16.5 6.8a1.6 1.6 0 0 0-2.1 2.1l-1.6 1.6a.6.6 0 0 0 .8.8l1.6-1.6a1.6 1.6 0 0 0 2.1-2.1l-.8.8-.8-.8.8-.8Z" fill="#FFFFFF" />
                  <rect x="3" y="15.5" width="14" height="6" rx="1.6" fill="#FFFFFF" />
                </svg>
              </span>
              Equipe Técnica
            </span>

            {/* Atrasada */}
            <span
              title="Devolução em atraso"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-[#DC2626] bg-[#DC2626]">
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <path d="M9 3V10C9 12.4 12 12.4 12 10.4" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
                  <circle cx="15.2" cy="8" r="2.8" fill="#FFFFFF" />
                  <text x="15.2" y="9.8" textAnchor="middle" fontSize="4.8" fontWeight="900" fill="#DC2626">!</text>
                  <rect x="3" y="15.5" width="14" height="6" rx="1.6" fill="#FFFFFF" />
                </svg>
              </span>
              Atrasada
            </span>

            {/* Vago (p/ alocação) */}
            <span
              title="Slot vago disponível para alocação"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-dashed border-cyan-500/60 bg-cyan-50/35 dark:bg-cyan-950/20">
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <circle cx="10" cy="9" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.1" strokeDasharray="2 1.4" className="text-cyan-600 dark:text-cyan-400" />
                  <path d="M10 6.8V11.2M7.8 9H12.2" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" className="text-cyan-600 dark:text-cyan-400" />
                  <rect x="3.5" y="16" width="13" height="5" rx="1.4" className="fill-white stroke-cyan-500/60 dark:fill-slate-900" strokeWidth="0.9" />
                </svg>
              </span>
              Vago
            </span>

            {/* Chave Crítica (Segurança) — exact amber collar + dot */}
            <span
              title="Chave Crítica (identificada por colar e ponto laranja)"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-emerald-300/85 bg-emerald-50/75 dark:border-emerald-700/75 dark:bg-emerald-950/35">
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <path d="M10 1.5V4.5C10 6 11.8 6 11.8 4.8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" className="text-slate-500 dark:text-slate-300" />
                  <path d="M9 14.5V21.5L10.2 22.8L11.4 21.5V19L12.7 18L11.4 16.8V14.5Z" className="fill-emerald-300 stroke-emerald-600 dark:fill-emerald-700 dark:stroke-emerald-400" strokeWidth="0.9" />
                  <circle cx="10" cy="10.2" r="4.8" className="fill-emerald-200 stroke-emerald-600 dark:fill-emerald-900 dark:stroke-emerald-400" strokeWidth="1.2" />
                  <rect x="7.4" y="14.2" width="5.2" height="2" rx="0.8" fill="#F59E0B" stroke="#B45309" strokeWidth="0.5" />
                  <circle cx="14.2" cy="6.6" r="2.2" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="0.7" />
                </svg>
              </span>
              Chave Crítica
            </span>

            {/* LED Ativo / Busca */}
            <span
              title="LED Ativo (resultado da busca ou slot selecionado)"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span
                style={{ borderColor: 'var(--primary-color)', backgroundColor: 'var(--brand-soft)' }}
                className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border"
              >
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <circle cx="16" cy="3" r="1.8" fill="var(--brand-hover)" stroke="#FFFFFF" strokeWidth="0.6" />
                  <path d="M9 14.5V21.5L10.2 22.8L11.4 21.5V19L12.7 18L11.4 16.8V14.5Z" style={{ fill: 'var(--brand-hover)', stroke: 'var(--primary-color)' }} strokeWidth="0.9" />
                  <circle cx="10" cy="10.2" r="4.8" style={{ fill: 'var(--primary-color)', stroke: 'var(--brand-hover)' }} strokeWidth="1.2" />
                </svg>
              </span>
              LED Ativo
            </span>

            {/* Substituída / Inativa */}
            <span
              title="Chave perdida, substituída ou inativa"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-slate-200/80 dark:border-slate-700 dark:bg-slate-900">
                <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                  <path d="M10 3V10C10 12.4 13 12.4 13 10.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" className="text-slate-500 dark:text-slate-400" />
                  <rect x="3" y="15.5" width="14" height="6" rx="1.6" className="fill-slate-100 stroke-slate-400 dark:fill-slate-800 dark:stroke-slate-600" strokeWidth="0.9" />
                  <line x1="5" y1="18.5" x2="15" y2="18.5" stroke="currentColor" strokeWidth="1.1" className="text-slate-500" />
                </svg>
              </span>
              Perdida / Inativa
            </span>

            {/* Chave Reserva no Cofre (+R) */}
            <span
              title="Possui cópia reserva guardada no Cofre (+R verde-azulado) ou em uso emergencial (+R laranja)"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-5 items-center justify-center rounded px-1.5 font-mono text-[9px] font-extrabold text-white bg-teal-600 shadow-2xs">
                +R
              </span>
              Reserva (Cofre)
            </span>

            {/* Molho com múltiplas chaves (×N) */}
            <span
              title="Gancho com molho de múltiplas chaves na mesma argola (ex.: quadros elétricos)"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span className="inline-flex h-5 items-center justify-center rounded px-1.5 font-mono text-[9px] font-extrabold text-white bg-indigo-600 shadow-2xs">
                ×N
              </span>
              Molho
            </span>

            {effectiveAuditMode && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-amber-700 dark:text-amber-300">
                <span className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-md border border-amber-500 bg-amber-500">
                  <svg viewBox="0 0 20 24" className="h-5 w-4" aria-hidden="true">
                    <path d="M9 3V10C9 12.4 12 12.4 12 10.4" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
                    <circle cx="15.2" cy="8" r="2.8" fill="#FFFFFF" />
                    <text x="15.2" y="9.8" textAnchor="middle" fontSize="4.8" fontWeight="900" fill="#D97706">!</text>
                    <rect x="3" y="15.5" width="14" height="6" rx="1.6" fill="#FFFFFF" />
                  </svg>
                </span>
                Divergência
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Color-Matched Hover Status Card (Portaled to body on pointer devices only) */}
      {hoveredKeyData &&
        typeof document !== 'undefined' &&
        (!window.matchMedia || window.matchMedia('(hover: hover)').matches) &&
        createPortal(
          (() => {
            const {
              key,
              isLedActive,
              isMaintenance,
              isDiscrepancy,
              reservation,
              lastCompleted,
              lossEntry,
              rect,
            } = hoveredKeyData;
            const floorTheme = getFloorIdentity(key.floor);
            const viewportW = window.innerWidth;
            const viewportH = window.innerHeight;
            const cardWidth = Math.min(340, viewportW - 24);
            const rawLeft = rect.left + rect.width / 2 - cardWidth / 2;
            const clampedLeft = Math.max(12, Math.min(rawLeft, viewportW - cardWidth - 12));
            const showAbove = rect.top > 280;

            let headerClasses =
              'bg-emerald-600 text-white border-b border-emerald-700 dark:bg-emerald-700 dark:border-emerald-800';
            let outerBorder = 'border-emerald-500 dark:border-emerald-600';
            let statusHeadline = 'Disponível · Livre no Claviculário';

            if (isDiscrepancy) {
              headerClasses = 'bg-amber-500 text-white border-b border-amber-600';
              outerBorder = 'border-amber-500';
              statusHeadline = 'Divergência · Faltando no Gancho';
            } else if (isLedActive) {
              headerClasses =
                'bg-[var(--brand-hover)] text-white border-b border-[var(--primary-color)]';
              outerBorder = 'border-[var(--primary-color)]';
              statusHeadline = isMaintenance
                ? 'LED Ativo · Em Uso (Manutenção)'
                : `LED Ativo · ${key.status}`;
            } else if (key.status === 'Atrasada') {
              headerClasses = 'bg-[#DC2626] text-white border-b border-red-700';
              outerBorder = 'border-[#DC2626]';
              statusHeadline = isMaintenance
                ? 'Atrasada · Equipe Técnica'
                : 'Atrasada · Alerta Crítico';
            } else if (isMaintenance) {
              headerClasses = 'bg-indigo-600 text-white border-b border-indigo-700';
              outerBorder = 'border-indigo-500';
              statusHeadline = 'Em Uso (Manutenção) · Equipe Técnica';
            } else if (key.status === 'Em Uso') {
              headerClasses = 'bg-slate-700 text-white border-b border-slate-800';
              outerBorder = 'border-slate-700';
              statusHeadline = 'Em Uso · Chave Retirada';
            } else if (key.status === 'Reservada') {
              headerClasses =
                'bg-amber-100 text-amber-950 border-b border-amber-300 dark:bg-amber-950/90 dark:text-amber-200 dark:border-amber-800';
              outerBorder = 'border-amber-400';
              statusHeadline = 'Reservada · Aguardando Retirada';
            } else if (key.status === 'Substituída/Perdida') {
              headerClasses =
                'bg-slate-200 text-slate-800 border-b border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
              outerBorder = 'border-slate-400';
              statusHeadline = 'Substituída / Perdida';
            }

            const formatShortDateTime = (iso?: string) => {
              if (!iso) return '—';
              return new Date(iso).toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              });
            };

            return (
              <div
                role="tooltip"
                style={{
                  left: `${clampedLeft}px`,
                  width: `${cardWidth}px`,
                  ...(showAbove
                    ? { bottom: `${Math.max(12, viewportH - rect.top + 8)}px` }
                    : { top: `${Math.min(viewportH - 12, rect.bottom + 8)}px` }),
                }}
                className={`pointer-events-none fixed z-50 overflow-hidden rounded-xl border bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xl ${outerBorder}`}
              >
                <div className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${headerClasses}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    {isDiscrepancy ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    ) : isMaintenance ? (
                      <Wrench className="h-3.5 w-3.5 shrink-0" />
                    ) : isLedActive ? (
                      <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="text-xs font-bold truncate">{statusHeadline}</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold shrink-0 tabular-nums opacity-90">
                    Slot {key.slotFormatted}
                  </span>
                </div>

                <div className="p-3.5 space-y-2.5 text-xs">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 font-display text-sm font-bold text-[var(--text-primary)]">
                      <span className="font-mono">{key.code}</span>
                      {key.isCritical && <CriticalKeyBadge compact />}
                      <span>· {key.name}</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                      <span className={`font-bold ${floorTheme.badgeText}`}>{key.floor}</span>
                      <span aria-hidden="true">·</span>
                      <span>{key.sector}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                      <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                      <span>
                        Gabinete {key.cabinet} · Slot {key.slotFormatted} · {key.rfidTag}
                      </span>
                    </div>
                    {key.hasSpareKey && key.status !== 'Substituída/Perdida' && (
                      <div
                        className={`mt-1.5 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          key.spareKeyStatus === 'Em Uso (Emergência)'
                            ? 'bg-orange-50 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200'
                            : 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
                        }`}
                      >
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>
                          {key.spareKeyStatus === 'Em Uso (Emergência)'
                            ? `Reserva em uso: ${key.spareHolderName || 'Emergência'}`
                            : `Reserva no ${key.spareVaultLocation || 'Cofre'}`}
                        </span>
                      </div>
                    )}
                    {key.bundleKeys && key.bundleKeys.length > 0 && (
                      <div className="mt-2 rounded-lg border border-indigo-200/80 bg-indigo-50/75 px-2.5 py-1.5 text-[11px] dark:border-indigo-800/70 dark:bg-indigo-950/40">
                        <p className="font-bold text-indigo-800 dark:text-indigo-200">
                          Molho com {key.bundleKeys.length} {key.bundleKeys.length === 1 ? 'chave' : 'chaves'} na argola:
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {key.bundleKeys.map((sub) => (
                            <span
                              key={sub}
                              className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-indigo-900 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200"
                            >
                              {sub}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {isLedActive && (
                    <div className="flex items-center justify-between rounded-lg bg-[var(--brand-soft)] px-2.5 py-1.5 text-[11px]">
                      <span className="font-semibold text-[var(--primary-color)]">
                        Status real da chave
                      </span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {isMaintenance ? 'Em Uso (Manutenção)' : key.status}
                      </span>
                    </div>
                  )}

                  {reservation && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)] truncate">
                          {isMaintenance ? (
                            <Wrench className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                          ) : (
                            <User className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                          )}
                          {reservation.requester.fullName}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-secondary)] shrink-0 tabular-nums">
                          Mat. {reservation.requester.registration}
                        </span>
                      </div>

                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        Setor: <strong className="font-semibold text-[var(--text-primary)]">{reservation.requester.department}</strong>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 opacity-70" />
                          {reservation.requester.phone}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                          <Mail className="h-3 w-3 shrink-0 opacity-70" />
                          <span className="truncate">{reservation.requester.email}</span>
                        </span>
                      </div>

                      <div className="border-t border-[var(--border-subtle)] pt-1.5 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                          <Clock className="h-3 w-3 opacity-70" />
                          {reservation.actualPickupAt
                            ? `Retirada: ${formatShortDateTime(reservation.actualPickupAt)}`
                            : `Agendada: ${formatShortDateTime(reservation.pickupAt)}`}
                        </span>
                        <span
                          className={`font-bold ${
                            reservation.status === 'Atrasada'
                              ? 'text-[#DC2626] dark:text-red-400'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          Prazo: {formatShortDateTime(reservation.dueAt)}
                        </span>
                      </div>

                      {reservation.status === 'Atrasada' && (
                        <div className="flex items-center justify-between rounded-md bg-red-50 px-2 py-1 font-mono text-[11px] font-bold text-[#DC2626] dark:bg-red-950/60 dark:text-red-300 tabular-nums">
                          <span>Atraso de {formatOverdueDuration(reservation.dueAt)}</span>
                          <span>
                            {reservation.chargeCount > 0
                              ? `${reservation.chargeCount}x cobrada`
                              : 'Sem cobrança ainda'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {!reservation && key.status === 'Disponível' && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-2 text-[11px] text-[var(--text-secondary)] space-y-0.5">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {auditMode
                          ? isDiscrepancy
                            ? 'Marcada como faltando no gancho físico.'
                            : 'Consta Livre no sistema — verifique o gancho físico.'
                          : 'Pronta para retirada expressa ou reserva imediata.'}
                      </p>
                      {lastCompleted && (
                        <p className="font-mono text-[var(--text-secondary)] tabular-nums">
                          Última devolução: {formatShortDateTime(lastCompleted.returnedAt)}
                        </p>
                      )}
                    </div>
                  )}

                  {lossEntry && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-2 text-[11px] text-[var(--text-secondary)] space-y-0.5">
                      <p className="font-semibold text-[var(--text-primary)]">
                        Substituição: {lossEntry.oldKeyCode} → {lossEntry.newKeyCode}
                      </p>
                      <p>
                        Responsável: {lossEntry.responsiblePerson.fullName} ({lossEntry.responsiblePerson.registration})
                      </p>
                    </div>
                  )}

                  <p className="text-[10px] font-medium text-[var(--text-secondary)]">
                    {auditMode
                      ? key.status === 'Disponível'
                        ? 'Clique para marcar/desmarcar divergência no gancho.'
                        : 'Chave já registrada como ocupada no sistema.'
                      : key.status === 'Disponível'
                        ? 'Clique para Retirada Expressa (Equipe Técnica) ou Reserva Padrão.'
                        : 'Clique no slot para acender o LED e abrir ações rápidas.'}
                  </p>
                </div>
              </div>
            );
          })(),
          document.body,
        )}

      {/* Hover Card for Unallocated Slot (Pointer Devices Only) */}
      {hoveredEmptySlot &&
        typeof document !== 'undefined' &&
        (!window.matchMedia || window.matchMedia('(hover: hover)').matches) &&
        createPortal(
          (() => {
            const { cabinet, slotFormatted, rect } = hoveredEmptySlot;
            const viewportW = window.innerWidth;
            const viewportH = window.innerHeight;
            const cardWidth = Math.min(320, viewportW - 24);
            const rawLeft = rect.left + rect.width / 2 - cardWidth / 2;
            const clampedLeft = Math.max(12, Math.min(rawLeft, viewportW - cardWidth - 12));
            const showAbove = rect.top > 220;

            return (
              <div
                role="tooltip"
                style={{
                  left: `${clampedLeft}px`,
                  width: `${cardWidth}px`,
                  ...(showAbove
                    ? { bottom: `${Math.max(12, viewportH - rect.top + 8)}px` }
                    : { top: `${Math.min(viewportH - 12, rect.bottom + 8)}px` }),
                }}
                className="pointer-events-none fixed z-50 overflow-hidden rounded-xl border border-cyan-400 bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xl dark:border-cyan-700"
              >
                <div className="flex items-center justify-between gap-2 border-b border-cyan-200 bg-cyan-600 px-3.5 py-2.5 text-white dark:border-cyan-800 dark:bg-cyan-700">
                  <div className="flex items-center gap-2 min-w-0">
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span className="text-xs font-bold truncate">
                      Slot Vago · Disponível para Alocação
                    </span>
                  </div>
                  <span className="font-mono text-[11px] font-bold shrink-0 tabular-nums opacity-95">
                    Slot {slotFormatted}
                  </span>
                </div>

                <div className="p-3.5 space-y-2 text-xs">
                  <div>
                    <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                      Sem chave alocada neste gancho
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                      <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                      <span>
                        Gabinete {cabinet} · Posição física {slotFormatted}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-cyan-200/80 bg-cyan-50/70 px-2.5 py-2 text-[11px] text-cyan-900 dark:border-cyan-800/70 dark:bg-cyan-950/35 dark:text-cyan-200">
                    Este slot está disponível para alocação de uma nova chave e Tag RFID.
                  </div>

                  <p className="text-[10px] font-medium text-[var(--text-secondary)]">
                    {canAllocateSlots
                      ? 'Clique no slot para cadastrar e alocar uma nova chave aqui.'
                      : 'Clique para visualizar informações deste slot disponível.'}
                  </p>
                </div>
              </div>
            );
          })(),
          document.body,
        )}

      {/* Express Checkout & Standard Booking Modal (1-click on Free Slot) */}
      <ExpressSlotModal
        isOpen={Boolean(expressModalKey)}
        keyItem={expressModalKey}
        operators={state.operators}
        technicians={state.technicians}
        operatorLabel={operatorLabel}
        onClose={() => setExpressModalKeyId(null)}
        onExpressSuccess={(msg, updatedKey) => {
          setSelectedKeyId(updatedKey.id);
          showToast(msg);
        }}
        onStandardBookingSuccess={(msg, updatedKey) => {
          setSelectedKeyId(updatedKey.id);
          showToast(msg);
        }}
        onOpenQr={(k) => setQrTagKey(k)}
        onReportLoss={onActionReportLoss}
        onSpareActionSuccess={(msg) => showToast(msg)}
      />

      {/* Key Action & Holder Details Modal (1-click on Occupied / Reserved / Overdue / Lost Slot) */}
      <KeySlotActionModal
        isOpen={Boolean(actionModalKey)}
        keyItem={actionModalKey}
        reservation={actionModalReservation}
        lossEntry={actionModalLossEntry}
        operatorLabel={operatorLabel}
        onClose={() => setActionModalKeyId(null)}
        onClearSelection={() => {
          setActionModalKeyId(null);
          setSelectedKeyId(null);
          setSelectedEmptySlot(null);
          keyVaultEngine.setHighlightedSlot(null);
        }}
        onOpenQr={(k) => setQrTagKey(k)}
        onActionReturn={onActionReturn}
        onActionRelease={onActionRelease}
        onActionReportLoss={onActionReportLoss}
        onSpareActionSuccess={(msg) => showToast(msg)}
      />

      {/* Inline Admin Modal to Allocate a New Key onto an Unallocated Slot */}
      {allocateSlotTarget && (
        <AllocateSlotModal
          isOpen={Boolean(allocateSlotTarget)}
          cabinet={allocateSlotTarget.cabinet}
          slot={allocateSlotTarget.slot}
          slotFormatted={allocateSlotTarget.slotFormatted}
          floors={floors}
          adminName={operatorLabel}
          onClose={() => setAllocateSlotTarget(null)}
          onSuccess={(createdSlot, createdCode) => {
            setAllocateSlotTarget(null);
            setSelectedEmptySlot(null);
            showToast(
              `Chave ${createdCode} alocada com sucesso no Slot ${formatSlot(createdSlot)}!`,
            );
          }}
        />
      )}

      {/* Physical Audit Discrepancy Report & Regularization Modal */}
      <PhysicalAuditReportModal
        isOpen={auditReportOpen}
        discrepantKeys={discrepantKeys}
        operators={state.operators}
        operatorLabel={operatorLabel}
        onClose={() => setAuditReportOpen(false)}
        onResolveDiscrepancy={(resolvedKeyId, msg) => {
          setDiscrepancyIds((prev) => prev.filter((id) => id !== resolvedKeyId));
          showToast(msg);
        }}
        onOpenLossFlow={onActionReportLoss}
      />

      <KeyQrTagModal
        isOpen={Boolean(qrTagKey)}
        keys={qrTagKey ? [qrTagKey] : []}
        companyLogo={state.companyLogo}
        companyName={state.companyName}
        showCompanyName={state.showCompanyName}
        onClose={() => setQrTagKey(null)}
      />
    </div>
  );
};
