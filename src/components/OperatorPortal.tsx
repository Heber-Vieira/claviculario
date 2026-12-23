import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Printer,
  QrCode,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  formatBrazilianPhone,
  validateDepartment,
  validateEmail,
  validateFullName,
  validateKeyCode,
  validateOccurrenceReason,
  validatePhone,
  validateRegistration,
  validateRfidTag,
} from '../services/fieldValidation';
import { getFloorIdentity, isGarageFloor } from '../services/floorIdentity';
import { maskPhone, maskRegistration } from '../services/lgpdPolicy';
import {
  buildBuildingFloors,
  DEFAULT_NOTIFICATION_SERVERS_CONFIG,
  DEFAULT_STRUCTURE_CONFIG,
  formatOverdueDuration,
  keyVaultEngine,
  matchesKeySearch,
  matchesTokensInText,
  renderCollectionTemplate,
} from '../services/keyVaultEngine';
import { dispatchOverdueNotification } from '../services/notificationClient';
import { soundAlert } from '../services/soundAlert';
import type {
  FloorName,
  KeyReservation,
  KeyVaultState,
  RequesterInfo,
  VaultKey,
} from '../types/keyVault';
import type { BuildingFilter } from './FloorElevatorBar';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { BrandLogo } from './BrandLogo';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { CriticalReleaseModal } from './CriticalReleaseModal';
import { HelpTooltip } from './HelpTooltip';
import { KeyHistoryDrawer } from './KeyHistoryDrawer';
import { KeyQrScannerModal } from './KeyQrScannerModal';
import { OperatorReportPrintModal } from './OperatorReportPrintModal';
import { OverdueAlertBanner } from './OverdueAlertBanner';
import { OverdueChargeDrawer } from './OverdueChargeDrawer';
import { TablePagination, type PageSizeOption } from './TablePagination';
import { TabBar } from './TabBar';
import { VisualCabinetLocator } from './VisualCabinetLocator';

interface OperatorPortalProps {
  state: KeyVaultState;
  operatorLabel: string;
  isAdminContext?: boolean;
  canAllocateSlots?: boolean;
  onOpenWallQr?: () => void;
  minimalMode?: boolean;
  onToggleMinimalMode?: () => void;
  onLogout?: () => void;
  onOpenHelpCenter?: () => void;
  requestedSubTab?: { subTab?: string; nonce: number } | null;
}

type OperatorTab = 'release' | 'return' | 'locator' | 'loss';

export const OperatorPortal: React.FC<OperatorPortalProps> = ({
  state,
  operatorLabel,
  isAdminContext = false,
  canAllocateSlots = false,
  onOpenWallQr,
  minimalMode,
  onToggleMinimalMode,
  onLogout,
  onOpenHelpCenter,
  requestedSubTab,
}) => {
  const [internalMinimalMode, setInternalMinimalMode] = useState(false);
  const isMinimal = minimalMode !== undefined ? minimalMode : internalMinimalMode;
  const handleToggleMinimal = () => {
    if (onToggleMinimalMode) {
      onToggleMinimalMode();
    } else {
      setInternalMinimalMode((prev) => !prev);
    }
  };
  const [activeTab, setActiveTab] = useState<OperatorTab>('locator');

  useEffect(() => {
    if (!requestedSubTab) return;
    const sub = requestedSubTab.subTab;
    if (sub === 'locator' || sub === 'release' || sub === 'return' || sub === 'loss') {
      setActiveTab(sub);
    }
  }, [requestedSubTab]);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [validatedPinIds, setValidatedPinIds] = useState<Record<string, boolean>>({});
  const [releaseSearch, setReleaseSearch] = useState('');
  const debouncedReleaseSearch = useDebouncedValue(releaseSearch, 180);
  const [returnSearch, setReturnSearch] = useState('');
  const debouncedReturnSearch = useDebouncedValue(returnSearch, 180);
  const [returnStatusFilter, setReturnStatusFilter] = useState<'all' | 'in-use' | 'overdue'>('all');
  const [releasePage, setReleasePage] = useState(1);
  const [releasePageSize, setReleasePageSize] = useState<PageSizeOption>(15);
  const [returnPage, setReturnPage] = useState(1);
  const [returnPageSize, setReturnPageSize] = useState<PageSizeOption>(15);
  const [releaseBuildingFilter, setReleaseBuildingFilter] = useState<BuildingFilter>('todos');
  const [releaseFloorFilter, setReleaseFloorFilter] = useState<FloorName | 'Todos'>('Todos');
  const [returnBuildingFilter, setReturnBuildingFilter] = useState<BuildingFilter>('todos');
  const [returnFloorFilter, setReturnFloorFilter] = useState<FloorName | 'Todos'>('Todos');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [recentlyChargedId, setRecentlyChargedId] = useState<string | null>(null);
  const [chargingId, setChargingId] = useState<string | null>(null);
  const [chargeDrawerRef, setChargeDrawerRef] = useState<{
    reservationId: string;
    keyId: string;
  } | null>(null);

  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [scannerExpectedKey, setScannerExpectedKey] = useState<VaultKey | null>(null);
  const [scannerInitialPin, setScannerInitialPin] = useState('');

  // Quick Operation Bar, Critical Release Justification Gate, Toast & Individual Key History Drawer
  const [quickInput, setQuickInput] = useState('');
  const [quickDropdownOpen, setQuickDropdownOpen] = useState(false);
  const quickBarContainerRef = useRef<HTMLDivElement | null>(null);
  const quickInputRef = useRef<HTMLInputElement | null>(null);
  const [historyKeyId, setHistoryKeyId] = useState<string | null>(null);
  const [pendingCriticalRelease, setPendingCriticalRelease] = useState<
    | {
        source: 'quick-bar';
        rawInput: string;
        key: VaultKey;
        reservation: KeyReservation;
      }
    | {
        source: 'queue';
        reservation: KeyReservation;
        key: VaultKey;
        pin: string;
      }
    | null
  >(null);
  const [toast, setToast] = useState<{
    id: number;
    type: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);

  const requireQr = state.requireQrCodeForMovement ?? true;

  const [returnTarget, setReturnTarget] = useState<{
    reservation: KeyReservation;
    key: VaultKey;
  } | null>(null);
  const [isThirdPartyReturn, setIsThirdPartyReturn] = useState(false);
  const [thirdPartyName, setThirdPartyName] = useState('');
  const [thirdPartyReg, setThirdPartyReg] = useState('');
  const [thirdPartyRelation, setThirdPartyRelation] = useState('');

  const [lossKeyId, setLossKeyId] = useState<string>('');
  const [lossNewCode, setLossNewCode] = useState('');
  const [lossNewRfid, setLossNewRfid] = useState('');
  const [lossReason, setLossReason] = useState('');
  const [promoteSpareFromVault, setPromoteSpareFromVault] = useState(false);
  const [lossPerson, setLossPerson] = useState<RequesterInfo>({
    fullName: '',
    registration: '',
    department: '',
    email: '',
    phone: '',
  });
  const [lossFieldErrors, setLossFieldErrors] = useState<Record<string, string>>({});
  const [thirdPartyErrors, setThirdPartyErrors] = useState<Record<string, string>>({});

  const structureConfig = state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
  const { allFloors: buildingFloors, garageFloors } = useMemo(
    () => buildBuildingFloors(structureConfig),
    [structureConfig],
  );
  const hasGarage = garageFloors.length > 0;

  const overdueItems = useMemo(() => {
    return state.reservations
      .filter((r) => r.status === 'Atrasada')
      .map((r) => ({
        reservation: r,
        key: state.keys.find((k) => k.id === r.keyId),
      }))
      .filter((item): item is { reservation: KeyReservation; key: VaultKey } => Boolean(item.key));
  }, [state.reservations, state.keys]);

  const activeChargeDrawerData = useMemo(() => {
    if (!chargeDrawerRef) return null;
    const reservation = state.reservations.find((r) => r.id === chargeDrawerRef.reservationId) ?? null;
    const keyItem = state.keys.find((k) => k.id === chargeDrawerRef.keyId) ?? null;
    if (!reservation || !keyItem) return null;
    return { reservation, keyItem };
  }, [chargeDrawerRef, state.reservations, state.keys]);

  const historyKey = useMemo(
    () => (historyKeyId ? state.keys.find((k) => k.id === historyKeyId) ?? null : null),
    [historyKeyId, state.keys],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (
      qrScannerOpen ||
      reportModalOpen ||
      chargeDrawerRef ||
      returnTarget ||
      historyKeyId ||
      pendingCriticalRelease
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      quickInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [
    qrScannerOpen,
    reportModalOpen,
    chargeDrawerRef,
    returnTarget,
    historyKeyId,
    pendingCriticalRelease,
    isMinimal,
  ]);

  const baseApprovedReservations = useMemo(() => {
    return state.reservations
      .filter((r) => r.status === 'Aprovada')
      .map((r) => ({
        reservation: r,
        key: state.keys.find((k) => k.id === r.keyId),
      }))
      .filter((item): item is { reservation: KeyReservation; key: VaultKey } => Boolean(item.key))
      .filter(({ reservation, key }) => {
        if (!debouncedReleaseSearch.trim()) return true;
        const matchesKey = matchesKeySearch(key, debouncedReleaseSearch);
        const requesterText = `${reservation.requester.fullName} ${reservation.requester.registration} ${reservation.requester.department} ${reservation.pin}`;
        return matchesKey || matchesTokensInText(requesterText, debouncedReleaseSearch);
      });
  }, [state.reservations, state.keys, debouncedReleaseSearch]);

  const effectiveReleaseFloor =
    releaseFloorFilter !== 'Todos' && !buildingFloors.includes(releaseFloorFilter)
      ? 'Todos'
      : releaseFloorFilter;

  const releaseFloorOptions = useMemo(() => {
    const map = new Map<FloorName, number>();
    baseApprovedReservations.forEach(({ key }) => {
      if (releaseBuildingFilter === 'sede' && isGarageFloor(key.floor)) return;
      if (releaseBuildingFilter === 'garagem' && !isGarageFloor(key.floor)) return;
      map.set(key.floor, (map.get(key.floor) ?? 0) + 1);
    });
    return buildingFloors
      .map((floor) => ({ floor, count: map.get(floor) ?? 0 }))
      .filter((f) => f.count > 0);
  }, [buildingFloors, baseApprovedReservations, releaseBuildingFilter]);

  const filteredApprovedReservations = useMemo(() => {
    return baseApprovedReservations.filter(({ key }) => {
      if (releaseBuildingFilter === 'sede' && isGarageFloor(key.floor)) return false;
      if (releaseBuildingFilter === 'garagem' && !isGarageFloor(key.floor)) return false;
      if (effectiveReleaseFloor !== 'Todos' && key.floor !== effectiveReleaseFloor) return false;
      return true;
    });
  }, [baseApprovedReservations, releaseBuildingFilter, effectiveReleaseFloor]);

  useEffect(() => {
    setReleasePage(1);
  }, [debouncedReleaseSearch, releaseBuildingFilter, effectiveReleaseFloor, releasePageSize]);

  const safeReleasePage = Math.min(
    releasePage,
    Math.max(1, Math.ceil(filteredApprovedReservations.length / releasePageSize)),
  );
  const paginatedApprovedReservations = useMemo(() => {
    const start = (safeReleasePage - 1) * releasePageSize;
    return filteredApprovedReservations.slice(start, start + releasePageSize);
  }, [filteredApprovedReservations, safeReleasePage, releasePageSize]);

  const baseActiveLoans = useMemo(() => {
    return state.reservations
      .filter((r) => r.status === 'Em Uso' || r.status === 'Atrasada')
      .map((r) => ({
        reservation: r,
        key: state.keys.find((k) => k.id === r.keyId),
      }))
      .filter((item): item is { reservation: KeyReservation; key: VaultKey } => Boolean(item.key))
      .filter(({ reservation, key }) => {
        if (!debouncedReturnSearch.trim()) return true;
        const matchesKey = matchesKeySearch(key, debouncedReturnSearch);
        const requesterText = `${reservation.requester.fullName} ${reservation.requester.registration} ${reservation.requester.department} ${reservation.pin}`;
        return matchesKey || matchesTokensInText(requesterText, debouncedReturnSearch);
      });
  }, [state.reservations, state.keys, debouncedReturnSearch]);

  const effectiveReturnFloor =
    returnFloorFilter !== 'Todos' && !buildingFloors.includes(returnFloorFilter)
      ? 'Todos'
      : returnFloorFilter;

  const returnFloorOptions = useMemo(() => {
    const map = new Map<FloorName, number>();
    baseActiveLoans.forEach(({ key }) => {
      if (returnBuildingFilter === 'sede' && isGarageFloor(key.floor)) return;
      if (returnBuildingFilter === 'garagem' && !isGarageFloor(key.floor)) return;
      map.set(key.floor, (map.get(key.floor) ?? 0) + 1);
    });
    return buildingFloors
      .map((floor) => ({ floor, count: map.get(floor) ?? 0 }))
      .filter((f) => f.count > 0);
  }, [buildingFloors, baseActiveLoans, returnBuildingFilter]);

  const activeLoans = useMemo(() => {
    return baseActiveLoans.filter(({ reservation, key }) => {
      if (returnStatusFilter === 'in-use' && reservation.status !== 'Em Uso') return false;
      if (returnStatusFilter === 'overdue' && reservation.status !== 'Atrasada') return false;
      if (returnBuildingFilter === 'sede' && isGarageFloor(key.floor)) return false;
      if (returnBuildingFilter === 'garagem' && !isGarageFloor(key.floor)) return false;
      if (effectiveReturnFloor !== 'Todos' && key.floor !== effectiveReturnFloor) return false;
      return true;
    });
  }, [
    baseActiveLoans,
    returnStatusFilter,
    returnBuildingFilter,
    effectiveReturnFloor,
  ]);

  useEffect(() => {
    setReturnPage(1);
  }, [
    debouncedReturnSearch,
    returnStatusFilter,
    returnBuildingFilter,
    effectiveReturnFloor,
    returnPageSize,
  ]);

  const safeReturnPage = Math.min(
    returnPage,
    Math.max(1, Math.ceil(activeLoans.length / returnPageSize)),
  );
  const paginatedActiveLoans = useMemo(() => {
    const start = (safeReturnPage - 1) * returnPageSize;
    return activeLoans.slice(start, start + returnPageSize);
  }, [activeLoans, safeReturnPage, returnPageSize]);

  const openQrScannerFor = (key: VaultKey | null = null, initialPin = '') => {
    setScannerExpectedKey(key);
    setScannerInitialPin(initialPin);
    setQrScannerOpen(true);
  };

  useEffect(() => {
    if (!quickDropdownOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (quickBarContainerRef.current && !quickBarContainerRef.current.contains(e.target as Node)) {
        setQuickDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [quickDropdownOpen]);

  const quickLookupMatches = useMemo(() => {
    const trimmed = quickInput.trim();
    if (!trimmed) {
      return {
        reservations: [] as { reservation: KeyReservation; key: VaultKey }[],
        keys: [] as VaultKey[],
      };
    }
    const lower = trimmed.toLowerCase();
    const matchedReservations: { reservation: KeyReservation; key: VaultKey }[] = [];

    for (const r of state.reservations) {
      if (r.status !== 'Aprovada' && r.status !== 'Em Uso' && r.status !== 'Atrasada') continue;
      const key = state.keys.find((k) => k.id === r.keyId);
      if (!key) continue;

      const pinMatches = r.pin.includes(trimmed);
      const requesterMatches = matchesTokensInText(
        trimmed,
        `${r.requester.fullName} ${r.requester.registration} ${r.requester.department}`,
      );
      const keyMatches = matchesKeySearch(key, trimmed);
      if (pinMatches || requesterMatches || keyMatches || key.code.toLowerCase().includes(lower)) {
        matchedReservations.push({ reservation: r, key });
      }
    }

    const matchedResKeyIds = new Set(matchedReservations.map((m) => m.key.id));
    const matchedKeys = state.keys
      .filter((k) => k.status === 'Disponível' && !matchedResKeyIds.has(k.id) && matchesKeySearch(k, trimmed))
      .slice(0, Math.max(0, 6 - matchedReservations.length));

    return {
      reservations: matchedReservations.slice(0, 6),
      keys: matchedKeys,
    };
  }, [quickInput, state.reservations, state.keys]);

  const quickMatchedKeyIds = useMemo(() => {
    if (!quickInput.trim()) return undefined;
    const ids = new Set<string>();
    for (const m of quickLookupMatches.reservations) ids.add(m.key.id);
    for (const k of quickLookupMatches.keys) ids.add(k.id);
    return ids.size > 0 ? Array.from(ids) : undefined;
  }, [quickInput, quickLookupMatches]);

  const processQuickOperationValue = (rawValue: string) => {
    const res = keyVaultEngine.executeQuickOperation(rawValue, operatorLabel);
    if (res.requiresJustification && res.key && res.reservation) {
      setQuickDropdownOpen(false);
      setPendingCriticalRelease({
        source: 'quick-bar',
        rawInput: rawValue,
        key: res.key,
        reservation: res.reservation,
      });
      return;
    }
    if (res.ok) {
      soundAlert.playSuccessChime();
      setQuickInput('');
      setQuickDropdownOpen(false);
      setToast({
        id: Date.now(),
        type: 'success',
        title: res.action === 'release' ? 'Liberação Concluída' : 'Devolução Registrada',
        message: res.message,
      });
      setFeedbackBanner({ type: 'success', text: res.message });
    } else {
      setToast({
        id: Date.now(),
        type: 'error',
        title: 'Leitura Rápida',
        message: res.message,
      });
      setFeedbackBanner({ type: 'error', text: res.message });
    }
    window.setTimeout(() => quickInputRef.current?.focus(), 20);
  };

  const handleQuickInputChange = (nextValue: string) => {
    setQuickInput(nextValue);
    const trimmed = nextValue.trim();
    if (!trimmed) {
      setQuickDropdownOpen(false);
      return;
    }

    // Auto-execute immediately when a valid 6-digit active/approved PIN or structured QR payload is entered
    if (/^\d{6}$/.test(trimmed)) {
      const hasLivePin = state.reservations.some(
        (r) => r.pin === trimmed && (r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada'),
      );
      if (hasLivePin) {
        processQuickOperationValue(trimmed);
        return;
      }
    }

    if (
      trimmed.startsWith('CLAVITECH:') ||
      (trimmed.startsWith('{') && trimmed.endsWith('}') && trimmed.includes('"keyId"'))
    ) {
      processQuickOperationValue(trimmed);
      return;
    }

    if (activeTab !== 'locator') {
      setActiveTab('locator');
    }
    setQuickDropdownOpen(true);
  };

  const handleQuickOperationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickLookupMatches.reservations.length === 1) {
      processQuickOperationValue(quickLookupMatches.reservations[0].reservation.pin);
      return;
    }
    processQuickOperationValue(quickInput);
  };

  const handleValidatePin = (res: KeyReservation, key: VaultKey) => {
    const enteredPin = (pinInputs[res.id] ?? '').trim();
    if (enteredPin.length < 6) {
      setFeedbackBanner({
        type: 'error',
        text: `Digite o PIN de 6 dígitos do solicitante para validar a retirada de ${key.code}.`,
      });
      return;
    }

    if (enteredPin !== res.pin) {
      setValidatedPinIds((prev) => ({ ...prev, [res.id]: false }));
      setFeedbackBanner({
        type: 'error',
        text: `PIN inválido para a reserva de ${key.code}. Confira o código com ${res.requester.fullName}.`,
      });
      return;
    }

    if (key.isCritical && (!key.restrictedAccessMode || key.restrictedAccessMode === 'all')) {
      setPendingCriticalRelease({
        source: 'queue',
        reservation: res,
        key,
        pin: enteredPin,
      });
      return;
    }

    const result = keyVaultEngine.releaseKey(res.id, enteredPin, operatorLabel, {
      viaQuickBar: true,
      quickBarMethod: 'PIN',
    });
    if (result.ok) {
      soundAlert.playSuccessChime();
      setValidatedPinIds((prev) => ({ ...prev, [res.id]: true }));
      setFeedbackBanner({ type: 'success', text: result.message });
    } else {
      setFeedbackBanner({ type: 'error', text: result.message });
    }
  };

  const handleReleaseByBadge = (res: KeyReservation, key?: VaultKey) => {
    const targetKey = key ?? state.keys.find((k) => k.id === res.keyId);
    if (
      targetKey?.isCritical &&
      (!targetKey.restrictedAccessMode || targetKey.restrictedAccessMode === 'all')
    ) {
      setPendingCriticalRelease({
        source: 'queue',
        reservation: res,
        key: targetKey,
        pin: '',
      });
      return;
    }

    const result = keyVaultEngine.releaseKey(res.id, '', operatorLabel, {
      badgeVerified: true,
      quickBarMethod: 'Crachá',
    });
    if (result.ok) {
      soundAlert.playSuccessChime();
      setFeedbackBanner({ type: 'success', text: result.message });
    } else {
      setFeedbackBanner({ type: 'error', text: result.message });
    }
  };

  const handleReleaseQr = (res: KeyReservation, key?: VaultKey) => {
    const enteredPin = (pinInputs[res.id] ?? '').replace(/\s+/g, '').trim();
    const targetKey = key ?? state.keys.find((k) => k.id === res.keyId) ?? null;

    if (enteredPin === res.pin && targetKey) {
      if (
        targetKey.isCritical &&
        (!targetKey.restrictedAccessMode || targetKey.restrictedAccessMode === 'all')
      ) {
        setPendingCriticalRelease({
          source: 'queue',
          reservation: res,
          key: targetKey,
          pin: enteredPin,
        });
        return;
      }
      const result = keyVaultEngine.releaseKey(res.id, enteredPin, operatorLabel, {
        viaQuickBar: true,
        quickBarMethod: 'PIN',
      });
      if (result.ok) {
        soundAlert.playSuccessChime();
        setFeedbackBanner({ type: 'success', text: result.message });
      } else {
        setFeedbackBanner({ type: 'error', text: result.message });
      }
      return;
    }

    if (requireQr) {
      openQrScannerFor(targetKey, enteredPin);
      return;
    }

    const result = keyVaultEngine.releaseKey(res.id, enteredPin, operatorLabel);
    if (result.ok) {
      soundAlert.playSuccessChime();
      setFeedbackBanner({ type: 'success', text: result.message });
    } else {
      setFeedbackBanner({ type: 'error', text: result.message });
    }
  };

  const handleConfirmCriticalRelease = (justification: string) => {
    if (!pendingCriticalRelease) return;

    if (pendingCriticalRelease.source === 'quick-bar') {
      const res = keyVaultEngine.executeQuickOperation(
        pendingCriticalRelease.rawInput,
        operatorLabel,
        { justification },
      );
      setPendingCriticalRelease(null);
      if (res.ok) {
        soundAlert.playSuccessChime();
        setQuickInput('');
        setToast({
          id: Date.now(),
          type: 'success',
          title: 'Liberação Restrita Concluída',
          message: res.message,
        });
        setFeedbackBanner({ type: 'success', text: res.message });
      } else {
        setToast({
          id: Date.now(),
          type: 'error',
          title: 'Leitura Rápida',
          message: res.message,
        });
        setFeedbackBanner({ type: 'error', text: res.message });
      }
      window.setTimeout(() => quickInputRef.current?.focus(), 20);
      return;
    }

    const usingBadge = !pendingCriticalRelease.pin;
    const res = keyVaultEngine.releaseKey(
      pendingCriticalRelease.reservation.id,
      pendingCriticalRelease.pin,
      operatorLabel,
      {
        badgeVerified: usingBadge,
        viaQuickBar: !usingBadge,
        quickBarMethod: usingBadge ? 'Crachá' : 'PIN',
        justification,
      },
    );
    setPendingCriticalRelease(null);
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedbackBanner({ type: 'success', text: res.message });
    } else {
      setFeedbackBanner({ type: 'error', text: res.message });
    }
  };

  const openReturnModal = (reservation: KeyReservation, key: VaultKey) => {
    if (requireQr) {
      openQrScannerFor(key);
      return;
    }
    setReturnTarget({ reservation, key });
    setIsThirdPartyReturn(false);
    setThirdPartyName('');
    setThirdPartyReg('');
    setThirdPartyRelation('');
  };

  const confirmReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;

    if (isThirdPartyReturn) {
      const nextThirdErrors: Record<string, string> = {};
      const nameCheck = validateFullName(thirdPartyName);
      if (!nameCheck.valid) nextThirdErrors.name = nameCheck.message;
      const regCheck = validateRegistration(thirdPartyReg);
      if (!regCheck.valid) nextThirdErrors.reg = regCheck.message;
      if (thirdPartyRelation.trim()) {
        const relCheck = validateDepartment(thirdPartyRelation);
        if (!relCheck.valid) nextThirdErrors.relation = relCheck.message;
      }
      if (Object.keys(nextThirdErrors).length > 0) {
        setThirdPartyErrors(nextThirdErrors);
        setFeedbackBanner({
          type: 'error',
          text:
            nextThirdErrors.name ??
            nextThirdErrors.reg ??
            nextThirdErrors.relation ??
            'Verifique os dados do terceiro.',
        });
        return;
      }
      setThirdPartyErrors({});
    }

    const result = keyVaultEngine.returnKey(
      returnTarget.reservation.id,
      isThirdPartyReturn
        ? {
            fullName: thirdPartyName.trim(),
            registration: thirdPartyReg.trim().toUpperCase(),
            isThirdParty: true,
            relation: thirdPartyRelation.trim() || 'Terceiro',
          }
        : {
            fullName: returnTarget.reservation.requester.fullName,
            registration: returnTarget.reservation.requester.registration,
            isThirdParty: false,
          },
      operatorLabel,
    );

    setReturnTarget(null);
    if (result.ok) {
      soundAlert.playSuccessChime();
      setFeedbackBanner({ type: 'success', text: result.message });
    } else {
      setFeedbackBanner({ type: 'error', text: result.message });
    }
  };

  const handleOpenChargeDrawer = (reservation: KeyReservation, key: VaultKey) => {
    setChargeDrawerRef({ reservationId: reservation.id, keyId: key.id });
  };

  const handleRegisterChargeFromDrawer = async (reservationId: string) => {
    const updatedRes = keyVaultEngine.chargeOverdueRequester(reservationId, operatorLabel);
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

    const templateVars = {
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
        subjectText: renderCollectionTemplate(serverCfg.smtp.subjectTemplate, templateVars),
        messageText: renderCollectionTemplate(serverCfg.policy.messageTemplate, templateVars),
      });

      setRecentlyChargedId(reservationId);
      soundAlert.playSuccessChime();
      setFeedbackBanner({
        type: dispatchRes.ok || dispatchRes.noServersConfigured ? 'success' : 'error',
        text: dispatchRes.noServersConfigured
          ? `Cobrança #${updatedRes.chargeCount} registrada para ${updatedRes.requester.fullName}.`
          : dispatchRes.summary,
      });
      window.setTimeout(() => setRecentlyChargedId(null), 3500);
    } finally {
      setChargingId(null);
    }
  };

  const handleExtendLoan = (reservationId: string, extraMinutes = 60) => {
    const res = keyVaultEngine.extendReservationDueAt(reservationId, extraMinutes, operatorLabel);
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedbackBanner({ type: 'success', text: res.message });
    } else {
      setFeedbackBanner({ type: 'error', text: res.message });
    }
  };

  const handleCancelApprovedReservation = (reservationId: string) => {
    const ok = keyVaultEngine.cancelReservation(reservationId, operatorLabel);
    setConfirmCancelId(null);
    if (ok) {
      soundAlert.playSuccessChime();
      setFeedbackBanner({ type: 'success', text: 'Reserva cancelada e chave liberada no inventário.' });
    } else {
      setFeedbackBanner({ type: 'error', text: 'Não foi possível cancelar esta reserva.' });
    }
  };

  const selectKeyForLoss = (keyId: string) => {
    setLossKeyId(keyId);
    setLossFieldErrors({});
    setFeedbackBanner(null);

    if (!keyId) {
      setLossNewCode('');
      setLossNewRfid('');
      setPromoteSpareFromVault(false);
      setLossPerson({ fullName: '', registration: '', department: '', email: '', phone: '' });
      return;
    }

    const key = state.keys.find((k) => k.id === keyId);
    if (key) {
      setPromoteSpareFromVault(
        Boolean(key.hasSpareKey && key.spareKeyStatus !== 'Em Uso (Emergência)'),
      );
      const baseCode = key.code.replace(/-R\d+$/i, '');
      let rev = state.lossHistory.length + 2;
      let candidateCode = `${baseCode.slice(0, 16)}-R${rev}`;
      const existingCodes = new Set(
        state.keys.filter((k) => k.id !== key.id).map((k) => k.code.toUpperCase()),
      );
      while (existingCodes.has(candidateCode.toUpperCase())) {
        rev += 1;
        candidateCode = `${baseCode.slice(0, 16)}-R${rev}`;
      }
      setLossNewCode(candidateCode.toUpperCase());

      let rfidRev = state.lossHistory.length + 2;
      const existingRfids = new Set([
        ...state.keys.filter((k) => k.id !== key.id).map((k) => k.rfidTag.toUpperCase()),
        ...state.lossHistory.map((l) => l.oldRfidTag.toUpperCase()),
      ]);
      let candidateRfid = `RF-${String(key.slot).padStart(3, '0')}S${String(rfidRev).padStart(2, '0')}`;
      while (existingRfids.has(candidateRfid)) {
        rfidRev += 1;
        candidateRfid = `RF-${String(key.slot).padStart(3, '0')}S${String(rfidRev).padStart(2, '0')}`;
      }
      setLossNewRfid(candidateRfid);
    }

    const openOrRecentRes = state.reservations.find(
      (r) =>
        r.keyId === keyId &&
        (r.status === 'Em Uso' || r.status === 'Atrasada' || r.status === 'Aprovada'),
    );
    const matchedRes =
      openOrRecentRes ?? state.reservations.find((r) => r.keyId === keyId) ?? null;
    if (matchedRes) {
      setLossPerson({
        ...matchedRes.requester,
        phone:
          matchedRes.requester.phone === '(31) 99000-0000'
            ? ''
            : matchedRes.requester.phone,
      });
    } else {
      setLossPerson({ fullName: '', registration: '', department: '', email: '', phone: '' });
    }
  };

  const handleReportLossSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!lossKeyId) errs.keyId = 'Selecione a chave perdida.';

    const codeCheck = validateKeyCode(lossNewCode);
    if (!codeCheck.valid) errs.newCode = codeCheck.message;
    const rfidCheck = validateRfidTag(lossNewRfid);
    if (!rfidCheck.valid) errs.newRfid = rfidCheck.message;
    const nameCheck = validateFullName(lossPerson.fullName);
    if (!nameCheck.valid) errs.fullName = nameCheck.message;
    const regCheck = validateRegistration(lossPerson.registration);
    if (!regCheck.valid) errs.registration = regCheck.message;
    const deptCheck = validateDepartment(lossPerson.department);
    if (!deptCheck.valid) errs.department = deptCheck.message;
    const trimmedPhone = lossPerson.phone.trim();
    if (trimmedPhone && trimmedPhone !== '(31) 99000-0000') {
      const phoneCheck = validatePhone(trimmedPhone);
      if (!phoneCheck.valid) errs.phone = phoneCheck.message;
    }
    if (lossPerson.email.trim()) {
      const emailCheck = validateEmail(lossPerson.email);
      if (!emailCheck.valid) errs.email = emailCheck.message;
    }
    const reasonCheck = validateOccurrenceReason(lossReason);
    if (!reasonCheck.valid) errs.reason = reasonCheck.message;

    if (Object.keys(errs).length > 0) {
      setLossFieldErrors(errs);
      setFeedbackBanner({
        type: 'error',
        text: Object.values(errs)[0] ?? 'Corrija os campos destacados antes de registrar.',
      });
      return;
    }
    setLossFieldErrors({});

    const shouldPromoteSpare = Boolean(
      selectedLossKey?.hasSpareKey &&
        selectedLossKey.spareKeyStatus !== 'Em Uso (Emergência)' &&
        promoteSpareFromVault,
    );

    const result = keyVaultEngine.reportLossAndReplace({
      keyId: lossKeyId,
      newCode: lossNewCode,
      newRfidTag: lossNewRfid,
      responsiblePerson: {
        ...lossPerson,
        phone: trimmedPhone === '(31) 99000-0000' ? '' : trimmedPhone,
      },
      reason: lossReason,
      recordedBy: operatorLabel,
      promotedFromSpareVault: shouldPromoteSpare,
    });

    if (result.ok) {
      soundAlert.playSuccessChime();
      setFeedbackBanner({ type: 'success', text: result.message });
      setToast({
        id: Date.now(),
        type: 'success',
        title: shouldPromoteSpare
          ? 'Perda Registrada · Reserva do Cofre Promovida'
          : 'Perda e Substituição Registradas',
        message: result.message,
      });
      setLossKeyId('');
      setLossNewCode('');
      setLossNewRfid('');
      setLossReason('');
      setPromoteSpareFromVault(false);
      setLossFieldErrors({});
      setLossPerson({ fullName: '', registration: '', department: '', email: '', phone: '' });
      if (isMinimal) {
        setActiveTab('locator');
      }
    } else {
      setLossFieldErrors({ form: result.message });
      setFeedbackBanner({ type: 'error', text: result.message });
    }
  };

  const selectedLossKey = state.keys.find((k) => k.id === lossKeyId);
  const totalApprovedCount = useMemo(
    () => state.reservations.filter((r) => r.status === 'Aprovada').length,
    [state.reservations],
  );
  const totalActiveLoansCount = useMemo(
    () => state.reservations.filter((r) => r.status === 'Em Uso' || r.status === 'Atrasada').length,
    [state.reservations],
  );

  const renderQuickOperationInput = (isMinimalBar: boolean) => {
    const trimmed = quickInput.trim();
    const totalQuickMatches =
      quickLookupMatches.reservations.length + quickLookupMatches.keys.length;
    const showDropdown = quickDropdownOpen && trimmed.length > 0;

    return (
      <div ref={quickBarContainerRef} className="relative flex-1 min-w-0">
        <ScanLine
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[var(--primary-color)] ${
            isMinimalBar ? 'left-2.5 h-3.5 w-3.5' : 'left-3 h-4 w-4'
          }`}
        />
        <input
          ref={quickInputRef}
          id="operator-quick-bar-input"
          type="text"
          autoFocus
          value={quickInput}
          onFocus={() => {
            if (trimmed.length > 0) setQuickDropdownOpen(true);
          }}
          onChange={(e) => handleQuickInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setQuickDropdownOpen(false);
            }
          }}
          placeholder="Buscar nome, matrícula, chave, PIN ou bipar QR..."
          aria-label="Busca dinâmica ou leitura rápida por nome, matrícula, chave, PIN ou QR"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          className={
            isMinimalBar
              ? 'min-h-[32px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-8 pr-16 font-mono text-xs font-semibold text-[var(--text-primary)] placeholder:font-sans placeholder:font-normal focus:border-[var(--primary-color)] focus:bg-[var(--bg-surface)] focus:outline-none'
              : 'min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-9 pr-16 font-mono text-xs font-semibold text-[var(--text-primary)] placeholder:font-sans placeholder:font-normal focus:border-[var(--primary-color)] focus:outline-none'
          }
        />

        {trimmed.length > 0 && (
          <div
            className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-1 ${
              isMinimalBar ? 'right-1.5' : 'right-2'
            }`}
          >
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                totalQuickMatches > 0
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-red-500/15 text-red-600 dark:text-red-400'
              }`}
            >
              {totalQuickMatches}
            </span>
            <button
              type="button"
              onClick={() => {
                setQuickInput('');
                setQuickDropdownOpen(false);
                quickInputRef.current?.focus();
              }}
              aria-label="Limpar leitura rápida"
              className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {showDropdown && (
          <div
            role="listbox"
            aria-label="Resultados dinâmicos de PIN, reserva ou chave"
            className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span>
                {totalQuickMatches === 0
                  ? `Nenhuma reserva ou chave para "${trimmed}"`
                  : `${totalQuickMatches} ${totalQuickMatches === 1 ? 'correspondência' : 'correspondências'}`}
              </span>
              <span className="text-[10px] opacity-80">Clique para agir</span>
            </div>

            {quickLookupMatches.reservations.map(({ reservation, key }) => {
              const isRelease = reservation.status === 'Aprovada';
              return (
                <button
                  key={reservation.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => processQuickOperationValue(reservation.pin)}
                  className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-subtle)]/60 px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-muted)] last:border-b-0 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--primary-color)] tabular-nums shrink-0">
                      PIN {reservation.pin}
                    </span>
                    <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                      {key.cabinet}·{String(key.slot).padStart(3, '0')}
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-primary)] shrink-0">
                      {key.code}
                    </span>
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {reservation.requester.fullName}
                    </span>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                      isRelease
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {isRelease ? 'Liberar' : 'Devolver'}
                  </span>
                </button>
              );
            })}

            {quickLookupMatches.keys.map((key) => (
              <button
                key={key.id}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  keyVaultEngine.setHighlightedSlot(key.id);
                  setActiveTab('locator');
                  setQuickInput('');
                  setQuickDropdownOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-subtle)]/60 px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-muted)] last:border-b-0 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                    {key.cabinet}·{String(key.slot).padStart(3, '0')}
                  </span>
                  <span className="font-mono font-semibold text-[var(--primary-color)] shrink-0">
                    {key.code}
                  </span>
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {key.name}
                  </span>
                </div>
                <span className="rounded-md bg-slate-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] shrink-0">
                  Ver no Claviculário
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={isMinimal ? 'space-y-2' : 'space-y-3.5'}>
      {isMinimal ? (
        /* Ultra-Compact Single-Row Essential Command Bar */
        <div
          data-tour="operator-workspace"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
        >
          <BrandLogo
            variant="minimal"
            companyLogo={state.companyLogo}
            companyName={state.companyName}
            showCompanyName={state.showCompanyName}
          />

          {/* Essential View Switcher */}
          <TabBar
            variant="compact"
            ariaLabel="Modos do operador"
            activeId={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: 'locator',
                label: 'Claviculário',
                icon: <KeyRound className="h-3.5 w-3.5 shrink-0" />,
              },
              {
                id: 'release',
                label: totalApprovedCount > 0 ? `Liberar (${totalApprovedCount})` : 'Liberar',
              },
              {
                id: 'return',
                label:
                  totalActiveLoansCount > 0 ? `Devoluções (${totalActiveLoansCount})` : 'Devoluções',
                inactiveClassName:
                  overdueItems.length > 0
                    ? 'text-red-600 hover:bg-[var(--bg-surface)] dark:text-red-400'
                    : undefined,
              },
              {
                id: 'loss',
                label: 'Perda',
                activeColor: '#DC2626',
              },
            ]}
          />

          {/* Inline Auto-Focus Quick Scan / PIN Bar + Camera QR Trigger */}
          <form
            data-tour="quick-scan-bar"
            onSubmit={handleQuickOperationSubmit}
            className="flex flex-1 min-w-[175px] items-center gap-1.5"
          >
            {renderQuickOperationInput(true)}

            <button
              type="button"
              onClick={() => openQrScannerFor(null, '')}
              title="Abrir leitor de QR Code pela câmera"
              aria-label="Ler QR da Chave"
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
              <span className="hidden md:inline">Ler QR</span>
            </button>
          </form>

          {/* Right Essential Controls: Conditional Overdue Alert + Exit Minimal Mode */}
          <div className="flex items-center gap-1.5 ml-auto shrink-0">
            {overdueItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setReturnStatusFilter('overdue');
                  setActiveTab('return');
                }}
                title="Ver chaves em atraso agora"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {overdueItems.length} em atraso
              </button>
            )}

            {onOpenHelpCenter && (
              <button
                type="button"
                onClick={onOpenHelpCenter}
                title="Central de Ajuda e Mapa de Funcionalidades (? ou F1)"
                aria-label="Central de Ajuda"
                className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--primary-color)] transition-colors hover:border-[var(--primary-color)] shrink-0 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleMinimal}
              title="Sair do modo essencial e exibir visualização completa"
              aria-pressed="true"
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
              Visão Completa
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title={`Sair do sistema (${operatorLabel})`}
                aria-label="Sair do sistema"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/80 px-2.5 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                Sair
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Compact Auto-Focus Quick Operation Bar */}
          <form
            data-tour="quick-scan-bar"
            onSubmit={handleQuickOperationSubmit}
            className="rounded-xl border border-[var(--primary-color)]/45 bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-2xs"
          >
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white shrink-0"
                  style={{ backgroundColor: 'var(--primary-color)' }}
                >
                  <Zap className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="operator-quick-bar-input"
                      className="block text-xs font-bold text-[var(--text-primary)]"
                    >
                      Operação Rápida
                    </label>
                    <HelpTooltip
                      title="Leitura Rápida (Auto-Focus)"
                      text="Bipe o QR Code da chave ou digite o PIN e pressione Enter. Se a chave estiver aguardando retirada, a liberação é concluída; se estiver em uso, a devolução é registrada na hora."
                    />
                  </div>
                  <span className="hidden lg:block text-[11px] text-[var(--text-secondary)]">
                    QR ou PIN para liberar / devolver
                  </span>
                </div>
              </div>

              <div className="flex flex-1 items-center gap-2">
                {renderQuickOperationInput(false)}
              </div>
            </div>
          </form>

          {/* Minimalist Collapsible Overdue Alert Strip */}
          <OverdueAlertBanner
            overdueItems={overdueItems}
            onCharge={handleOpenChargeDrawer}
            onQuickReturn={openReturnModal}
            onExtendDue={(id) => handleExtendLoan(id, 60)}
            onSelectKey={(k) => setHistoryKeyId(k.id)}
            recentlyChargedId={recentlyChargedId}
            chargingId={chargingId}
          />

          {/* Executive Workspace Header & Tabs */}
          <div
            data-tour="operator-workspace"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-3"
          >
            {!isAdminContext && (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)]">
                    Operação do Claviculário
                  </h1>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Claviculário prioritário, liberações e devoluções nos {state.keys.length} slots
                    {requireQr ? ' · QR obrigatório' : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openQrScannerFor(null, '')}
                    style={{ backgroundColor: 'var(--primary-color)' }}
                    className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                  >
                    <ScanLine className="h-3 w-3 shrink-0" />
                    Ler QR da Chave
                  </button>

                  <button
                    type="button"
                    onClick={() => setReportModalOpen(true)}
                    className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="h-3 w-3 shrink-0" />
                    Relatório
                  </button>

                  {onOpenWallQr && (
                    <button
                      type="button"
                      onClick={onOpenWallQr}
                      className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                    >
                      <QrCode className="h-3 w-3 shrink-0" />
                      QR Code do Solicitante
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleMinimal}
                    title="Ativar modo minimalista: exibe somente o essencial com máximo aproveitamento da tela"
                    aria-pressed="false"
                    className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3 shrink-0 text-[var(--primary-color)]" />
                    Modo Essencial
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <TabBar
                variant="pill"
                ariaLabel="Modos do operador"
                activeId={activeTab}
                onChange={setActiveTab}
                items={[
                  {
                    id: 'locator',
                    label: `Claviculário (${state.keys.length})`,
                    icon: <KeyRound className="h-3.5 w-3.5 shrink-0" />,
                  },
                  { id: 'release', label: `Liberar (${totalApprovedCount})` },
                  { id: 'return', label: `Devoluções (${totalActiveLoansCount})` },
                  { id: 'loss', label: 'Perda e Substituição', activeColor: '#DC2626' },
                ]}
              />

              {isAdminContext && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleMinimal}
                    title="Ativar modo minimalista: exibe somente o essencial com máximo aproveitamento da tela"
                    aria-pressed="false"
                    className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3 shrink-0 text-[var(--primary-color)]" />
                    Modo Essencial
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(true)}
                    className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="h-3 w-3 shrink-0" />
                    Relatório
                  </button>
                  <button
                    type="button"
                    onClick={() => openQrScannerFor(null, '')}
                    style={{ backgroundColor: 'var(--primary-color)' }}
                    className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                  >
                    <ScanLine className="h-3 w-3 shrink-0" />
                    Ler QR da Chave
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
            feedbackBanner.type === 'success'
              ? 'border-[var(--brand-border-soft)] bg-[var(--brand-soft)] text-[var(--text-primary)]'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            aria-label="Fechar aviso"
            className="rounded p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: Release Queue — Spacious Corporate Table (py-3.5) */}
      {activeTab === 'release' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          {/* Quick Search & Filters */}
          <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={releaseSearch}
                onChange={(e) => setReleaseSearch(e.target.value)}
                placeholder="Buscar por chave, solicitante, matrícula ou PIN..."
                aria-label="Buscar reserva para liberar"
                className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-9 pr-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasGarage && (
                <div className="inline-flex rounded-xl bg-[var(--bg-muted)] p-1">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'sede', label: 'Sede' },
                      { id: 'garagem', label: 'Garagem' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setReleaseBuildingFilter(opt.id);
                        setReleaseFloorFilter('Todos');
                      }}
                      className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold cursor-pointer ${
                        releaseBuildingFilter === opt.id
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <select
                value={effectiveReleaseFloor}
                onChange={(e) => setReleaseFloorFilter(e.target.value as FloorName | 'Todos')}
                aria-label="Filtrar andar na liberação"
                className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none cursor-pointer"
              >
                <option value="Todos">Todos os andares ({filteredApprovedReservations.length})</option>
                {releaseFloorOptions.map((opt) => (
                  <option key={opt.floor} value={opt.floor}>
                    {opt.floor} ({opt.count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredApprovedReservations.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm text-[var(--text-secondary)]">
                Nenhuma reserva aguardando retirada.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-app)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    <th className="py-3 pl-5 pr-3">Chave / Localização</th>
                    <th className="py-3 px-3">Solicitante</th>
                    <th className="py-3 px-3">Retirada / Prazo</th>
                    <th className="py-3 px-3">PIN</th>
                    <th className="py-3 pl-3 pr-5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {paginatedApprovedReservations.map(({ reservation, key }) => {
                    const floorTheme = getFloorIdentity(key.floor);
                    const isPinValidated = Boolean(validatedPinIds[reservation.id]);
                    return (
                      <tr
                        key={reservation.id}
                        className="transition-colors hover:bg-[var(--bg-muted)]/40"
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`h-2.5 w-2.5 rounded-xs shrink-0 ${floorTheme.dotBg}`}
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                                <button
                                  type="button"
                                  onClick={() => setHistoryKeyId(key.id)}
                                  title={`Ver histórico e auditoria de ${key.code}`}
                                  className="font-mono font-bold text-[var(--primary-color)] hover:underline cursor-pointer"
                                >
                                  {key.code}
                                </button>
                                {key.isCritical && <CriticalKeyBadge />}
                                <span>· {key.name}</span>
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                                {key.floor} · Gab. {key.cabinet} · Slot {key.slotFormatted}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {reservation.requester.fullName}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            {reservation.requester.department} · Mat.{' '}
                            <span className="font-mono tabular-nums">
                              {isAdminContext
                                ? reservation.requester.registration
                                : maskRegistration(reservation.requester.registration)}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                          <div>
                            Retirada:{' '}
                            {new Date(reservation.pickupAt).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                          <div>
                            Devolução:{' '}
                            {new Date(reservation.dueAt).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={pinInputs[reservation.id] ?? ''}
                              onChange={(e) => {
                                setPinInputs({ ...pinInputs, [reservation.id]: e.target.value });
                                setValidatedPinIds((prev) => ({
                                  ...prev,
                                  [reservation.id]: false,
                                }));
                              }}
                              placeholder="PIN 6 díg."
                              aria-label={`PIN para ${key.code}`}
                              className="min-h-[34px] w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-center font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                            />
                            {isPinValidated && (
                              <ShieldCheck
                                aria-label="PIN validado"
                                className="h-4 w-4 text-emerald-500 shrink-0"
                              />
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 pl-3 pr-5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleReleaseByBadge(reservation, key)}
                              style={{ backgroundColor: 'var(--primary-color)' }}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                            >
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                              Liberar (Crachá)
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                (pinInputs[reservation.id] ?? '').trim()
                                  ? handleValidatePin(reservation, key)
                                  : handleReleaseQr(reservation, key)
                              }
                              title="Opcional: validar por PIN ou ler QR Code"
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                            >
                              <QrCode className="h-3.5 w-3.5 shrink-0" />
                              {(pinInputs[reservation.id] ?? '').trim() ? 'PIN' : 'QR'}
                            </button>

                            {confirmCancelId === reservation.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleCancelApprovedReservation(reservation.id)}
                                  className="min-h-[34px] rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] px-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(reservation.id)}
                                title="Cancelar reserva"
                                aria-label={`Cancelar reserva de ${key.code}`}
                                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-red-400 hover:text-red-500 cursor-pointer"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <TablePagination
                totalItems={filteredApprovedReservations.length}
                currentPage={safeReleasePage}
                pageSize={releasePageSize}
                itemLabel="reservas"
                onPageChange={setReleasePage}
                onPageSizeChange={setReleasePageSize}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Returns Queue — Spacious Corporate Table (py-3.5) */}
      {activeTab === 'return' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={returnSearch}
                onChange={(e) => setReturnSearch(e.target.value)}
                placeholder="Buscar chave em uso, solicitante, matrícula ou PIN..."
                aria-label="Buscar devolução"
                className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-9 pr-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
            </div>

            {baseActiveLoans.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex max-w-full overflow-x-auto flex-nowrap items-center gap-1 rounded-xl bg-[var(--bg-muted)] p-1 shrink-0">
                  {(
                    [
                      { id: 'all', label: 'Todas' },
                      { id: 'in-use', label: 'Em Uso' },
                      { id: 'overdue', label: 'Em Atraso' },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setReturnStatusFilter(pill.id)}
                      className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        returnStatusFilter === pill.id
                          ? pill.id === 'overdue'
                            ? 'bg-red-600 text-white shadow-2xs'
                            : pill.id === 'in-use'
                              ? 'bg-sky-600 text-white shadow-2xs'
                              : 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                {hasGarage && (
                  <div className="inline-flex rounded-xl bg-[var(--bg-muted)] p-1">
                    {(
                      [
                        { id: 'todos', label: 'Todos' },
                        { id: 'sede', label: 'Sede' },
                        { id: 'garagem', label: 'Garagem' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setReturnBuildingFilter(opt.id);
                          setReturnFloorFilter('Todos');
                        }}
                        className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold cursor-pointer ${
                          returnBuildingFilter === opt.id
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                <select
                  value={effectiveReturnFloor}
                  onChange={(e) => setReturnFloorFilter(e.target.value as FloorName | 'Todos')}
                  aria-label="Filtrar andar na devolução"
                  className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none cursor-pointer"
                >
                  <option value="Todos">Todos os andares ({activeLoans.length})</option>
                  {returnFloorOptions.map((opt) => (
                    <option key={opt.floor} value={opt.floor}>
                      {opt.floor} ({opt.count})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {activeLoans.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm text-[var(--text-secondary)]">
                Nenhuma chave em uso no momento.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-app)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    <th className="py-3 pl-5 pr-3">Chave / Localização</th>
                    <th className="py-3 px-3">Portador</th>
                    <th className="py-3 px-3">Prazo / Situação</th>
                    <th className="py-3 pl-3 pr-5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {paginatedActiveLoans.map(({ reservation, key }) => {
                    const isOverdue = reservation.status === 'Atrasada';
                    const floorTheme = getFloorIdentity(key.floor);
                    return (
                      <tr
                        key={reservation.id}
                        className={`transition-colors ${
                          isOverdue
                            ? 'bg-red-50/40 dark:bg-red-950/20 hover:bg-red-50/70 dark:hover:bg-red-950/30'
                            : 'hover:bg-[var(--bg-muted)]/40'
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`h-2.5 w-2.5 rounded-xs shrink-0 ${
                                isOverdue ? 'bg-red-500' : floorTheme.dotBg
                              }`}
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                                <button
                                  type="button"
                                  onClick={() => setHistoryKeyId(key.id)}
                                  title={`Ver histórico e auditoria de ${key.code}`}
                                  className="font-mono font-bold text-[var(--primary-color)] hover:underline cursor-pointer"
                                >
                                  {key.code}
                                </button>
                                {key.isCritical && <CriticalKeyBadge />}
                                <span>· {key.name}</span>
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                                {key.floor} · Gab. {key.cabinet} · Slot {key.slotFormatted}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                            <span>{reservation.requester.fullName}</span>
                            {reservation.isInternalMaintenance && (
                              <span className="inline-flex items-center rounded border border-indigo-300 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 whitespace-nowrap">
                                Equipe Técnica
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            {reservation.requester.department} ·{' '}
                            <span className="font-mono tabular-nums">
                              {isOverdue || isAdminContext
                                ? reservation.requester.phone
                                : maskPhone(reservation.requester.phone)}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${
                                isOverdue
                                  ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300'
                                  : reservation.isInternalMaintenance
                                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                                    : 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/60 dark:text-sky-300'
                              }`}
                            >
                              {isOverdue
                                ? `Atrasada (${formatOverdueDuration(reservation.dueAt)})`
                                : reservation.isInternalMaintenance
                                  ? 'Em Uso (Manutenção)'
                                  : 'Em Uso'}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                              {new Date(reservation.dueAt).toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 pl-3 pr-5">
                          <div className="flex items-center justify-end gap-2">
                            {isOverdue && (
                              <button
                                type="button"
                                onClick={() => handleOpenChargeDrawer(reservation, key)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300 whitespace-nowrap cursor-pointer"
                              >
                                <BellRing className="h-3.5 w-3.5 shrink-0" />
                                Cobrar
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleExtendLoan(reservation.id, 60)}
                              title="Prorrogar devolução em +1 hora"
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                            >
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              +1h
                            </button>

                            <button
                              type="button"
                              onClick={() => openReturnModal(reservation, key)}
                              style={{ backgroundColor: 'var(--primary-color)' }}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                            >
                              {requireQr ? (
                                <>
                                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                                  Ler QR
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                  Devolver
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <TablePagination
                totalItems={activeLoans.length}
                currentPage={safeReturnPage}
                pageSize={returnPageSize}
                itemLabel="chaves em uso"
                onPageChange={setReturnPage}
                onPageSizeChange={setReturnPageSize}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Locator */}
      {activeTab === 'locator' && (
        <VisualCabinetLocator
          state={state}
          operatorLabel={operatorLabel}
          canAllocateSlots={isAdminContext || canAllocateSlots}
          compactMode={isMinimal}
          externalMatchKeyIds={quickMatchedKeyIds}
          onActionReturn={(res, key) => openReturnModal(res, key)}
          onActionRelease={(res, key) => handleReleaseQr(res, key)}
          onActionReportLoss={(key) => {
            selectKeyForLoss(key.id);
            setActiveTab('loss');
          }}
        />
      )}

      {/* TAB 4: Loss & Replacement */}
      {activeTab === 'loss' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Registrar Perda e Substituição
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Vincule o responsável e ative a nova chave/Tag RFID no mesmo slot.
              </p>
            </div>
            <div className="flex items-center gap-3">
              {selectedLossKey && (
                <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  Gab. {selectedLossKey.cabinet} · Slot {selectedLossKey.slotFormatted} · Tag{' '}
                  {selectedLossKey.rfidTag}
                </span>
              )}
              {isMinimal && (
                <button
                  type="button"
                  onClick={() => setActiveTab('locator')}
                  className="inline-flex min-h-[30px] items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] cursor-pointer"
                >
                  Voltar ao Claviculário
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleReportLossSubmit} noValidate className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <select
                  required
                  value={lossKeyId}
                  onChange={(e) => {
                    selectKeyForLoss(e.target.value);
                    setLossFieldErrors((prev) => ({
                      ...prev,
                      keyId: undefined as unknown as string,
                    }));
                  }}
                  aria-label="Selecionar chave perdida"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 text-xs font-medium text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.keyId
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                >
                  <option value="">Selecione a chave perdida...</option>
                  {state.keys.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code}
                      {k.isCritical ? ' [Restrita]' : ''} · Slot {k.slotFormatted} — {k.name} ({k.floor})
                    </option>
                  ))}
                </select>
                {lossFieldErrors.keyId && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.keyId}
                  </p>
                )}
              </div>

              <div className="sm:col-span-3">
                <input
                  type="text"
                  required
                  value={lossNewCode}
                  onChange={(e) => {
                    setLossNewCode(e.target.value.toUpperCase());
                    if (lossFieldErrors.newCode || lossFieldErrors.form) {
                      setLossFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.newCode;
                        delete next.form;
                        return next;
                      });
                    }
                  }}
                  placeholder="Novo código (CH-008-R2)"
                  aria-label="Novo código da chave"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 font-mono text-xs font-semibold text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.newCode
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                />
                {lossFieldErrors.newCode && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.newCode}
                  </p>
                )}
              </div>

              <div className="sm:col-span-3">
                <input
                  type="text"
                  required
                  value={lossNewRfid}
                  onChange={(e) => {
                    setLossNewRfid(e.target.value.toUpperCase());
                    if (lossFieldErrors.newRfid || lossFieldErrors.form) {
                      setLossFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.newRfid;
                        delete next.form;
                        return next;
                      });
                    }
                  }}
                  placeholder="Nova Tag RFID"
                  aria-label="Nova Tag RFID"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 font-mono text-xs font-semibold text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.newRfid
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                />
                {lossFieldErrors.newRfid && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.newRfid}
                  </p>
                )}
              </div>
            </div>

            {selectedLossKey?.hasSpareKey && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  selectedLossKey.spareKeyStatus === 'Em Uso (Emergência)'
                    ? 'border-orange-200 bg-orange-50/75 text-orange-900 dark:border-orange-900/60 dark:bg-orange-950/35 dark:text-orange-200'
                    : 'border-teal-200 bg-teal-50/75 text-[var(--text-primary)] dark:border-teal-800/70 dark:bg-teal-950/30'
                }`}
              >
                {selectedLossKey.spareKeyStatus === 'Em Uso (Emergência)' ? (
                  <p className="font-medium">
                    <Lock className="mr-1.5 inline h-3.5 w-3.5 text-orange-600" />
                    A cópia reserva desta sala está atualmente em uso emergencial por{' '}
                    <strong>{selectedLossKey.spareHolderName || 'responsável'}</strong>.
                  </p>
                ) : (
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={promoteSpareFromVault}
                      onChange={(e) => setPromoteSpareFromVault(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-teal-600"
                    />
                    <span className="leading-snug">
                      <strong className="inline-flex items-center gap-1.5 font-bold text-teal-800 dark:text-teal-300">
                        <Lock className="h-3.5 w-3.5" />
                        Promover chave reserva do {selectedLossKey.spareVaultLocation || 'Cofre'} para principal
                      </strong>
                      <span className="block text-[11px] text-[var(--text-secondary)]">
                        Retire a cópia do Cofre e pendure neste gancho imediatamente. O novo código assumirá o slot sem deixar o ambiente parado.
                      </span>
                    </span>
                  </label>
                )}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  required
                  value={lossPerson.fullName}
                  onChange={(e) => {
                    setLossPerson({ ...lossPerson, fullName: e.target.value });
                    if (lossFieldErrors.fullName) {
                      setLossFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.fullName;
                        return next;
                      });
                    }
                  }}
                  placeholder="Responsável (Nome completo)"
                  aria-label="Nome do responsável pela perda"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.fullName
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                />
                {lossFieldErrors.fullName && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.fullName}
                  </p>
                )}
              </div>

              <div className="sm:col-span-3">
                <input
                  type="text"
                  required
                  value={lossPerson.registration}
                  onChange={(e) => {
                    setLossPerson({ ...lossPerson, registration: e.target.value.toUpperCase() });
                    if (lossFieldErrors.registration) {
                      setLossFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.registration;
                        return next;
                      });
                    }
                  }}
                  placeholder="Matrícula"
                  aria-label="Matrícula"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.registration
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                />
                {lossFieldErrors.registration && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.registration}
                  </p>
                )}
              </div>

              <div className="sm:col-span-4">
                <input
                  type="text"
                  required
                  value={lossPerson.department}
                  onChange={(e) => {
                    setLossPerson({ ...lossPerson, department: e.target.value });
                    if (lossFieldErrors.department) {
                      setLossFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.department;
                        return next;
                      });
                    }
                  }}
                  placeholder="Setor"
                  aria-label="Setor"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.department
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                />
                {lossFieldErrors.department && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.department}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-3">
                <input
                  type="tel"
                  value={lossPerson.phone}
                  onChange={(e) => {
                    setLossPerson({ ...lossPerson, phone: formatBrazilianPhone(e.target.value) });
                    if (lossFieldErrors.phone) {
                      setLossFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.phone;
                        return next;
                      });
                    }
                  }}
                  placeholder="Telefone / WhatsApp (opcional)"
                  aria-label="Telefone"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.phone
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                />
                {lossFieldErrors.phone && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.phone}
                  </p>
                )}
              </div>

              <div className="sm:col-span-4">
                <input
                  type="email"
                  value={lossPerson.email}
                  onChange={(e) => {
                    setLossPerson({ ...lossPerson, email: e.target.value });
                    if (lossFieldErrors.email) {
                      setLossFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.email;
                        return next;
                      });
                    }
                  }}
                  placeholder="E-mail corporativo (opcional)"
                  aria-label="E-mail corporativo"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.email
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                />
                {lossFieldErrors.email && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.email}
                  </p>
                )}
              </div>

              <div className="sm:col-span-5">
                <input
                  type="text"
                  required
                  value={lossReason}
                  onChange={(e) => {
                    setLossReason(e.target.value);
                    if (lossFieldErrors.reason) {
                      setLossFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.reason;
                        return next;
                      });
                    }
                  }}
                  placeholder="Motivo ou observação da ocorrência..."
                  aria-label="Motivo da ocorrência"
                  className={`min-h-[40px] w-full rounded-xl border bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:outline-none ${
                    lossFieldErrors.reason
                      ? 'border-red-400'
                      : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                  }`}
                />
                {lossFieldErrors.reason && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    {lossFieldErrors.reason}
                  </p>
                )}
              </div>
            </div>

            {lossFieldErrors.form && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {lossFieldErrors.form}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Registrar Perda e Substituir
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Clean Return Modal */}
      {returnTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xl my-auto space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-2.5">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Confirmar Devolução
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {returnTarget.key.code} · {returnTarget.key.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={confirmReturn} noValidate className="space-y-3">
              <div className="rounded-xl border border-[var(--brand-border-soft)] bg-[var(--brand-soft)] px-3 py-2.5 text-center">
                <p className="text-[11px] font-semibold text-[var(--primary-color)]">
                  Encaixe no Claviculário
                </p>
                <p className="font-mono text-base font-bold text-[var(--text-primary)]">
                  Gabinete {returnTarget.key.cabinet} · Slot {returnTarget.key.slotFormatted}
                </p>
              </div>

              {returnTarget.key.bundleKeys && returnTarget.key.bundleKeys.length > 0 && (
                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/75 px-3 py-2.5 text-xs space-y-1.5 dark:border-indigo-800/70 dark:bg-indigo-950/35">
                  <p className="font-bold text-indigo-900 dark:text-indigo-200">
                    Conferir todas as {returnTarget.key.bundleKeys.length} chaves deste molho na argola:
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {returnTarget.key.bundleKeys.map((sub) => (
                      <span
                        key={sub}
                        className="rounded border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-900 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-100"
                      >
                        ✓ {sub}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsThirdPartyReturn(false);
                    setThirdPartyErrors({});
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    !isThirdPartyReturn
                      ? 'border-[var(--primary-color)] bg-[var(--brand-soft)] text-[var(--primary-color)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Próprio Solicitante
                </button>
                <button
                  type="button"
                  onClick={() => setIsThirdPartyReturn(true)}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    isThirdPartyReturn
                      ? 'border-[var(--primary-color)] bg-[var(--brand-soft)] text-[var(--primary-color)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Por Terceiro
                </button>
              </div>

              {isThirdPartyReturn && (
                <div className="space-y-2">
                  <div>
                    <input
                      type="text"
                      required
                      value={thirdPartyName}
                      onChange={(e) => setThirdPartyName(e.target.value)}
                      placeholder="Nome completo de quem devolveu"
                      className={`min-h-[38px] w-full rounded-lg border bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:outline-none ${
                        thirdPartyErrors.name
                          ? 'border-red-400'
                          : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                      }`}
                    />
                    {thirdPartyErrors.name && (
                      <p className="mt-0.5 text-[10px] font-medium text-red-500">
                        {thirdPartyErrors.name}
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <input
                        type="text"
                        required
                        value={thirdPartyReg}
                        onChange={(e) => setThirdPartyReg(e.target.value.toUpperCase())}
                        placeholder="Matrícula"
                        className={`min-h-[38px] w-full rounded-lg border bg-[var(--bg-app)] px-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none ${
                          thirdPartyErrors.reg
                            ? 'border-red-400'
                            : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                        }`}
                      />
                      {thirdPartyErrors.reg && (
                        <p className="mt-0.5 text-[10px] font-medium text-red-500">
                          {thirdPartyErrors.reg}
                        </p>
                      )}
                    </div>
                    <div>
                      <input
                        type="text"
                        value={thirdPartyRelation}
                        onChange={(e) => setThirdPartyRelation(e.target.value)}
                        placeholder="Setor / Vínculo"
                        className={`min-h-[38px] w-full rounded-lg border bg-[var(--bg-app)] px-3 text-xs text-[var(--text-primary)] focus:outline-none ${
                          thirdPartyErrors.relation
                            ? 'border-red-400'
                            : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                        }`}
                      />
                      {thirdPartyErrors.relation && (
                        <p className="mt-0.5 text-[10px] font-medium text-red-500">
                          {thirdPartyErrors.relation}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] px-3.5 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--primary-color)' }}
                  className="min-h-[38px] rounded-lg px-4 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                >
                  Confirmar Devolução
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Overdue Collection Drawer */}
      <OverdueChargeDrawer
        isOpen={Boolean(activeChargeDrawerData)}
        reservation={activeChargeDrawerData?.reservation ?? null}
        keyItem={activeChargeDrawerData?.keyItem ?? null}
        auditLogs={state.auditLogs}
        isSubmitting={Boolean(
          activeChargeDrawerData && chargingId === activeChargeDrawerData.reservation.id,
        )}
        onClose={() => setChargeDrawerRef(null)}
        onRegisterCharge={handleRegisterChargeFromDrawer}
      />

      <KeyQrScannerModal
        isOpen={qrScannerOpen}
        state={state}
        operatorLabel={operatorLabel}
        expectedKey={scannerExpectedKey}
        initialPin={scannerInitialPin}
        onClose={() => {
          setQrScannerOpen(false);
          setScannerExpectedKey(null);
          setScannerInitialPin('');
        }}
        onCompleted={(msg) => setFeedbackBanner({ type: 'success', text: msg })}
      />

      {/* Individual Key History & Audit Drawer */}
      <KeyHistoryDrawer
        isOpen={Boolean(historyKey)}
        keyItem={historyKey}
        state={state}
        onClose={() => setHistoryKeyId(null)}
      />

      {/* Complete Keys, Users, Operators & Movements Print / PDF Modal */}
      <OperatorReportPrintModal
        isOpen={reportModalOpen}
        state={state}
        operatorLabel={operatorLabel}
        onClose={() => setReportModalOpen(false)}
      />

      {/* Critical / Restricted Key Release Justification Modal */}
      <CriticalReleaseModal
        isOpen={Boolean(pendingCriticalRelease)}
        keyItem={pendingCriticalRelease?.key ?? null}
        reservation={pendingCriticalRelease?.reservation ?? null}
        onCancel={() => {
          setPendingCriticalRelease(null);
          window.setTimeout(() => quickInputRef.current?.focus(), 20);
        }}
        onConfirm={handleConfirmCriticalRelease}
      />

      {/* Quick Operation Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 left-3 right-3 sm:left-auto sm:bottom-5 sm:right-5 z-50 flex sm:max-w-sm items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-xl ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-[var(--bg-surface)] text-[var(--text-primary)] dark:border-emerald-800/70'
              : 'border-red-200 bg-[var(--bg-surface)] text-[var(--text-primary)] dark:border-red-800/70'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary-color)]" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-xs font-bold text-[var(--text-primary)]">{toast.title}</p>
            <p className="text-xs text-[var(--text-secondary)] leading-snug">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar notificação"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
