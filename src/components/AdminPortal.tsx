import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileUp,
  HardDriveDownload,
  ImagePlus,
  KeyRound,
  LayoutDashboard,
  Lock,
  Moon,
  Palette,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  generateOperatorPassword,
  validateCompanyName,
  validateDepartment,
  validateEmail,
  validateFullName,
  validateKeyCode,
  validateKeyForm,
  validateOperatorForm,
  validateOperatorPassword,
  validateRegistration,
  validateRfidTag,
  validateRoomName,
  type KeyFieldErrors,
  type OperatorFieldErrors,
} from '../services/fieldValidation';
import { getFloorIdentity } from '../services/floorIdentity';
import {
  DEFAULT_LGPD_RETENTION_DAYS,
  LGPD_POLICY_VERSION,
} from '../services/lgpdPolicy';
import { LgpdPolicyModal } from './LgpdPolicyModal';
import {
  buildBuildingFloors,
  buildCabinetIds,
  buildCabinetMetaList,
  DEFAULT_RESERVATION_FORM_CONFIG,
  DEFAULT_STRUCTURE_CONFIG,
  DEFAULT_TECHNICIANS,
  getCabinetBySlot,
  keyVaultEngine,
  matchesKeySearch,
  matchesTokensInText,
  normalizeBundleKeys,
  parseBundleKeysInput,
} from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import {
  buildPaletteFromHex,
  type ColorMode,
  DEFAULT_THEME_PALETTE,
  extractLogoColors,
  getDefaultColorMode,
  PRESET_PALETTES,
  setDefaultColorMode,
} from '../services/themePalette';
import type {
  AuditActionType,
  AuthorizedKeyPerson,
  CabinetId,
  FloorName,
  KeyVaultState,
  LossReplacementRecord,
  OperatorAccessRole,
  OperatorShift,
  OperatorUser,
  OperatorWorkSchedule,
  ReservationFormConfig,
  RestrictedAccessMode,
  TechnicianProfile,
  ThemePalette,
  VaultKey,
  WorkScheduleType,
} from '../types/keyVault';
import {
  addDaysToDateKey,
  buildDefaultScheduleFromLegacyShift,
  evaluateOperatorScheduleAt,
  formatScheduleSummary,
  getDayScheduleForDateKey,
  getOperatorEffectiveSchedule,
  getTodayLocalDateKey,
  SCHEDULE_TYPE_CATALOG,
} from '../services/workSchedule';
import type { DashboardPeriod } from '../services/dashboardAnalytics';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { ConfirmActionModal } from './ConfirmActionModal';
import { HelpTooltip } from './HelpTooltip';
import { KeyHistoryDrawer, resolveKeyForHistory } from './KeyHistoryDrawer';
import { KeyQrTagModal } from './KeyQrTagModal';
import { KeyStatusIcon } from './KeyStatusIcon';
import { NotificationServersPanel } from './NotificationServersPanel';
import { OperatorScheduleModal } from './OperatorScheduleModal';
import { QrLabelsPrintPanel } from './QrLabelsPrintPanel';
import { TablePagination, type PageSizeOption } from './TablePagination';
import { TabBar } from './TabBar';
import { WorkScheduleEditor } from './WorkScheduleEditor';
import { downloadKeysExcelTemplate, type ImportableKeyRow, parseExcelOrCsvKeysFile } from '../services/excelKeys';
import {
  downloadOperatorsExcelTemplate,
  type ImportableOperatorRow,
  parseExcelOrCsvOperatorsFile,
} from '../services/excelOperators';
import {
  downloadTechniciansExcelTemplate,
  type ImportableTechnicianRow,
  parseExcelOrCsvTechniciansFile,
} from '../services/excelTechnicians';
import { syncOperatorsWithServer } from '../services/notificationClient';

interface AdminPortalProps {
  state: KeyVaultState;
  adminLabel: string;
  onOpenWallQr?: () => void;
  colorMode?: ColorMode;
  onChangeColorMode?: (mode: ColorMode) => void;
  requestedSubTab?: { subTab?: string; nonce: number } | null;
}

type AdminSection =
  | 'operators'
  | 'keys'
  | 'qr-labels'
  | 'losses'
  | 'audit'
  | 'servers'
  | 'data-backup'
  | 'lgpd'
  | 'settings';

function resizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('O arquivo excede o limite de 2 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.onload = () => {
      const result = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const maxW = 480;
        const maxH = 160;
        const w0 = img.naturalWidth || img.width || maxW;
        const h0 = img.naturalHeight || img.height || maxH;
        const scale = Math.min(1, maxW / w0, maxH / h0);
        const w = Math.max(1, Math.round(w0 * scale));
        const h = Math.max(1, Math.round(h0 * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Não foi possível rasterizar a imagem.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  state,
  adminLabel,
  onOpenWallQr,
  colorMode,
  onChangeColorMode,
  requestedSubTab,
}) => {
  const [section, setSection] = useState<AdminSection>('operators');

  useEffect(() => {
    if (!requestedSubTab?.subTab) return;
    const validSections: AdminSection[] = [
      'operators',
      'keys',
      'qr-labels',
      'losses',
      'audit',
      'servers',
      'data-backup',
      'lgpd',
      'settings',
    ];
    if (validSections.includes(requestedSubTab.subTab as AdminSection)) {
      setSection(requestedSubTab.subTab as AdminSection);
    }
  }, [requestedSubTab]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const activePalette = state.themePalette ?? DEFAULT_THEME_PALETTE;
  const [customHex, setCustomHex] = useState<string>(activePalette.primary);
  const [defaultThemeMode, setDefaultThemeMode] = useState<ColorMode>(() => getDefaultColorMode());
  const [companyNameInput, setCompanyNameInput] = useState<string>(state.companyName ?? '');
  const [showCompanyNameInput, setShowCompanyNameInput] = useState<boolean>(
    state.showCompanyName ?? false,
  );

  useEffect(() => {
    setCustomHex(activePalette.primary);
  }, [activePalette.primary]);

  useEffect(() => {
    setCompanyNameInput(state.companyName ?? '');
    setShowCompanyNameInput(state.showCompanyName ?? false);
  }, [state.companyName, state.showCompanyName]);

  useEffect(() => {
    if (state.companyLogo && (!state.logoExtractedColors || state.logoExtractedColors.length === 0)) {
      let cancelled = false;
      extractLogoColors(state.companyLogo).then((colors) => {
        if (!cancelled && colors.length > 0) {
          keyVaultEngine.updateLogoExtractedColors(colors);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [state.companyLogo, state.logoExtractedColors]);

  // Tolerance state in days, hours, and minutes
  const totalMins = state.overdueToleranceMinutes ?? 15;
  const [toleranceDays, setToleranceDays] = useState<string>(
    String(Math.floor(totalMins / 1440)),
  );
  const [toleranceHours, setToleranceHours] = useState<string>(
    String(Math.floor((totalMins % 1440) / 60)),
  );
  const [toleranceMins, setToleranceMins] = useState<string>(
    String(totalMins % 60),
  );

  // Operator CRUD & Work Schedules state
  const [operatorsViewMode, setOperatorsViewMode] = useState<'team' | 'schedules' | 'technicians'>('team');
  const [techModalOpen, setTechModalOpen] = useState(false);
  const [editingTechId, setEditingTechId] = useState<string | null>(null);
  const [techFormError, setTechFormError] = useState<string | null>(null);
  const [techForm, setTechForm] = useState<{
    fullName: string;
    registration: string;
    roleTitle: string;
    active: boolean;
  }>({
    fullName: '',
    registration: '',
    roleTitle: '',
    active: true,
  });
  const [scheduleTypeFilter, setScheduleTypeFilter] = useState<WorkScheduleType | 'todas'>('todas');
  const [scheduleWindowStart, setScheduleWindowStart] = useState<string>(() => getTodayLocalDateKey());
  const [scheduleModalOperator, setScheduleModalOperator] = useState<OperatorUser | null>(null);
  const [bulkSelectedOperatorIds, setBulkSelectedOperatorIds] = useState<string[]>([]);
  const [bulkScheduleModalOpen, setBulkScheduleModalOpen] = useState(false);

  const [opModalOpen, setOpModalOpen] = useState(false);
  const [opFormError, setOpFormError] = useState<string | null>(null);
  const [opFieldErrors, setOpFieldErrors] = useState<OperatorFieldErrors>({});
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [editingOpId, setEditingOpId] = useState<string | null>(null);
  const [opForm, setOpForm] = useState<{
    fullName: string;
    registration: string;
    email: string;
    shift: OperatorShift;
    workSchedule: OperatorWorkSchedule;
    role: OperatorAccessRole;
    roleTitle: string;
    pin: string;
    active: boolean;
  }>({
    fullName: '',
    registration: '',
    email: '',
    shift: '5x2 · Seg–Sex · 08:00–17:24',
    workSchedule: buildDefaultScheduleFromLegacyShift('Manhã (06h-14h)'),
    role: 'Operador',
    roleTitle: '',
    pin: '',
    active: true,
  });

  // Structure configuration state (Edifício Sede + Edifício Garagem & Praça + Cabinets)
  const structureConfig = state.structureConfig ?? DEFAULT_STRUCTURE_CONFIG;
  const { sedeFloors, garageFloors, allFloors: floors } = useMemo(
    () => buildBuildingFloors(structureConfig),
    [structureConfig],
  );
  const cabinetIds = useMemo(
    () => buildCabinetIds(structureConfig.cabinetCount),
    [structureConfig.cabinetCount],
  );

  const [structFloorCount, setStructFloorCount] = useState<string>(String(structureConfig.floorCount));
  const [structIncludeGround, setStructIncludeGround] = useState<boolean>(
    structureConfig.includeGroundFloor,
  );
  const [structGarageEnabled, setStructGarageEnabled] = useState<boolean>(
    structureConfig.garageEnabled ?? true,
  );
  const [structGarageFloorCount, setStructGarageFloorCount] = useState<string>(
    String(structureConfig.garageFloorCount ?? 6),
  );
  const [structGarageTopPlaza, setStructGarageTopPlaza] = useState<boolean>(
    structureConfig.garageTopIsPlaza ?? true,
  );
  const [structGaragePlazaLabel, setStructGaragePlazaLabel] = useState<string>(
    structureConfig.garagePlazaLabel ?? 'Praça',
  );
  const [structCabinetCount, setStructCabinetCount] = useState<string>(
    String(structureConfig.cabinetCount),
  );
  const [structSlotsPerCab, setStructSlotsPerCab] = useState<string>(
    String(structureConfig.slotsPerCabinet),
  );
  const [structCabinetSlots, setStructCabinetSlots] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    if (structureConfig.cabinetSlots) {
      Object.entries(structureConfig.cabinetSlots).forEach(([k, v]) => {
        out[k] = String(v);
      });
    }
    return out;
  });

  useEffect(() => {
    setStructFloorCount(String(structureConfig.floorCount));
    setStructIncludeGround(structureConfig.includeGroundFloor);
    setStructGarageEnabled(structureConfig.garageEnabled ?? true);
    setStructGarageFloorCount(String(structureConfig.garageFloorCount ?? 6));
    setStructGarageTopPlaza(structureConfig.garageTopIsPlaza ?? true);
    setStructGaragePlazaLabel(structureConfig.garagePlazaLabel ?? 'Praça');
    setStructCabinetCount(String(structureConfig.cabinetCount));
    setStructSlotsPerCab(String(structureConfig.slotsPerCabinet));
    const nextCabSlots: Record<string, string> = {};
    if (structureConfig.cabinetSlots) {
      Object.entries(structureConfig.cabinetSlots).forEach(([k, v]) => {
        nextCabSlots[k] = String(v);
      });
    }
    setStructCabinetSlots(nextCabSlots);
  }, [
    structureConfig.floorCount,
    structureConfig.includeGroundFloor,
    structureConfig.garageEnabled,
    structureConfig.garageFloorCount,
    structureConfig.garageTopIsPlaza,
    structureConfig.garagePlazaLabel,
    structureConfig.cabinetCount,
    structureConfig.slotsPerCabinet,
    structureConfig.cabinetSlots,
  ]);

  const previewStructure = useMemo(
    () =>
      buildBuildingFloors({
        floorCount: parseInt(structFloorCount || '1', 10) || 1,
        includeGroundFloor: structIncludeGround,
        garageEnabled: structGarageEnabled,
        garageFloorCount: parseInt(structGarageFloorCount || '1', 10) || 1,
        garageTopIsPlaza: structGarageTopPlaza,
        garagePlazaLabel: structGaragePlazaLabel,
        cabinetCount: parseInt(structCabinetCount || '1', 10) || 1,
        slotsPerCabinet: parseInt(structSlotsPerCab || '100', 10) || 100,
      }),
    [
      structFloorCount,
      structIncludeGround,
      structGarageEnabled,
      structGarageFloorCount,
      structGarageTopPlaza,
      structGaragePlazaLabel,
      structCabinetCount,
      structSlotsPerCab,
    ],
  );
  const previewCabinetIds = useMemo(
    () => buildCabinetIds(parseInt(structCabinetCount || '1', 10) || 1),
    [structCabinetCount],
  );

  // Add / Edit Key modal & QR tag modal state
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [keyFormError, setKeyFormError] = useState<string | null>(null);
  const [keyFieldErrors, setKeyFieldErrors] = useState<KeyFieldErrors>({});
  const [qrModalKeys, setQrModalKeys] = useState<VaultKey[] | null>(null);
  const [keySearch, setKeySearch] = useState('');
  const debouncedKeySearch = useDebouncedValue(keySearch, 180);
  const [keyPage, setKeyPage] = useState(1);
  const [keyPageSize, setKeyPageSize] = useState<PageSizeOption>(15);
  const [keyStatusFilter, setKeyStatusFilter] = useState<
    'all' | 'available' | 'in-use' | 'overdue'
  >('all');
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const spreadsheetImportInputRef = useRef<HTMLInputElement | null>(null);
  const [batchImportReport, setBatchImportReport] = useState<{
    ok: boolean;
    sourceLabel: 'Excel' | 'CSV';
    message: string;
    addedCount: number;
    skippedDuplicates: string[];
    errors: string[];
  } | null>(null);
  const [pendingImportReview, setPendingImportReview] = useState<{
    sourceLabel: 'Excel' | 'CSV';
    allRows: ImportableKeyRow[];
    validCount: number;
    skippedDuplicatesCount: number;
    blockingErrors: string[];
    warningRows: {
      rowNumber: number;
      code: string;
      name: string;
      sector: string;
      reasons: string[];
    }[];
  } | null>(null);
  const operatorSpreadsheetInputRef = useRef<HTMLInputElement | null>(null);
  const [operatorBatchReport, setOperatorBatchReport] = useState<{
    ok: boolean;
    sourceLabel: 'Excel' | 'CSV';
    message: string;
    addedCount: number;
    skippedDuplicates: string[];
    errors: string[];
  } | null>(null);
  const [pendingOperatorImportReview, setPendingOperatorImportReview] = useState<{
    sourceLabel: 'Excel' | 'CSV';
    allRows: ImportableOperatorRow[];
    validCount: number;
    skippedDuplicatesCount: number;
    warningRows: {
      rowNumber: number;
      fullName: string;
      registration: string;
      roleTitle: string;
      email: string;
      pin: string;
      reasons: string[];
    }[];
  } | null>(null);
  const techSpreadsheetInputRef = useRef<HTMLInputElement | null>(null);
  const [techBatchReport, setTechBatchReport] = useState<{
    ok: boolean;
    sourceLabel: 'Excel' | 'CSV';
    message: string;
    addedCount: number;
    skippedDuplicates: string[];
    errors: string[];
  } | null>(null);
  const [pendingTechImportReview, setPendingTechImportReview] = useState<{
    sourceLabel: 'Excel' | 'CSV';
    allRows: ImportableTechnicianRow[];
    validCount: number;
    skippedDuplicatesCount: number;
    warningRows: {
      rowNumber: number;
      fullName: string;
      registration: string;
      roleTitle: string;
      reasons: string[];
    }[];
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'delete-key'; key: VaultKey }
    | { kind: 'delete-all-keys' }
    | { kind: 'delete-operator'; operator: OperatorUser }
    | { kind: 'delete-technician'; tech: TechnicianProfile }
    | { kind: 'delete-loss'; loss: LossReplacementRecord }
    | { kind: 'lgpd-anonymize-expired' }
    | { kind: 'lgpd-anonymize-subject'; query: string }
    | { kind: 'clear-movement-history' }
    | { kind: 'remove-logo' }
    | null
  >(null);
  const [lgpdRetentionInput, setLgpdRetentionInput] = useState<string>(
    String(state.lgpdSettings?.retentionDays ?? DEFAULT_LGPD_RETENTION_DAYS),
  );
  const [dsarQuery, setDsarQuery] = useState('');
  const [lgpdModalOpen, setLgpdModalOpen] = useState(false);

  useEffect(() => {
    if (typeof state.lgpdSettings?.retentionDays === 'number') {
      setLgpdRetentionInput(String(state.lgpdSettings.retentionDays));
    }
  }, [state.lgpdSettings?.retentionDays]);
  const [editingLoss, setEditingLoss] = useState<LossReplacementRecord | null>(null);
  const [lossEditError, setLossEditError] = useState<string | null>(null);
  const [lossEditForm, setLossEditForm] = useState<{
    responsibleFullName: string;
    responsibleRegistration: string;
    responsiblePhone: string;
    reason: string;
    newRfidTag: string;
    recordedAt: string;
  }>({
    responsibleFullName: '',
    responsibleRegistration: '',
    responsiblePhone: '',
    reason: '',
    newRfidTag: '',
    recordedAt: '',
  });
  const [newKeyForm, setNewKeyForm] = useState<{
    code: string;
    rfidTag: string;
    slot: number;
    cabinet: CabinetId;
    name: string;
    floor: FloorName;
    sector: string;
    isCritical: boolean;
    restrictedAccessMode: RestrictedAccessMode;
    authorizedPeople: AuthorizedKeyPerson[];
    hasSpareKey: boolean;
    spareVaultLocation: string;
    bundleKeys: string[];
  }>({
    code: `CH-${state.keys.length + 1}`,
    rfidTag: `RF-${(0x884000 + (state.keys.length + 1) * 37).toString(16).toUpperCase()}`,
    slot: state.keys.length + 1,
    cabinet: getCabinetBySlot(state.keys.length + 1, structureConfig),
    name: '',
    floor: floors[0] ?? 'Térreo',
    sector: '',
    isCritical: false,
    restrictedAccessMode: 'all',
    authorizedPeople: [],
    hasSpareKey: false,
    spareVaultLocation: 'Cofre',
    bundleKeys: [],
  });
  const [authPersonDraft, setAuthPersonDraft] = useState<{
    fullName: string;
    registration: string;
    roleTitle: string;
  }>({ fullName: '', registration: '', roleTitle: '' });
  const [bundleDraft, setBundleDraft] = useState('');

  // Audit filters & Key History Drawer
  const [auditSearch, setAuditSearch] = useState('');
  const debouncedAuditSearch = useDebouncedValue(auditSearch, 180);
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState<PageSizeOption>(15);
  const [auditActionFilter, setAuditActionFilter] = useState<AuditActionType | 'TODAS'>('TODAS');
  const [auditPeriod, setAuditPeriod] = useState<DashboardPeriod>('all');
  const [historyKeyId, setHistoryKeyId] = useState<string | null>(null);

  const historyKey = useMemo(
    () => (historyKeyId ? state.keys.find((k) => k.id === historyKeyId) ?? null : null),
    [historyKeyId, state.keys],
  );

  const openHistoryByCode = (code: string) => {
    const found = resolveKeyForHistory(state.keys, state.lossHistory, code);
    if (found) setHistoryKeyId(found.id);
  };

  const stats = useMemo(() => {
    const total = state.keys.length;
    const available = state.keys.filter((k) => k.status === 'Disponível').length;
    const inUse = state.keys.filter((k) => k.status === 'Em Uso').length;
    const overdue = state.keys.filter((k) => k.status === 'Atrasada').length;
    const replaced = state.lossHistory.length;
    return { total, available, inUse, overdue, replaced };
  }, [state.keys, state.lossHistory]);

  const filteredKeys = useMemo(() => {
    return state.keys.filter((k) => {
      if (keyStatusFilter === 'available' && k.status !== 'Disponível') return false;
      if (keyStatusFilter === 'in-use' && k.status !== 'Em Uso') return false;
      if (keyStatusFilter === 'overdue' && k.status !== 'Atrasada') return false;
      return matchesKeySearch(k, debouncedKeySearch);
    });
  }, [state.keys, debouncedKeySearch, keyStatusFilter]);

  useEffect(() => {
    setKeyPage(1);
  }, [debouncedKeySearch, keyStatusFilter, keyPageSize]);

  const safeKeyPage = Math.min(keyPage, Math.max(1, Math.ceil(filteredKeys.length / keyPageSize)));
  const paginatedKeys = useMemo(() => {
    const start = (safeKeyPage - 1) * keyPageSize;
    return filteredKeys.slice(start, start + keyPageSize);
  }, [filteredKeys, safeKeyPage, keyPageSize]);

  const filteredAudit = useMemo(() => {
    const nowMs = Date.now();
    let startMs = 0;
    if (auditPeriod === 'today') {
      const d = new Date(nowMs);
      d.setHours(0, 0, 0, 0);
      startMs = d.getTime();
    } else if (auditPeriod === '24h') {
      startMs = nowMs - 24 * 60 * 60_000;
    } else if (auditPeriod === '7d') {
      startMs = nowMs - 7 * 24 * 60 * 60_000;
    }

    return state.auditLogs.filter((log) => {
      if (new Date(log.timestamp).getTime() < startMs) return false;
      if (auditActionFilter !== 'TODAS' && log.action !== auditActionFilter) return false;
      if (!debouncedAuditSearch.trim()) return true;
      const text = `${log.keyCode} ${log.actorName} ${log.requesterName} ${log.details}`;
      return matchesTokensInText(text, debouncedAuditSearch);
    });
  }, [state.auditLogs, debouncedAuditSearch, auditActionFilter, auditPeriod]);

  useEffect(() => {
    setAuditPage(1);
  }, [debouncedAuditSearch, auditActionFilter, auditPeriod, auditPageSize]);

  const safeAuditPage = Math.min(
    auditPage,
    Math.max(1, Math.ceil(filteredAudit.length / auditPageSize)),
  );
  const paginatedAudit = useMemo(() => {
    const start = (safeAuditPage - 1) * auditPageSize;
    return filteredAudit.slice(start, start + auditPageSize);
  }, [filteredAudit, safeAuditPage, auditPageSize]);

  const handleSaveTolerance = (e: React.FormEvent) => {
    e.preventDefault();
    const d = Math.max(0, parseInt(toleranceDays || '0', 10));
    const h = Math.max(0, parseInt(toleranceHours || '0', 10));
    const m = Math.max(0, parseInt(toleranceMins || '0', 10));

    const computedMinutes = d * 1440 + h * 60 + m;
    const res = keyVaultEngine.updateOverdueTolerance(computedMinutes, adminLabel);
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
      keyVaultEngine.syncOverdueStatuses();
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const requireQrForMovement = state.requireQrCodeForMovement ?? true;
  const operatorCanAccessDashboard = state.operatorCanAccessDashboard ?? false;
  const operatorCanAccessRequester = state.operatorCanAccessRequester ?? false;

  const handleToggleQrRequirement = (nextRequired: boolean) => {
    const res = keyVaultEngine.updateQrRequirement(nextRequired, adminLabel);
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
    }
  };

  const handleUpdateOperatorPortalVisibility = (next: {
    showDashboard: boolean;
    showRequester: boolean;
  }) => {
    const res = keyVaultEngine.updateOperatorPortalVisibility(next, adminLabel);
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', text: 'Selecione um arquivo de imagem (PNG, JPG, SVG ou WebP).' });
      return;
    }

    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      const extracted = await extractLogoColors(dataUrl);
      const res = keyVaultEngine.updateCompanyLogo(dataUrl, adminLabel, extracted);
      if (res.ok) {
        soundAlert.playSuccessChime();
        setFeedback({
          type: 'success',
          text:
            extracted.length > 0
              ? 'Logotipo salvo e paleta da marca extraída! Você pode aplicá-la abaixo.'
              : res.message,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível processar a imagem selecionada.',
      });
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const executeRemoveLogo = () => {
    const res = keyVaultEngine.updateCompanyLogo(null, adminLabel, []);
    soundAlert.playSuccessChime();
    setFeedback({ type: 'success', text: res.message });
    setPendingConfirm(null);
  };

  const handleSaveCompanyIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    if (showCompanyNameInput && !companyNameInput.trim()) {
      setFeedback({
        type: 'error',
        text: 'Informe o nome da empresa para ativar a exibição.',
      });
      return;
    }
    if (companyNameInput.trim()) {
      const companyCheck = validateCompanyName(companyNameInput);
      if (!companyCheck.valid) {
        setFeedback({ type: 'error', text: companyCheck.message });
        return;
      }
    }
    const res = keyVaultEngine.updateCompanyIdentity(
      {
        companyName: companyNameInput,
        showCompanyName: showCompanyNameInput,
      },
      adminLabel,
    );
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const handleApplyPalette = (palette: ThemePalette) => {
    const res = keyVaultEngine.updateThemePalette(palette, adminLabel);
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
    }
  };

  const handleApplyLogoColor = (hex: string, index = 0) => {
    const palette = buildPaletteFromHex(
      hex,
      index === 0 ? 'Paleta do Logotipo' : `Cor do Logotipo ${index + 1}`,
      'logo',
    );
    handleApplyPalette(palette);
  };

  const handleApplyCustomColor = (e: React.FormEvent) => {
    e.preventDefault();
    const palette = buildPaletteFromHex(customHex, `Personalizada (${customHex.toUpperCase()})`, 'custom');
    handleApplyPalette(palette);
  };

  const handleSelectDefaultTheme = (mode: ColorMode) => {
    setDefaultThemeMode(mode);
    setDefaultColorMode(mode);
    onChangeColorMode?.(mode);
    soundAlert.playSuccessChime();
    setFeedback({
      type: 'success',
      text: `Tema padrão definido para Modo ${mode === 'dark' ? 'Escuro' : 'Claro'} e salvo no navegador.`,
    });
  };

  const handleSaveStructure = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultSlots = Math.max(1, Math.min(500, parseInt(structSlotsPerCab || '100', 10) || 100));
    const cabCount = Math.max(1, Math.min(10, parseInt(structCabinetCount || '1', 10) || 1));
    const cabIds = buildCabinetIds(cabCount);
    const customCabSlots: Record<string, number> = {};
    for (const id of cabIds) {
      const raw = structCabinetSlots[id];
      if (raw !== undefined && raw.trim() !== '') {
        const parsed = parseInt(raw, 10);
        if (!Number.isNaN(parsed) && parsed > 0) {
          customCabSlots[id] = Math.max(1, Math.min(500, parsed));
        }
      }
    }

    const res = keyVaultEngine.updateStructureConfig(
      {
        floorCount: parseInt(structFloorCount || '1', 10) || 1,
        includeGroundFloor: structIncludeGround,
        garageEnabled: structGarageEnabled,
        garageFloorCount: parseInt(structGarageFloorCount || '1', 10) || 1,
        garageTopIsPlaza: structGarageTopPlaza,
        garagePlazaLabel: structGaragePlazaLabel,
        cabinetCount: cabCount,
        slotsPerCabinet: defaultSlots,
        cabinetSlots: Object.keys(customCabSlots).length > 0 ? customCabSlots : undefined,
      },
      adminLabel,
    );
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const validateOpSingleField = (
    field: keyof OperatorFieldErrors,
    value: string,
  ) => {
    if (!value.trim()) return;
    const check =
      field === 'fullName'
        ? validateFullName(value)
        : field === 'registration'
          ? validateRegistration(value)
          : field === 'pin'
            ? validateOperatorPassword(value)
            : validateEmail(value);
    setOpFieldErrors((prev) => {
      const next = { ...prev };
      if (check.valid) delete next[field];
      else next[field] = check.message;
      return next;
    });
  };

  const openCreateOperator = () => {
    const defaultSchedule: OperatorWorkSchedule = {
      type: '5x2',
      presetLabel: '5x2 Comercial',
      startTime: '08:00',
      endTime: '17:24',
      breakStartTime: '12:00',
      breakEndTime: '13:00',
      weeklyDays: [1, 2, 3, 4, 5],
      toleranceBeforeMinutes: 15,
      toleranceAfterMinutes: 15,
      restrictAccessOutsideSchedule: false,
    };
    setEditingOpId(null);
    setOpFormError(null);
    setOpFieldErrors({});
    setOpForm({
      fullName: '',
      registration: '',
      email: '',
      shift: formatScheduleSummary(defaultSchedule),
      workSchedule: defaultSchedule,
      role: 'Operador',
      roleTitle: '',
      pin: generateOperatorPassword(),
      active: true,
    });
    setOpModalOpen(true);
  };

  const openEditOperator = (op: OperatorUser) => {
    const effective = getOperatorEffectiveSchedule(op);
    setEditingOpId(op.id);
    setOpFormError(null);
    setOpFieldErrors({});
    setOpForm({
      fullName: op.fullName,
      registration: op.registration,
      email: op.email,
      shift: formatScheduleSummary(effective, op.shift),
      workSchedule: effective,
      role: op.role,
      roleTitle: op.roleTitle ?? '',
      pin: op.pin,
      active: op.active,
    });
    setOpModalOpen(true);
  };

  const handleSaveOperator = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateOperatorForm(opForm);
    if (!validation.valid) {
      setOpFieldErrors(validation.errors);
      setOpFormError(validation.firstError ?? 'Corrija os campos destacados antes de salvar.');
      return;
    }
    setOpFieldErrors({});
    const derivedShift = formatScheduleSummary(opForm.workSchedule, opForm.shift);
    const res = keyVaultEngine.upsertOperator(
      { ...opForm, shift: derivedShift, id: editingOpId ?? undefined },
      adminLabel,
    );
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
      setOpFormError(null);
      setOpModalOpen(false);
      syncOperatorsWithServer(keyVaultEngine.getState().operators);
    } else {
      setOpFormError(res.message);
    }
  };

  const executeDeleteOperator = (op: OperatorUser) => {
    const res = keyVaultEngine.deleteOperator(op.id, adminLabel);
    if (res.ok) {
      soundAlert.playSuccessChime();
      setBulkSelectedOperatorIds((prev) => prev.filter((id) => id !== op.id));
      syncOperatorsWithServer(keyVaultEngine.getState().operators);
    }
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    setPendingConfirm(null);
  };

  const schedulePlannerDays = useMemo(() => {
    return Array.from({ length: 14 }, (_, idx) => {
      const dateKey = addDaysToDateKey(scheduleWindowStart, idx);
      const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
      const dt = new Date(y, m - 1, d);
      return {
        dateKey,
        weekdayShort: dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
        dayLabel: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
        isWeekend: dt.getDay() === 0 || dt.getDay() === 6,
        isToday: dateKey === getTodayLocalDateKey(),
      };
    });
  }, [scheduleWindowStart]);

  const filteredScheduleOperators = useMemo(() => {
    return state.operators.filter((op) => {
      if (scheduleTypeFilter === 'todas') return true;
      const ws = getOperatorEffectiveSchedule(op);
      return ws.type === scheduleTypeFilter;
    });
  }, [state.operators, scheduleTypeFilter]);

  const selectedBulkOperators = useMemo(
    () => state.operators.filter((op) => bulkSelectedOperatorIds.includes(op.id)),
    [state.operators, bulkSelectedOperatorIds],
  );

  const validateKeySingleField = (
    field: keyof KeyFieldErrors,
    value: string,
  ) => {
    if (!value.trim()) return;
    const check =
      field === 'code'
        ? validateKeyCode(value)
        : field === 'rfidTag'
          ? validateRfidTag(value)
          : field === 'name'
            ? validateRoomName(value)
            : validateDepartment(value);
    setKeyFieldErrors((prev) => {
      const next = { ...prev };
      if (check.valid) delete next[field];
      else next[field] = check.message;
      return next;
    });
  };

  const findFirstFreeSlot = (preferredCabinet?: CabinetId): number => {
    const occupied = new Set(state.keys.map((k) => k.slot));
    const cabinetMeta = buildCabinetMetaList(structureConfig, []);
    const totalCap = cabinetMeta.reduce((max, c) => Math.max(max, c.endSlot), 0);
    if (preferredCabinet) {
      const targetMeta = cabinetMeta.find((c) => c.id === preferredCabinet);
      if (targetMeta) {
        for (let s = targetMeta.startSlot; s <= targetMeta.endSlot; s++) {
          if (!occupied.has(s)) return s;
        }
      }
    }
    for (let s = 1; s <= totalCap; s++) {
      if (!occupied.has(s)) return s;
    }
    return state.keys.reduce((max, k) => Math.max(max, k.slot), 0) + 1;
  };

  const openCreateKeyModal = () => {
    const nextSlot = findFirstFreeSlot();
    setEditingKeyId(null);
    setKeyFormError(null);
    setKeyFieldErrors({});
    setNewKeyForm({
      code: `CH-${nextSlot}`,
      rfidTag: `RF-${(0x884000 + nextSlot * 37).toString(16).toUpperCase()}`,
      slot: nextSlot,
      cabinet: getCabinetBySlot(nextSlot, structureConfig),
      name: '',
      floor: floors[Math.min(1, floors.length - 1)] ?? 'Térreo',
      sector: '',
      isCritical: false,
      restrictedAccessMode: 'all',
      authorizedPeople: [],
      hasSpareKey: false,
      spareVaultLocation: 'Cofre',
      bundleKeys: [],
    });
    setAuthPersonDraft({ fullName: '', registration: '', roleTitle: '' });
    setBundleDraft('');
    setKeyModalOpen(true);
  };

  const openEditKeyModal = (key: VaultKey) => {
    setEditingKeyId(key.id);
    setKeyFormError(null);
    setKeyFieldErrors({});
    setNewKeyForm({
      code: key.code,
      rfidTag: key.rfidTag,
      slot: key.slot,
      cabinet: key.cabinet,
      name: key.name,
      floor: key.floor,
      sector: key.sector,
      isCritical: Boolean(key.isCritical),
      restrictedAccessMode: key.restrictedAccessMode ?? 'all',
      authorizedPeople: key.authorizedPeople ? [...key.authorizedPeople] : [],
      hasSpareKey: Boolean(key.hasSpareKey),
      spareVaultLocation: key.spareVaultLocation ?? 'Cofre',
      bundleKeys: key.bundleKeys ? [...key.bundleKeys] : [],
    });
    setAuthPersonDraft({ fullName: '', registration: '', roleTitle: '' });
    setBundleDraft('');
    setKeyModalOpen(true);
  };

  const handleAddBundleItems = () => {
    const parsed = parseBundleKeysInput(bundleDraft);
    if (!parsed || parsed.length === 0) return;
    const merged = normalizeBundleKeys([...newKeyForm.bundleKeys, ...parsed]) ?? [];
    setNewKeyForm((prev) => ({ ...prev, bundleKeys: merged }));
    setBundleDraft('');
  };

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateKeyForm({
      ...newKeyForm,
      requireSlot: !editingKeyId,
    });
    if (!validation.valid) {
      setKeyFieldErrors(validation.errors);
      setKeyFormError(validation.firstError ?? 'Corrija os campos inválidos antes de salvar.');
      return;
    }
    setKeyFieldErrors({});

    const pendingBundle = parseBundleKeysInput(bundleDraft) ?? [];
    const finalBundleKeys =
      normalizeBundleKeys([...newKeyForm.bundleKeys, ...pendingBundle]) ?? [];

    const res = editingKeyId
      ? keyVaultEngine.updateKey(
          {
            id: editingKeyId,
            code: newKeyForm.code,
            rfidTag: newKeyForm.rfidTag,
            name: newKeyForm.name,
            floor: newKeyForm.floor,
            sector: newKeyForm.sector,
            isCritical: newKeyForm.isCritical,
            restrictedAccessMode: newKeyForm.restrictedAccessMode,
            authorizedPeople: newKeyForm.authorizedPeople,
            hasSpareKey: newKeyForm.hasSpareKey,
            spareVaultLocation: newKeyForm.spareVaultLocation,
            bundleKeys: finalBundleKeys,
          },
          adminLabel,
        )
      : keyVaultEngine.addKey({ ...newKeyForm, bundleKeys: finalBundleKeys }, adminLabel);

    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
      setKeyFormError(null);
      setBundleDraft('');
      setKeyModalOpen(false);
    } else {
      setKeyFormError(res.message);
    }
  };

  const executeDeleteKey = (keyId: string) => {
    const res = keyVaultEngine.deleteKey(keyId, adminLabel);
    if (res.ok) soundAlert.playSuccessChime();
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    setPendingConfirm(null);
  };

  const toLocalDateTimeInput = (isoString: string): string => {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openEditLossModal = (item: LossReplacementRecord) => {
    setEditingLoss(item);
    setLossEditError(null);
    setLossEditForm({
      responsibleFullName: item.responsiblePerson.fullName,
      responsibleRegistration: item.responsiblePerson.registration,
      responsiblePhone: item.responsiblePerson.phone ?? '',
      reason: item.reason,
      newRfidTag: item.newRfidTag,
      recordedAt: toLocalDateTimeInput(item.recordedAt),
    });
  };

  const handleSaveLossEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLoss) return;
    const res = keyVaultEngine.updateLossRecord({
      lossId: editingLoss.id,
      responsibleFullName: lossEditForm.responsibleFullName,
      responsibleRegistration: lossEditForm.responsibleRegistration,
      responsiblePhone: lossEditForm.responsiblePhone,
      reason: lossEditForm.reason,
      newRfidTag: lossEditForm.newRfidTag,
      recordedAt: lossEditForm.recordedAt,
      adminName: adminLabel,
    });
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
      setEditingLoss(null);
      setLossEditError(null);
    } else {
      setLossEditError(res.message);
    }
  };

  const executeDeleteLoss = (lossId: string) => {
    const res = keyVaultEngine.deleteLossRecord(lossId, adminLabel);
    if (res.ok) soundAlert.playSuccessChime();
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    setPendingConfirm(null);
  };

  const executeDeleteAllKeys = () => {
    const res = keyVaultEngine.deleteAllKeys(adminLabel);
    if (res.ok) {
      soundAlert.playSuccessChime();
      setKeyPage(1);
    }
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    setPendingConfirm(null);
  };

  const handleExportCsv = () => {
    const { csvContent, rowCount } = keyVaultEngine.exportFilteredReportCsv({
      period: auditPeriod,
      actionFilter: auditActionFilter,
      searchQuery: auditSearch,
      isAdmin: true,
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `auditoria-claviculario-${auditPeriod}-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    soundAlert.playSuccessChime();
    setFeedback({
      type: 'success',
      text: `Relatório CSV exportado com ${rowCount} registro(s).`,
    });
  };

  const handleExportBackupJson = () => {
    const json = keyVaultEngine.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `clavitech-backup-${new Date().toISOString().slice(0, 10)}.json`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    soundAlert.playSuccessChime();
    setFeedback({ type: 'success', text: 'Backup completo (.json) exportado com sucesso.' });
  };

  const handleImportBackupJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = keyVaultEngine.importBackupJson(text, adminLabel);
      if (res.ok) {
        soundAlert.playSuccessChime();
        setFeedback({ type: 'success', text: res.message });
      } else {
        setFeedback({ type: 'error', text: res.message });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Não foi possível ler o arquivo selecionado.' });
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  const handleResetDemoKeys = () => {
    keyVaultEngine.resetDemoData();
    soundAlert.playSuccessChime();
    setFeedback({
      type: 'success',
      text: 'Chaves de exemplo restauradas com sucesso no claviculário.',
    });
  };

  const handleDownloadExcelTemplate = () => {
    try {
      downloadKeysExcelTemplate(floors, cabinetIds);
      soundAlert.playSuccessChime();
      setFeedback({
        type: 'success',
        text: 'Modelo Excel (.xlsx) baixado com as colunas Código, Sala, Andar, Setor, Crítica e colunas opcionais de Gabinete/Slot.',
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível gerar o arquivo modelo Excel.',
      });
    }
  };

  const handleDownloadCsvTemplate = () => {
    const csv = keyVaultEngine.getKeysCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'clavitech-modelo-chaves.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    soundAlert.playSuccessChime();
    setFeedback({
      type: 'success',
      text: 'Modelo CSV baixado com as colunas Código, Sala, Andar, Setor e Crítica.',
    });
  };

  const finalizeSpreadsheetImport = (
    rows: ImportableKeyRow[],
    sourceLabel: 'Excel' | 'CSV',
    allowValidationWarnings: boolean,
  ) => {
    const res = keyVaultEngine.importKeysFromRows(rows, adminLabel, sourceLabel, {
      allowValidationWarnings,
    });
    setBatchImportReport({
      ...res,
      sourceLabel,
    });
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const handleImportKeysSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseExcelOrCsvKeysFile(file);
      if (!parsed.ok) {
        const msg = parsed.error ?? 'Não foi possível interpretar a planilha selecionada.';
        setBatchImportReport({
          ok: false,
          sourceLabel: parsed.formatLabel,
          message: msg,
          addedCount: 0,
          skippedDuplicates: [],
          errors: [msg],
        });
        setFeedback({ type: 'error', text: msg });
        return;
      }

      const preview = keyVaultEngine.previewImportKeysFromRows(parsed.rows);
      if (preview.warningRows.length > 0) {
        setPendingImportReview({
          sourceLabel: parsed.formatLabel,
          allRows: parsed.rows,
          validCount: preview.validRows.length,
          skippedDuplicatesCount: preview.skippedDuplicates.length,
          blockingErrors: preview.blockingErrors,
          warningRows: preview.warningRows.map((w) => ({
            rowNumber: w.rowNumber,
            code: w.rawCode,
            name: w.rawRoom,
            sector: w.rawSector,
            reasons: w.reasons,
          })),
        });
        return;
      }

      finalizeSpreadsheetImport(parsed.rows, parsed.formatLabel, false);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível ler a planilha selecionada. Verifique se o arquivo .xlsx, .xls ou .csv é válido.',
      });
    } finally {
      if (spreadsheetImportInputRef.current) spreadsheetImportInputRef.current.value = '';
    }
  };

  const handleConfirmImportReview = (mode: 'keep' | 'corrected') => {
    if (!pendingImportReview) return;
    const { allRows, sourceLabel, warningRows } = pendingImportReview;
    const rowsToImport =
      mode === 'keep'
        ? allRows
        : allRows.map((row) => {
            const edited = warningRows.find((w) => w.rowNumber === row.rowNumber);
            if (!edited) return row;
            return {
              ...row,
              code: edited.code,
              name: edited.name,
              sector: edited.sector,
            };
          });
    setPendingImportReview(null);
    finalizeSpreadsheetImport(rowsToImport, sourceLabel, true);
  };

  const finalizeOperatorSpreadsheetImport = (
    rows: ImportableOperatorRow[],
    sourceLabel: 'Excel' | 'CSV',
    allowValidationWarnings: boolean,
  ) => {
    const res = keyVaultEngine.importOperatorsFromRows(rows, adminLabel, sourceLabel, {
      allowValidationWarnings,
    });
    setOperatorBatchReport({
      ...res,
      sourceLabel,
    });
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
      syncOperatorsWithServer(keyVaultEngine.getState().operators);
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const handleImportOperatorsSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseExcelOrCsvOperatorsFile(file);
      if (!parsed.ok) {
        const msg = parsed.error ?? 'Não foi possível interpretar a planilha selecionada.';
        setOperatorBatchReport({
          ok: false,
          sourceLabel: parsed.formatLabel,
          message: msg,
          addedCount: 0,
          skippedDuplicates: [],
          errors: [msg],
        });
        setFeedback({ type: 'error', text: msg });
        return;
      }

      const preview = keyVaultEngine.previewImportOperatorsFromRows(parsed.rows);
      if (preview.warningRows.length > 0) {
        setPendingOperatorImportReview({
          sourceLabel: parsed.formatLabel,
          allRows: parsed.rows,
          validCount: preview.validRows.length,
          skippedDuplicatesCount: preview.skippedDuplicates.length,
          warningRows: preview.warningRows.map((w) => ({
            rowNumber: w.rowNumber,
            fullName: w.fullName,
            registration: w.registration,
            roleTitle: w.roleTitle,
            email: w.email,
            pin: w.pin,
            reasons: w.reasons,
          })),
        });
        return;
      }

      finalizeOperatorSpreadsheetImport(parsed.rows, parsed.formatLabel, false);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível ler a planilha selecionada. Verifique se o arquivo .xlsx, .xls ou .csv é válido.',
      });
    } finally {
      if (operatorSpreadsheetInputRef.current) operatorSpreadsheetInputRef.current.value = '';
    }
  };

  const handleConfirmOperatorImportReview = (mode: 'keep' | 'corrected') => {
    if (!pendingOperatorImportReview) return;
    const { allRows, sourceLabel, warningRows } = pendingOperatorImportReview;
    const rowsToImport =
      mode === 'keep'
        ? allRows
        : allRows.map((row) => {
            const edited = warningRows.find((w) => w.rowNumber === row.rowNumber);
            if (!edited) return row;
            return {
              ...row,
              fullName: edited.fullName,
              registration: edited.registration,
              roleTitle: edited.roleTitle,
              email: edited.email,
              pin: edited.pin,
            };
          });
    setPendingOperatorImportReview(null);
    finalizeOperatorSpreadsheetImport(rowsToImport, sourceLabel, true);
  };

  const finalizeTechnicianSpreadsheetImport = (
    rows: ImportableTechnicianRow[],
    sourceLabel: 'Excel' | 'CSV',
    allowValidationWarnings: boolean,
  ) => {
    const res = keyVaultEngine.importTechniciansFromRows(rows, adminLabel, sourceLabel, {
      allowValidationWarnings,
    });
    setTechBatchReport({
      ...res,
      sourceLabel,
    });
    if (res.ok) {
      soundAlert.playSuccessChime();
      setFeedback({ type: 'success', text: res.message });
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const handleImportTechniciansSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseExcelOrCsvTechniciansFile(file);
      if (!parsed.ok) {
        const msg = parsed.error ?? 'Não foi possível interpretar a planilha selecionada.';
        setTechBatchReport({
          ok: false,
          sourceLabel: parsed.formatLabel,
          message: msg,
          addedCount: 0,
          skippedDuplicates: [],
          errors: [msg],
        });
        setFeedback({ type: 'error', text: msg });
        return;
      }

      const preview = keyVaultEngine.previewImportTechniciansFromRows(parsed.rows);
      if (preview.warningRows.length > 0) {
        setPendingTechImportReview({
          sourceLabel: parsed.formatLabel,
          allRows: parsed.rows,
          validCount: preview.validRows.length,
          skippedDuplicatesCount: preview.skippedDuplicates.length,
          warningRows: preview.warningRows.map((w) => ({
            rowNumber: w.rowNumber,
            fullName: w.fullName,
            registration: w.registration,
            roleTitle: w.roleTitle,
            reasons: w.reasons,
          })),
        });
        return;
      }

      finalizeTechnicianSpreadsheetImport(parsed.rows, parsed.formatLabel, false);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível ler a planilha selecionada. Verifique se o arquivo .xlsx, .xls ou .csv é válido.',
      });
    } finally {
      if (techSpreadsheetInputRef.current) techSpreadsheetInputRef.current.value = '';
    }
  };

  const handleConfirmTechImportReview = (mode: 'keep' | 'corrected') => {
    if (!pendingTechImportReview) return;
    const { allRows, sourceLabel, warningRows } = pendingTechImportReview;
    const rowsToImport =
      mode === 'keep'
        ? allRows
        : allRows.map((row) => {
            const edited = warningRows.find((w) => w.rowNumber === row.rowNumber);
            if (!edited) return row;
            return {
              ...row,
              fullName: edited.fullName,
              registration: edited.registration,
              roleTitle: edited.roleTitle,
            };
          });
    setPendingTechImportReview(null);
    finalizeTechnicianSpreadsheetImport(rowsToImport, sourceLabel, true);
  };

  const activeOpenReservationsForKeysCount = useMemo(
    () =>
      state.reservations.filter(
        (r) =>
          r.status === 'Aprovada' ||
          r.status === 'Em Uso' ||
          r.status === 'Atrasada',
      ).length,
    [state.reservations],
  );

  return (
    <div className="space-y-6">
      {/* Shared hidden spreadsheet input for Chaves & Dados e Backup */}
      <input
        ref={spreadsheetImportInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
        onChange={handleImportKeysSpreadsheet}
        className="hidden"
      />
      {/* Clean Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Administração
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Governança, equipe, chaves e identidade visual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {onOpenWallQr && (
            <button
              type="button"
              onClick={onOpenWallQr}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5 shrink-0" />
              QR Code Solicitante
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Unified Minimal KPI Strip */}
      <div className="grid grid-cols-2 divide-y sm:grid-cols-5 sm:divide-y-0 sm:divide-x divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        <div className="p-4 sm:px-5">
          <span className="block text-xs text-slate-500">Total</span>
          <span className="mt-1 block font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {stats.total}
          </span>
        </div>
        <div className="p-4 sm:px-5">
          <span className="block text-xs text-slate-500">Disponíveis</span>
          <span className="mt-1 block font-mono text-2xl font-bold text-[var(--brand-primary)] tabular-nums">
            {stats.available}
          </span>
        </div>
        <div className="p-4 sm:px-5">
          <span className="block text-xs text-slate-500">Em Uso</span>
          <span className="mt-1 block font-mono text-2xl font-bold text-slate-700 tabular-nums">
            {stats.inUse}
          </span>
        </div>
        <div className="p-4 sm:px-5">
          <span className={`block text-xs ${stats.overdue > 0 ? 'font-bold text-[#DC2626]' : 'text-slate-500'}`}>
            Em Atraso
          </span>
          <span
            className={`mt-1 block font-mono text-2xl font-bold tabular-nums ${
              stats.overdue > 0 ? 'text-[#DC2626]' : 'text-[#0F172A]'
            }`}
          >
            {stats.overdue}
          </span>
        </div>
        <div className="col-span-2 sm:col-span-1 p-4 sm:px-5">
          <span className="block text-xs text-slate-500">Substituídas</span>
          <span className="mt-1 block font-mono text-2xl font-bold text-slate-700 tabular-nums">
            {stats.replaced}
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-sm font-semibold ${
            feedback.type === 'success'
              ? 'border-[var(--brand-border-soft)] bg-[var(--brand-soft)] text-[var(--text-primary)]'
              : 'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                feedback.type === 'success' ? 'text-[var(--brand-primary)]' : 'text-[#DC2626]'
              }`}
            />
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar mensagem"
            className="rounded-lg p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Clean Admin Navigation Tabs */}
      <TabBar
        variant="grid"
        dataTour="admin-tabs"
        ariaLabel="Seções administrativas"
        activeId={section}
        onChange={setSection}
        items={[
          { id: 'operators', label: `Operadores (${state.operators.length})` },
          { id: 'keys', label: `Chaves (${state.keys.length})` },
          { id: 'qr-labels', label: 'Etiquetas' },
          { id: 'losses', label: `Perdas (${state.lossHistory.length})` },
          { id: 'audit', label: `Auditoria (${state.auditLogs.length})` },
          {
            id: 'servers',
            label: `Servidores (${
              [
                state.notificationServers?.smtp.enabled,
                state.notificationServers?.whatsapp.enabled,
                state.notificationServers?.webhook.enabled,
                state.notificationServers?.sms.enabled,
              ].filter(Boolean).length
            }/4)`,
          },
          { id: 'data-backup', label: 'Backup' },
          { id: 'lgpd', label: 'LGPD' },
          { id: 'settings', label: 'Configurações' },
        ]}
      />

      <div data-tour="admin-main" className="space-y-6">
      {/* SECTION 1: Operators CRUD & Work Schedules */}
      {section === 'operators' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">Operadores e Escalas</h2>

              <TabBar
                variant="segmented"
                ariaLabel="Visualização de operadores"
                activeId={operatorsViewMode}
                onChange={setOperatorsViewMode}
                items={[
                  {
                    id: 'team',
                    label: 'Equipe & Cadastros',
                    icon: <Users className="h-3.5 w-3.5 shrink-0" />,
                  },
                  {
                    id: 'schedules',
                    label: 'Grade & Escalas de Trabalho',
                    icon: <CalendarClock className="h-3.5 w-3.5 shrink-0" />,
                  },
                  {
                    id: 'technicians',
                    label: `Técnicos (${(state.technicians ?? DEFAULT_TECHNICIANS).length})`,
                    icon: <KeyRound className="h-3.5 w-3.5 shrink-0" />,
                  },
                ]}
              />
            </div>

            {operatorsViewMode === 'technicians' ? (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <input
                  ref={techSpreadsheetInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportTechniciansSpreadsheet}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={downloadTechniciansExcelTemplate}
                  title="Baixar planilha modelo (.xlsx) para cadastro em lote de técnicos"
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  Modelo Excel
                </button>

                <button
                  type="button"
                  onClick={() => techSpreadsheetInputRef.current?.click()}
                  title="Importar técnicos em lote via Excel (.xlsx/.xls) ou CSV"
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                  Importar Lote
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingTechId(null);
                    setTechFormError(null);
                    setTechForm({ fullName: '', registration: '', roleTitle: '', active: true });
                    setTechModalOpen(true);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0" />
                  Novo Técnico
                </button>
              </div>
            ) : (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {operatorsViewMode === 'schedules' && bulkSelectedOperatorIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkScheduleModalOpen(true)}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                  Escala em Lote ({bulkSelectedOperatorIds.length})
                </button>
              )}

              <input
                ref={operatorSpreadsheetInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportOperatorsSpreadsheet}
                className="hidden"
              />

              <button
                type="button"
                onClick={downloadOperatorsExcelTemplate}
                title="Baixar planilha modelo (.xlsx) para cadastro em lote de operadores"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                Modelo Excel
              </button>

              <button
                type="button"
                onClick={() => operatorSpreadsheetInputRef.current?.click()}
                title="Importar operadores em lote via Excel (.xlsx/.xls) ou CSV"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                Importar Lote
              </button>

              <button
                type="button"
                onClick={openCreateOperator}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5 shrink-0" />
                Novo Operador
              </button>
            </div>
            )}
          </div>

          {operatorBatchReport && (
            <div
              className={`rounded-2xl border p-4 space-y-2 ${
                operatorBatchReport.ok
                  ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                  : 'border-amber-200 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/30'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Resultado do Cadastro em Lote de Operadores ({operatorBatchReport.sourceLabel})
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {operatorBatchReport.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOperatorBatchReport(null)}
                  aria-label="Fechar resumo da importação de operadores"
                  className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {operatorBatchReport.skippedDuplicates.length > 0 && (
                <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Matrículas duplicadas ignoradas ({operatorBatchReport.skippedDuplicates.length}):
                  </span>{' '}
                  {operatorBatchReport.skippedDuplicates.slice(0, 12).join(', ')}
                  {operatorBatchReport.skippedDuplicates.length > 12 ? '...' : ''}
                </p>
              )}
              {operatorBatchReport.errors.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-red-600 dark:text-red-400">
                  {operatorBatchReport.errors.slice(0, 6).map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                  {operatorBatchReport.errors.length > 6 && (
                    <li>... e mais {operatorBatchReport.errors.length - 6} ocorrência(s).</li>
                  )}
                </ul>
              )}
            </div>
          )}

          {operatorsViewMode === 'team' && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3.5">Nome</th>
                    <th className="px-5 py-3.5">Matrícula</th>
                    <th className="px-5 py-3.5">Escala e Horário</th>
                    <th className="px-5 py-3.5">Perfil &amp; Função</th>
                    <th className="px-5 py-3.5">Senha</th>
                    <th className="px-5 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {state.operators.map((op) => {
                    const effectiveSchedule = getOperatorEffectiveSchedule(op);
                    const liveEval = evaluateOperatorScheduleAt(effectiveSchedule, op.shift);
                    const summary = formatScheduleSummary(effectiveSchedule, op.shift);
                    return (
                      <tr key={op.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#0F172A]">
                            {op.fullName}
                            {!op.active && (
                              <span className="ml-2 text-xs font-medium text-red-600">(Inativo)</span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">{op.email}</p>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          {op.registration}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                            {summary}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span
                              className={`font-semibold ${
                                liveEval.status === 'on_shift'
                                  ? 'text-emerald-700'
                                  : liveEval.status === 'on_break'
                                    ? 'text-amber-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {liveEval.statusLabel}
                            </span>
                            {effectiveSchedule.restrictAccessOutsideSchedule && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                                  <Lock className="h-3 w-3" />
                                  Bloqueio fora do horário
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-800">{op.role}</p>
                          {op.roleTitle && (
                            <p className="text-xs text-slate-500">{op.roleTitle}</p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-mono font-semibold text-[var(--brand-primary)] tabular-nums">
                          <div className="inline-flex items-center gap-1.5">
                            <span>{revealedPins[op.id] ? op.pin : '••••'}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPins((prev) => ({ ...prev, [op.id]: !prev[op.id] }))
                              }
                              aria-label={revealedPins[op.id] ? 'Ocultar senha' : 'Exibir senha'}
                              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            >
                              {revealedPins[op.id] ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setScheduleModalOperator(op)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] whitespace-nowrap cursor-pointer"
                            >
                              <Clock className="h-3.5 w-3.5" />
                              Horário
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditOperator(op)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingConfirm({ kind: 'delete-operator', operator: op })}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-[#DC2626] hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/80 whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Excluir
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {operatorsViewMode === 'schedules' && (
            /* Grade & Escalas de Trabalho (14-Day Interactive Coverage Matrix) */
            <div className="space-y-4">
              {/* Filter & Window Toolbar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Escala:</span>
                  <select
                    aria-label="Filtrar por tipo de escala"
                    value={scheduleTypeFilter}
                    onChange={(e) =>
                      setScheduleTypeFilter(e.target.value as WorkScheduleType | 'todas')
                    }
                    className="min-h-[38px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                  >
                    <option value="todas">Todas as escalas ({state.operators.length})</option>
                    {SCHEDULE_TYPE_CATALOG.map((item) => (
                      <option key={item.type} value={item.type}>
                        {item.shortLabel} — {item.label.split(' (')[0]}
                      </option>
                    ))}
                  </select>

                  <span className="text-xs text-slate-500">
                    Clique em qualquer operador ou célula para configurar horários, folgas, Turma A/B ou bloqueio de acesso.
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleWindowStart((prev) => addDaysToDateKey(prev, -7))
                    }
                    aria-label="Semana anterior"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <input
                    type="date"
                    aria-label="Data inicial da grade"
                    value={scheduleWindowStart}
                    onChange={(e) => {
                      if (e.target.value) setScheduleWindowStart(e.target.value);
                    }}
                    className="min-h-[36px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-xs font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setScheduleWindowStart(getTodayLocalDateKey())}
                    className="inline-flex min-h-[36px] items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] whitespace-nowrap cursor-pointer"
                  >
                    Hoje
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleWindowStart((prev) => addDaysToDateKey(prev, 7))
                    }
                    aria-label="Próxima semana"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 14-Day Coverage Matrix */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                      <th className="w-10 px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label="Selecionar todos os operadores filtrados"
                          checked={
                            filteredScheduleOperators.length > 0 &&
                            filteredScheduleOperators.every((op) =>
                              bulkSelectedOperatorIds.includes(op.id),
                            )
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setBulkSelectedOperatorIds(
                                filteredScheduleOperators.map((op) => op.id),
                              );
                            } else {
                              setBulkSelectedOperatorIds([]);
                            }
                          }}
                          className="h-4 w-4 accent-[var(--brand-primary)]"
                        />
                      </th>
                      <th className="min-w-[210px] px-3 py-3">Operador / Escala</th>
                      {schedulePlannerDays.map((day) => (
                        <th
                          key={day.dateKey}
                          className={`min-w-[66px] px-1.5 py-2.5 text-center font-mono tabular-nums ${
                            day.isToday
                              ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                              : day.isWeekend
                                ? 'bg-slate-50/70 text-slate-600'
                                : ''
                          }`}
                        >
                          <span className="block text-[10px] uppercase">{day.weekdayShort}</span>
                          <span className="block text-[11px] font-bold">{day.dayLabel}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredScheduleOperators.length === 0 ? (
                      <tr>
                        <td
                          colSpan={16}
                          className="px-6 py-10 text-center text-sm text-slate-500"
                        >
                          Nenhum operador cadastrado com o filtro de escala selecionado.
                        </td>
                      </tr>
                    ) : (
                      filteredScheduleOperators.map((op) => {
                        const schedule = getOperatorEffectiveSchedule(op);
                        const summary = formatScheduleSummary(schedule, op.shift);
                        const isChecked = bulkSelectedOperatorIds.includes(op.id);
                        return (
                          <tr key={op.id} className="hover:bg-slate-50/50">
                            <td className="px-3 py-2.5 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Selecionar ${op.fullName}`}
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setBulkSelectedOperatorIds((prev) =>
                                      prev.includes(op.id) ? prev : [...prev, op.id],
                                    );
                                  } else {
                                    setBulkSelectedOperatorIds((prev) =>
                                      prev.filter((id) => id !== op.id),
                                    );
                                  }
                                }}
                                className="h-4 w-4 accent-[var(--brand-primary)]"
                              />
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => setScheduleModalOperator(op)}
                                className="text-left group cursor-pointer"
                              >
                                <span className="block font-bold text-[#0F172A] group-hover:text-[var(--brand-primary)]">
                                  {op.fullName}
                                </span>
                                <span className="block font-mono text-[10px] text-slate-500 tabular-nums">
                                  {op.registration} · {summary}
                                </span>
                              </button>
                            </td>
                            {schedulePlannerDays.map((day) => {
                              const plan = getDayScheduleForDateKey(schedule, day.dateKey);
                              return (
                                <td
                                  key={day.dateKey}
                                  className={`px-1 py-2 text-center ${
                                    day.isToday ? 'bg-[var(--brand-soft)]/50' : ''
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setScheduleModalOperator(op)}
                                    title={`${op.fullName} (${day.dayLabel}): ${
                                      plan.isWorkDay
                                        ? `${plan.startTime} às ${plan.endTime}`
                                        : 'Folga programada'
                                    } — clique para editar`}
                                    className={`w-full rounded-lg border px-1 py-1.5 font-mono text-[10px] font-bold tabular-nums transition-colors cursor-pointer ${
                                      plan.isWorkDay
                                        ? schedule.type === '12x36' || schedule.type === '24x48'
                                          ? 'border-sky-300 bg-sky-50 text-sky-900 hover:border-sky-500'
                                          : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-500'
                                        : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-slate-300 hover:text-slate-600'
                                    }`}
                                  >
                                    {plan.isWorkDay ? (
                                      <>
                                        <span className="block leading-tight">{plan.startTime}</span>
                                        <span className="block text-[9px] font-medium opacity-75 leading-tight">
                                          {plan.is24HourDuty ? '24h' : plan.endTime}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="block py-1 text-[10px] font-semibold">
                                        Folga
                                      </span>
                                    )}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                  {filteredScheduleOperators.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-600">
                        <td className="px-3 py-2.5" />
                        <td className="px-3 py-2.5">Cobertura na Escala (Ativos)</td>
                        {schedulePlannerDays.map((day) => {
                          const onDutyCount = filteredScheduleOperators.filter((op) => {
                            if (!op.active) return false;
                            const ws = getOperatorEffectiveSchedule(op);
                            return getDayScheduleForDateKey(ws, day.dateKey).isWorkDay;
                          }).length;
                          return (
                            <td
                              key={day.dateKey}
                              className={`px-1 py-2.5 text-center font-mono font-bold tabular-nums ${
                                onDutyCount === 0 ? 'text-red-600' : 'text-[#0F172A]'
                              }`}
                            >
                              {onDutyCount}
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}

          {operatorsViewMode === 'technicians' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-slate-600">
                Técnicos cadastrados aqui têm acesso à <strong>Retirada Rápida de Chaves</strong> no claviculário usando apenas <strong>Nome</strong>, <strong>Matrícula</strong> e <strong>Função</strong> — sem necessidade de login ou senha no sistema.
              </div>
              {techBatchReport && (
                <div
                  className={`rounded-2xl border p-4 space-y-2 ${
                    techBatchReport.ok
                      ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                      : 'border-amber-200 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        Resultado do Cadastro em Lote de Técnicos ({techBatchReport.sourceLabel})
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {techBatchReport.message}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTechBatchReport(null)}
                      aria-label="Fechar resumo da importação de técnicos"
                      className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {techBatchReport.skippedDuplicates.length > 0 && (
                    <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        Matrículas duplicadas ignoradas ({techBatchReport.skippedDuplicates.length}):
                      </span>{' '}
                      {techBatchReport.skippedDuplicates.slice(0, 12).join(', ')}
                      {techBatchReport.skippedDuplicates.length > 12 ? '...' : ''}
                    </p>
                  )}
                  {techBatchReport.errors.length > 0 && (
                    <ul className="space-y-0.5 text-xs text-red-600 dark:text-red-400">
                      {techBatchReport.errors.slice(0, 5).map((err, i) => (
                        <li key={i}>• {err}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                      <th className="px-5 py-3.5">Nome Completo</th>
                      <th className="px-5 py-3.5">Matrícula</th>
                      <th className="px-5 py-3.5">Função</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {(state.technicians ?? DEFAULT_TECHNICIANS).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">
                          Nenhum técnico cadastrado. Clique em &ldquo;Novo Técnico&rdquo; para adicionar.
                        </td>
                      </tr>
                    ) : (
                      (state.technicians ?? DEFAULT_TECHNICIANS).map((tech) => (
                        <tr key={tech.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 font-semibold text-[#0F172A]">{tech.fullName}</td>
                          <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[var(--brand-primary)]">
                            {tech.registration}
                          </td>
                          <td className="px-5 py-3.5 text-slate-600">{tech.roleTitle}</td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                tech.active
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {tech.active ? 'Ativo' : 'Inativo'}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTechId(tech.id);
                                  setTechFormError(null);
                                  setTechForm({
                                    fullName: tech.fullName,
                                    registration: tech.registration,
                                    roleTitle: tech.roleTitle,
                                    active: tech.active,
                                  });
                                  setTechModalOpen(true);
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingConfirm({ kind: 'delete-technician', tech })}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-[#DC2626] hover:bg-red-100 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Excluir
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: Keys Inventory */}
      {section === 'keys' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={keySearch}
                  onChange={(e) => setKeySearch(e.target.value)}
                  placeholder="Buscar código, RFID, andar ou sala..."
                  aria-label="Buscar chaves"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                />
              </div>

              <div className="inline-flex flex-nowrap items-center gap-1 rounded-xl bg-slate-100 p-1 min-h-[44px] shrink-0 overflow-x-auto max-w-full">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'available', label: 'Disponíveis' },
                    { id: 'in-use', label: 'Em Uso' },
                    { id: 'overdue', label: 'Em Atraso' },
                  ] as const
                ).map((pill) => {
                  const active = keyStatusFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setKeyStatusFilter(pill.id)}
                      className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? pill.id === 'overdue'
                            ? 'bg-red-600 text-white shadow-xs'
                            : pill.id === 'available'
                              ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                              : pill.id === 'in-use'
                                ? 'bg-sky-600 text-white shadow-xs'
                                : 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadExcelTemplate}
                title="Baixar planilha modelo Excel (.xlsx) para cadastro em lote"
                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                Modelo Excel
              </button>

              <button
                type="button"
                onClick={() => spreadsheetImportInputRef.current?.click()}
                title="Cadastrar chaves em lote importando planilha Excel (.xlsx / .xls) ou CSV"
                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileUp className="h-3.5 w-3.5 shrink-0" />
                Importar Excel
              </button>

              <button
                type="button"
                onClick={() => setSection('qr-labels')}
                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 shrink-0" />
                Etiquetas QR
              </button>

              <button
                type="button"
                onClick={openCreateKeyModal}
                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                Nova Chave
              </button>

              <button
                type="button"
                disabled={state.keys.length === 0}
                onClick={() => setPendingConfirm({ kind: 'delete-all-keys' })}
                title="Excluir todas as chaves do claviculário de uma só vez"
                className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50/70 disabled:opacity-45 disabled:cursor-not-allowed dark:border-red-900/40 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-950/30 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                Excluir Todas
              </button>
            </div>
          </div>

          {batchImportReport && (
            <div
              className={`rounded-xl border p-4 space-y-2 ${
                batchImportReport.ok
                  ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                  : 'border-amber-200 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/30'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Resultado da Importação em Lote ({batchImportReport.sourceLabel})
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {batchImportReport.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBatchImportReport(null)}
                  aria-label="Fechar resumo da importação"
                  className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {batchImportReport.skippedDuplicates.length > 0 && (
                <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Códigos duplicados ignorados ({batchImportReport.skippedDuplicates.length}):
                  </span>{' '}
                  {batchImportReport.skippedDuplicates.slice(0, 12).join(', ')}
                  {batchImportReport.skippedDuplicates.length > 12 ? '...' : ''}
                </p>
              )}

              {batchImportReport.errors.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-red-600 dark:text-red-400">
                  {batchImportReport.errors.slice(0, 6).map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                  {batchImportReport.errors.length > 6 && (
                    <li>... e mais {batchImportReport.errors.length - 6} ocorrência(s).</li>
                  )}
                </ul>
              )}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3.5">Código / RFID</th>
                  <th className="px-5 py-3.5">Slot</th>
                  <th className="px-5 py-3.5">Sala / Descrição</th>
                  <th className="px-5 py-3.5">Andar</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedKeys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center justify-center space-y-3">
                        <p className="text-sm font-semibold text-slate-600">
                          {state.keys.length === 0
                            ? 'O claviculário está vazio (nenhuma chave cadastrada).'
                            : 'Nenhuma chave encontrada para os filtros aplicados.'}
                        </p>
                        {state.keys.length === 0 && (
                          <button
                            type="button"
                            onClick={handleResetDemoKeys}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                          >
                            <Sparkles className="h-4 w-4 shrink-0" />
                            Restaurar Chaves de Exemplo
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedKeys.map((key) => {
                    const floorTheme = getFloorIdentity(key.floor);
                    return (
                      <tr key={key.id} className="group hover:bg-slate-50/60">
                        <td className="px-5 py-3 font-mono text-xs tabular-nums">
                          <div className="flex items-center gap-2.5">
                            <KeyStatusIcon status={key.status} size="xs" />
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setHistoryKeyId(key.id)}
                                title={`Ver histórico e auditoria de ${key.code}`}
                                className="font-bold text-[var(--primary-color)] hover:underline cursor-pointer"
                              >
                                {key.code}
                              </button>
                              {key.isCritical && <CriticalKeyBadge />}
                              {key.hasSpareKey && key.status !== 'Substituída/Perdida' && (
                                <span
                                  title={
                                    key.spareKeyStatus === 'Em Uso (Emergência)'
                                      ? `Reserva em uso emergencial (${key.spareHolderName || 'Responsável'})`
                                      : `Reserva guardada em: ${key.spareVaultLocation || 'Cofre'}`
                                  }
                                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white ${
                                    key.spareKeyStatus === 'Em Uso (Emergência)'
                                      ? 'bg-orange-600'
                                      : 'bg-teal-600'
                                  }`}
                                >
                                  +R
                                </span>
                              )}
                              {key.bundleKeys && key.bundleKeys.length > 0 && key.status !== 'Substituída/Perdida' && (
                                <span
                                  title={`Molho (${key.bundleKeys.length} chaves): ${key.bundleKeys.join(', ')}`}
                                  className="inline-flex items-center rounded bg-indigo-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                                >
                                  ×{key.bundleKeys.length}
                                </span>
                              )}
                              <span className="text-slate-400">{key.rfidTag}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {key.cabinet} · {key.slotFormatted}
                        </td>
                        <td className="px-5 py-3 font-medium text-[#0F172A]">{key.name}</td>
                        <td className={`px-5 py-3 font-semibold whitespace-nowrap ${floorTheme.badgeText}`}>
                          {key.floor}
                        </td>
                        <td className="px-5 py-3 text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              key.status === 'Disponível'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : key.status === 'Atrasada'
                                  ? 'text-[#DC2626]'
                                  : key.status === 'Reservada'
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : key.status === 'Em Uso'
                                      ? 'text-sky-700 dark:text-sky-300'
                                      : 'text-slate-500'
                            }
                          >
                            {key.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditKeyModal(key)}
                              title={`Editar dados da chave ${key.code}`}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => setQrModalKeys([key])}
                              title={`Gerar e imprimir QR Code da chave ${key.code}`}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              QR
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingConfirm({ kind: 'delete-key', key })}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-[#DC2626] hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/80 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Excluir
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            <TablePagination
              totalItems={filteredKeys.length}
              currentPage={safeKeyPage}
              pageSize={keyPageSize}
              itemLabel="chaves"
              onPageChange={setKeyPage}
              onPageSizeChange={setKeyPageSize}
            />
          </div>
        </div>
      )}

      {/* SECTION 3B: Printable QR Code Labels */}
      {section === 'qr-labels' && <QrLabelsPrintPanel state={state} />}

      {/* SECTION 4: Lost & Replaced History */}
      {section === 'losses' && (
        state.lossHistory.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <p className="text-sm text-slate-500">Nenhuma perda registrada.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {state.lossHistory.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                  <button
                    type="button"
                    onClick={() => openHistoryByCode(item.newKeyCode)}
                    title={`Ver histórico e auditoria de ${item.newKeyCode}`}
                    className="font-semibold text-[#DC2626] hover:underline cursor-pointer"
                  >
                    {item.oldKeyCode} → {item.newKeyCode}
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{new Date(item.recordedAt).toLocaleString('pt-BR')}</span>
                    <button
                      type="button"
                      onClick={() => openEditLossModal(item)}
                      title={`Editar registro de perda ${item.oldKeyCode} → ${item.newKeyCode}`}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-sans text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingConfirm({ kind: 'delete-loss', loss: item })}
                      title={`Excluir registro de perda e reverter ${item.newKeyCode} para ${item.oldKeyCode}`}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 font-sans text-xs font-semibold text-[#DC2626] hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/80 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3 text-sm">
                  <div>
                    <p className="font-semibold text-[#0F172A]">{item.responsiblePerson.fullName}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      {item.responsiblePerson.registration} · {item.responsiblePerson.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-700">
                      Gab. {item.cabinet} · Slot {item.slotFormatted} · {item.floor}
                    </p>
                    <p className="font-mono text-xs text-[var(--brand-primary)]">Nova Tag: {item.newRfidTag}</p>
                  </div>
                  <div>
                    <p className="text-slate-700">{item.reason}</p>
                    <p className="text-xs text-slate-400">Por {item.recordedBy}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* SECTION 5: Audit Log */}
      {section === 'audit' && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filtrar auditoria..."
                aria-label="Filtrar auditoria"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
              />
            </div>

            <select
              value={auditPeriod}
              onChange={(e) => setAuditPeriod(e.target.value as DashboardPeriod)}
              aria-label="Filtrar por período"
              className="md:col-span-3 min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
            >
              <option value="all">Todo histórico</option>
              <option value="today">Hoje</option>
              <option value="24h">Últimas 24h</option>
              <option value="7d">Últimos 7 dias</option>
            </select>

            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value as AuditActionType | 'TODAS')}
              aria-label="Filtrar por evento"
              className="md:col-span-3 min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
            >
              <option value="TODAS">Todas as ações</option>
              <option value="RESERVA">Reservas</option>
              <option value="LIBERAÇÃO">Liberações</option>
              <option value="DEVOLUÇÃO">Devoluções</option>
              <option value="PRORROGAÇÃO">Prorrogações de Prazo</option>
              <option value="CANCELAMENTO">Cancelamentos</option>
              <option value="ATRASO">Atrasos</option>
              <option value="COBRANÇA">Cobranças</option>
              <option value="PERDA_SUBSTITUIÇÃO">Perdas e Substituições</option>
              <option value="PASSAGEM_TURNO">Passagens de Turno</option>
              <option value="AUDITORIA_FISICA">Auditorias Físicas</option>
              <option value="CHAVE_RESERVA">Chaves Reservas (Cofre)</option>
              <option value="TREINAMENTO_CLAVICULARIO">Treinamento Organização Física</option>
              <option value="CADASTRO_CHAVE">Cadastro de Chaves</option>
              <option value="EDIÇÃO_CHAVE">Edição de Chaves</option>
              <option value="EXCLUSÃO_CHAVE">Exclusão de Chaves</option>
              <option value="GESTÃO_OPERADOR">Sistema e Operadores</option>
              <option value="BACKUP_SISTEMA">Backup e Restauração</option>
            </select>

            <button
              type="button"
              disabled={
                state.auditLogs.length === 0 &&
                state.reservations.every(
                  (r) =>
                    r.status === 'Aprovada' || r.status === 'Em Uso' || r.status === 'Atrasada',
                )
              }
              onClick={() => setPendingConfirm({ kind: 'clear-movement-history' })}
              title="Limpar todo o histórico de movimentações e auditoria do sistema"
              className="md:col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              Limpar Histórico
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3.5">Data / Hora</th>
                  <th className="px-5 py-3.5">Ação</th>
                  <th className="px-5 py-3.5">Chave</th>
                  <th className="px-5 py-3.5">Responsável</th>
                  <th className="px-5 py-3.5">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedAudit.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-xs text-slate-500">
                      Nenhum registro de auditoria encontrado para este filtro.
                    </td>
                  </tr>
                ) : (
                  paginatedAudit.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {new Date(log.timestamp).toLocaleString('pt-BR')}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs font-semibold whitespace-nowrap">
                        <span
                          className={
                            log.action === 'ATRASO' || log.action === 'PERDA_SUBSTITUIÇÃO'
                              ? 'text-[#DC2626]'
                              : log.action === 'CHAVE_RESERVA'
                                ? 'text-teal-700'
                                : log.action === 'LIBERAÇÃO' || log.action === 'DEVOLUÇÃO'
                                  ? 'text-[var(--brand-primary)]'
                                  : 'text-slate-700'
                          }
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap tabular-nums">
                        {resolveKeyForHistory(state.keys, state.lossHistory, log.keyCode) ? (
                          <button
                            type="button"
                            onClick={() => openHistoryByCode(log.keyCode)}
                            title={`Ver histórico e auditoria de ${log.keyCode}`}
                            className="font-mono font-bold text-[var(--primary-color)] hover:underline cursor-pointer"
                          >
                            {log.keyCode}
                          </button>
                        ) : (
                          log.keyCode
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-700">{log.actorName}</td>
                      <td className="px-5 py-3 text-slate-600 max-w-md">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <TablePagination
              totalItems={filteredAudit.length}
              currentPage={safeAuditPage}
              pageSize={auditPageSize}
              itemLabel="registros"
              onPageChange={setAuditPage}
              onPageSizeChange={setAuditPageSize}
            />
          </div>
        </div>
      )}

      {/* SECTION 5B: Notification Servers Configuration */}
      {section === 'servers' && (
        <NotificationServersPanel
          state={state}
          adminLabel={adminLabel}
          onFeedback={setFeedback}
        />
      )}

      {/* SECTION 6B: LGPD & Privacy Governance */}
      {section === 'lgpd' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Governança LGPD &amp; Privacidade
                  </h2>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  Lei nº 13.709/2018 · Versão da política {state.lgpdSettings?.policyVersion ?? LGPD_POLICY_VERSION}
                  {state.lgpdSettings?.lastRetentionCleanupAt
                    ? ` · Última anonimização: ${new Date(state.lgpdSettings.lastRetentionCleanupAt).toLocaleString('pt-BR')}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLgpdModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Ver Política Completa
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    Retenção e Anonimização Automática
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    Define por quantos dias os dados pessoais (nome, matrícula, e-mail e telefone) de reservas já encerradas ficam visíveis antes de serem elegíveis à anonimização em lote.
                  </p>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[160px] flex-1">
                    <label
                      htmlFor="lgpd-retention-days"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Prazo de Retenção (dias)
                    </label>
                    <input
                      id="lgpd-retention-days"
                      type="number"
                      min={30}
                      max={3650}
                      value={lgpdRetentionInput}
                      onChange={(e) => setLgpdRetentionInput(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = Number.parseInt(lgpdRetentionInput, 10);
                      if (Number.isNaN(parsed) || parsed < 30) {
                        setFeedback({
                          type: 'error',
                          text: 'Informe um prazo de retenção mínimo de 30 dias.',
                        });
                        return;
                      }
                      const res = keyVaultEngine.updateLgpdRetentionDays(parsed, adminLabel);
                      if (res.ok) soundAlert.playSuccessChime();
                      setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
                    }}
                    className="min-h-[42px] rounded-xl bg-[var(--brand-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)] cursor-pointer"
                  >
                    Salvar Prazo
                  </button>
                </div>

                <div className="border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={() => setPendingConfirm({ kind: 'lgpd-anonymize-expired' })}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    <ShieldAlert className="h-4 w-4" />
                    Anonimizar Reservas Expiradas Agora
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    Direitos do Titular (Art. 18 · DSAR)
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    Busque por matrícula ou e-mail do titular para exportar seus registros em JSON (acesso/portabilidade) ou anonimizar seus dados pessoais sob demanda.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="lgpd-dsar-query"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Matrícula ou E-mail do Titular
                  </label>
                  <input
                    id="lgpd-dsar-query"
                    type="text"
                    value={dsarQuery}
                    onChange={(e) => setDsarQuery(e.target.value)}
                    placeholder="Ex: MAT-84512 ou nome@empresa.com.br"
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const res = keyVaultEngine.exportDataSubjectReport(dsarQuery, adminLabel);
                      if (res.ok && res.reportJson) {
                        const blob = new Blob([res.reportJson], {
                          type: 'application/json;charset=utf-8;',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `lgpd-titular-${new Date().toISOString().slice(0, 10)}.json`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        soundAlert.playSuccessChime();
                      }
                      setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    Exportar Dados (JSON)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (dsarQuery.trim().length < 3) {
                        setFeedback({
                          type: 'error',
                          text: 'Informe ao menos 3 caracteres da matrícula ou e-mail do titular.',
                        });
                        return;
                      }
                      setPendingConfirm({
                        kind: 'lgpd-anonymize-subject',
                        query: dsarQuery.trim(),
                      });
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-semibold text-[#DC2626] hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    Anonimizar Titular
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 6: Settings (Logo Upload + Color Palettes + Overdue Tolerance) */}
      {section === 'settings' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Company Logo Upload Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Logotipo da Empresa
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Exibido no topo de todas as telas e no cartaz de QR Code dos solicitantes.
                </p>
              </div>

              <div className="flex min-h-[112px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4">
                {state.companyLogo ? (
                  <img
                    src={state.companyLogo}
                    alt="Pré-visualização do logotipo"
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-sm text-slate-400">
                    Nenhum logotipo personalizado enviado (padrão ClaviTech ativo)
                  </span>
                )}
              </div>

              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4 shrink-0" />
                  {state.companyLogo ? 'Alterar Logotipo' : 'Inserir Logotipo'}
                </button>

                {state.companyLogo && state.logoExtractedColors && state.logoExtractedColors.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleApplyLogoColor(state.logoExtractedColors[0], 0)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--brand-border-soft)] bg-[var(--brand-soft)] px-4 py-2 text-sm font-semibold text-[var(--brand-primary)] hover:opacity-90 cursor-pointer"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    Usar Cores do Logotipo
                  </button>
                )}

                {state.companyLogo && (
                  <button
                    type="button"
                    onClick={() => setPendingConfirm({ kind: 'remove-logo' })}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Remover
                  </button>
                )}
              </div>

              {/* Optional Company Name Config */}
              <form
                onSubmit={handleSaveCompanyIdentity}
                noValidate
                className="space-y-3 border-t border-slate-100 pt-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showCompanyNameInput}
                      onChange={(e) => setShowCompanyNameInput(e.target.checked)}
                      className="h-4 w-4 accent-[var(--brand-primary)]"
                    />
                    Exibir nome da empresa no sistema (opcional)
                  </label>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={companyNameInput}
                    onChange={(e) => setCompanyNameInput(e.target.value)}
                    placeholder="Nome da empresa (ex: Minha Empresa)"
                    aria-label="Nome da empresa"
                    className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] whitespace-nowrap cursor-pointer"
                  >
                    Salvar Exibição
                  </button>
                </div>
              </form>
            </div>

            {/* Visual Identity Card (Primary Color + Presets + Default Theme) */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Palette className="h-5 w-5 text-[var(--primary-color)]" />
                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                      Identidade Visual
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Defina a cor primária corporativa e o tema padrão (Claro ou Escuro) salvos localmente.
                  </p>
                </div>

                {activePalette.id !== DEFAULT_THEME_PALETTE.id && (
                  <button
                    type="button"
                    onClick={() => handleApplyPalette(DEFAULT_THEME_PALETTE)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Padrão
                  </button>
                )}
              </div>

              {/* Default Light / Dark Theme Selector */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  Tema Padrão do Sistema {colorMode ? `(Ativo: ${colorMode === 'dark' ? 'Escuro' : 'Claro'})` : ''}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectDefaultTheme('light')}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      defaultThemeMode === 'light'
                        ? 'border-[var(--primary-color)] bg-[var(--brand-soft-tint)] ring-1 ring-[var(--primary-color)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-amber-500 border border-slate-200 shadow-2xs">
                        <Sun className="h-4 w-4" />
                      </span>
                      <div>
                        <span className="block text-xs font-bold text-[var(--text-primary)]">Modo Claro</span>
                        <span className="block font-mono text-[10px] text-[var(--text-secondary)]">#F8FAFC</span>
                      </div>
                    </div>
                    {defaultThemeMode === 'light' && <Check className="h-4 w-4 text-[var(--primary-color)]" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectDefaultTheme('dark')}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      defaultThemeMode === 'dark'
                        ? 'border-[var(--primary-color)] bg-[var(--brand-soft-tint)] ring-1 ring-[var(--primary-color)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#090D16] text-sky-400 border border-slate-700 shadow-2xs">
                        <Moon className="h-4 w-4" />
                      </span>
                      <div>
                        <span className="block text-xs font-bold text-[var(--text-primary)]">Modo Escuro</span>
                        <span className="block font-mono text-[10px] text-[var(--text-secondary)]">#090D16</span>
                      </div>
                    </div>
                    {defaultThemeMode === 'dark' && <Check className="h-4 w-4 text-[var(--primary-color)]" />}
                  </button>
                </div>
              </div>

              {/* Primary Color Picker + Quick Corporate Presets */}
              <form onSubmit={handleApplyCustomColor} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label htmlFor="custom-brand-color" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Cor Primária (--primary-color)
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1.5">
                      <input
                        id="custom-brand-color"
                        type="color"
                        value={customHex}
                        onChange={(e) => setCustomHex(e.target.value)}
                        className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-xs font-bold text-[var(--text-primary)] uppercase tabular-nums">
                        {customHex}
                      </span>
                    </div>
                    <button
                      type="submit"
                      style={{ backgroundColor: 'var(--primary-color)' }}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-xl px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                    >
                      Aplicar Cor
                    </button>
                  </div>
                </div>

                {/* Compact Corporate Swatches */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {PRESET_PALETTES.map((preset) => {
                    const isActive = activePalette.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPalette(preset)}
                        title={preset.name}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[var(--primary-color)] bg-[var(--brand-soft-tint)] text-[var(--text-primary)] ring-1 ring-[var(--primary-color)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/60 shrink-0"
                          style={{ backgroundColor: preset.primary }}
                        />
                        <span className="truncate max-w-[110px]">{preset.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </form>
            </div>
          </div>

          {/* Overdue Tolerance Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Tolerância de Atraso
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Os alertas visuais e notificações de atraso são emitidos somente após o prazo previsto mais a tolerância abaixo.
              </p>
            </div>

            <form onSubmit={handleSaveTolerance} className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="grid grid-cols-3 gap-3 flex-1 max-w-md">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Dias</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    required
                    value={toleranceDays}
                    onChange={(e) => setToleranceDays(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-center font-mono text-base font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Horas</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    required
                    value={toleranceHours}
                    onChange={(e) => setToleranceHours(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-center font-mono text-base font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Minutos</label>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    required
                    value={toleranceMins}
                    onChange={(e) => setToleranceMins(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-center font-mono text-base font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                style={{ backgroundColor: 'var(--primary-color)' }}
                className="inline-flex min-h-[46px] items-center justify-center rounded-xl px-5 py-2 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                Salvar Tolerância
              </button>
            </form>
          </div>

          {/* Reservation Form Fields Configuration Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Campos do Formulário de Reserva (Solicitante)
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Escolha quais campos opcionais de identificação serão exibidos na tela de Nova Reserva. O campo Nome Completo é sempre obrigatório.
                </p>
              </div>
              <span className="rounded-md bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--brand-primary)]">
                Nome sempre obrigatório
              </span>
            </div>

            {(() => {
              const formCfg = state.reservationFormConfig ?? DEFAULT_RESERVATION_FORM_CONFIG;
              const toggleField = (field: keyof ReservationFormConfig) => {
                const nextCfg: ReservationFormConfig = {
                  ...formCfg,
                  [field]: !formCfg[field],
                };
                const res = keyVaultEngine.updateReservationFormConfig(nextCfg, adminLabel);
                if (res.ok) soundAlert.playSuccessChime();
                setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
              };
              const optionalFields: {
                key: keyof ReservationFormConfig;
                label: string;
                desc: string;
              }[] = [
                {
                  key: 'showTeams',
                  label: 'Teams',
                  desc: 'Contato corporativo (@usuario ou e-mail Teams)',
                },
                {
                  key: 'showPhone',
                  label: 'Telefone',
                  desc: 'Celular/ramal para contato em caso de atraso',
                },
                {
                  key: 'showDepartment',
                  label: 'Área / Departamento',
                  desc: 'Setor ou diretoria do solicitante',
                },
                {
                  key: 'showRegistration',
                  label: 'Matrícula',
                  desc: 'Código funcional e consulta em Minhas Chaves',
                },
              ];

              return (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {/* Mandatory Name Card (Locked) */}
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A]">Nome Completo</p>
                      <p className="text-[11px] text-slate-500">Campo fixo obrigatório</p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white">
                      Obrigatório
                    </span>
                  </div>

                  {optionalFields.map((item) => {
                    const enabled = formCfg[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleField(item.key)}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          enabled
                            ? 'border-[var(--brand-primary)]/40 bg-[var(--brand-soft-tint)]'
                            : 'border-slate-200 bg-slate-50/70 opacity-80'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0F172A]">{item.label}</p>
                          <p className="truncate text-[11px] text-slate-500">{item.desc}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                            enabled
                              ? 'bg-[var(--brand-primary)] text-white'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {enabled ? 'Visível' : 'Oculto'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* Mandatory QR Code Policy Card (Admin Privilege) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[var(--brand-primary)]" />
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Leitura Obrigatória de QR Code na Retirada e Devolução
                  </h2>
                  <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-primary)]">
                    Privilégio do Administrador
                  </span>
                </div>
                <p className="text-sm text-slate-500">
                  {requireQrForMovement
                    ? 'Ativada: operadores só podem liberar ou receber chaves após ler o QR Code anexado à chave, carregando automaticamente todos os dados do chaveiro.'
                    : 'Desativada: operadores podem realizar retiradas e recebimentos com ou sem leitura prévia do QR Code.'}
                </p>
              </div>

              <div
                role="group"
                aria-label="Exigência de QR Code na retirada e devolução"
                className="inline-grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 min-h-[44px] shrink-0"
              >
                <button
                  type="button"
                  onClick={() => handleToggleQrRequirement(true)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    requireQrForMovement
                      ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                  Obrigatório (Ativo)
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleQrRequirement(false)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    !requireQrForMovement
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  Opcional (Desativado)
                </button>
              </div>
            </div>
          </div>

          {/* Operator Page Visibility Card (Dashboard & Solicitante) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Eye className="h-5 w-5 text-[var(--brand-primary)]" />
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Exibição de Páginas no Acesso dos Operadores
                </h2>
                <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-primary)]">
                  Privilégio do Administrador
                </span>
              </div>
              <p className="text-sm text-slate-500">
                Defina se usuários com perfil <strong>Operador</strong> podem visualizar e acessar os módulos <strong>Dashboard</strong> e <strong>Solicitante</strong>. Por padrão, ambos permanecem desabilitados para manter o foco operacional direto no claviculário.
              </p>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {/* Dashboard toggle for Operators */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <LayoutDashboard className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                    <p className="text-sm font-bold text-[#0F172A]">Página Dashboard</p>
                  </div>
                  <p className="text-xs text-slate-500">
                    {operatorCanAccessDashboard
                      ? 'Visível para operadores no menu e no acesso após login.'
                      : 'Oculta para operadores (padrão do sistema).'}
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Exibição da página Dashboard para operadores"
                  className="inline-grid grid-cols-2 gap-1 rounded-xl bg-slate-200/75 p-1 min-h-[40px] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateOperatorPortalVisibility({
                        showDashboard: false,
                        showRequester: operatorCanAccessRequester,
                      })
                    }
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      !operatorCanAccessDashboard
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    Desabilitado
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateOperatorPortalVisibility({
                        showDashboard: true,
                        showRequester: operatorCanAccessRequester,
                      })
                    }
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      operatorCanAccessDashboard
                        ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    Habilitado
                  </button>
                </div>
              </div>

              {/* Solicitante toggle for Operators */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                    <p className="text-sm font-bold text-[#0F172A]">Página Solicitante</p>
                  </div>
                  <p className="text-xs text-slate-500">
                    {operatorCanAccessRequester
                      ? 'Visível para operadores autenticados no menu lateral.'
                      : 'Oculta para operadores autenticados (padrão do sistema).'}
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Exibição da página Solicitante para operadores"
                  className="inline-grid grid-cols-2 gap-1 rounded-xl bg-slate-200/75 p-1 min-h-[40px] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateOperatorPortalVisibility({
                        showDashboard: operatorCanAccessDashboard,
                        showRequester: false,
                      })
                    }
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      !operatorCanAccessRequester
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    Desabilitado
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateOperatorPortalVisibility({
                        showDashboard: operatorCanAccessDashboard,
                        showRequester: true,
                      })
                    }
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      operatorCanAccessRequester
                        ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    Habilitado
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Building Floors & Cabinets Structure Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[var(--brand-primary)]" />
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Estrutura de Prédios, Andares e Gabinetes
                </h2>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Configure os pavimentos do Edifício Sede, do Edifício Garagem (com praça de convivência) e os gabinetes do claviculário.
              </p>
            </div>

            <form onSubmit={handleSaveStructure} className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-3">
                {/* Edifício Sede */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
                  <p className="text-xs font-bold text-[#0F172A]">Edifício Sede</p>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Quantidade de Andares
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      required
                      value={structFloorCount}
                      onChange={(e) => setStructFloorCount(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-center font-mono text-base font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none tabular-nums"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={structIncludeGround}
                      onChange={(e) => setStructIncludeGround(e.target.checked)}
                      className="h-4 w-4 accent-[var(--brand-primary)]"
                    />
                    Incluir pavimento Térreo
                  </label>
                </div>

                {/* Edifício Garagem & Praça */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0F172A]">Edifício Garagem</p>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={structGarageEnabled}
                        onChange={(e) => setStructGarageEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[var(--brand-primary)]"
                      />
                      Ativo
                    </label>
                  </div>

                  {structGarageEnabled ? (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-500">
                          Pavimentos da Garagem
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          required
                          value={structGarageFloorCount}
                          onChange={(e) => setStructGarageFloorCount(e.target.value)}
                          className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-center font-mono text-base font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none tabular-nums"
                        />
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={structGarageTopPlaza}
                          onChange={(e) => setStructGarageTopPlaza(e.target.checked)}
                          className="h-4 w-4 accent-[var(--brand-primary)]"
                        />
                        Último pavimento é Praça (jardins/eventos)
                      </label>

                      {structGarageTopPlaza && (
                        <input
                          type="text"
                          value={structGaragePlazaLabel}
                          onChange={(e) => setStructGaragePlazaLabel(e.target.value)}
                          placeholder="Praça"
                          aria-label="Nome do último pavimento da garagem"
                          className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                        />
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Edifício Garagem desativado no momento. Marque &quot;Ativo&quot; para incluir seus pavimentos.
                    </p>
                  )}
                </div>

                {/* Gabinetes Eletrônicos */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
                  <p className="text-xs font-bold text-[#0F172A]">Gabinetes Eletrônicos</p>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Quantidade de Gabinetes (A–J)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      required
                      value={structCabinetCount}
                      onChange={(e) => setStructCabinetCount(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-center font-mono text-base font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none tabular-nums"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Defina a quantidade de slots de cada gabinete na seção abaixo.
                  </p>
                </div>
              </div>

              {previewCabinetIds.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0F172A]">
                      Quantidade de Slots por Gabinete
                    </p>
                    <span className="text-[11px] text-slate-500">
                      1 a 500 slots por gabinete
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {previewCabinetIds.map((cabId) => {
                      const defaultVal = structSlotsPerCab || '100';
                      const val = structCabinetSlots[cabId] ?? defaultVal;
                      return (
                        <div key={cabId} className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
                          <label
                            htmlFor={`cab-slots-${cabId}`}
                            className="mb-1.5 block text-xs font-bold text-slate-600 whitespace-nowrap"
                          >
                            Gabinete {cabId}
                          </label>
                          <input
                            id={`cab-slots-${cabId}`}
                            type="number"
                            min={1}
                            max={500}
                            required
                            value={val}
                            onChange={(e) =>
                              setStructCabinetSlots((prev) => ({
                                ...prev,
                                [cabId]: e.target.value,
                              }))
                            }
                            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-center font-mono text-sm font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none tabular-nums"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3">
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  Sede: {previewStructure.sedeFloors[0]} a{' '}
                  {previewStructure.sedeFloors[previewStructure.sedeFloors.length - 1]} (
                  {previewStructure.sedeFloors.length})
                  {structGarageEnabled && previewStructure.garageFloors.length > 0
                    ? ` · Garagem: ${previewStructure.garageFloors.length} pav.${structGarageTopPlaza ? ` (topo: ${structGaragePlazaLabel.trim() || 'Praça'})` : ''}`
                    : ''}
                  {' · '}Total: {previewStructure.allFloors.length} pavimentos · Gabinetes{' '}
                  {previewCabinetIds[0]}
                  {previewCabinetIds.length > 1
                    ? `–${previewCabinetIds[previewCabinetIds.length - 1]}`
                    : ''}{' '}
                  (
                  {previewCabinetIds.reduce((sum, cabId) => {
                    const custom = parseInt(structCabinetSlots[cabId] ?? '', 10);
                    const def = parseInt(structSlotsPerCab || '100', 10) || 100;
                    return sum + (!Number.isNaN(custom) && custom > 0 ? custom : def);
                  }, 0)}{' '}
                  slots)
                </span>

                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[var(--brand-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Salvar Estrutura
                </button>
              </div>
            </form>
          </div>

          {/* Logo-Extracted & Full Preset Palettes Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Cores Extraídas do Logotipo e Paletas Completas
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Aplique automaticamente os tons detectados no logotipo ou escolha um tema corporativo completo.
                </p>
              </div>
            </div>

            {/* Extracted Logo Colors */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Personalizar pelas Cores do Logotipo
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {state.companyLogo
                      ? 'Clique em qualquer cor detectada no seu logotipo para aplicá-la em todo o sistema.'
                      : 'Envie o logotipo da empresa acima para extrair automaticamente as cores da sua marca.'}
                  </p>
                </div>

                {state.companyLogo && state.logoExtractedColors && state.logoExtractedColors.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleApplyLogoColor(state.logoExtractedColors[0], 0)}
                    style={{ backgroundColor: 'var(--primary-color)' }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Aplicar Cor Principal do Logotipo
                  </button>
                )}
              </div>

              {state.companyLogo && state.logoExtractedColors && state.logoExtractedColors.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {state.logoExtractedColors.map((hex, index) => {
                    const previewPalette = buildPaletteFromHex(hex, 'Logotipo', 'logo');
                    const isSelected =
                      activePalette.source === 'logo' &&
                      activePalette.primary.toUpperCase() === previewPalette.primary.toUpperCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => handleApplyLogoColor(hex, index)}
                        className={`inline-flex items-center gap-2.5 rounded-xl border bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--primary-color)] ring-1 ring-[var(--primary-color)]'
                            : 'border-[var(--border-subtle)] hover:border-slate-300'
                        }`}
                      >
                        <span
                          className="h-6 w-6 rounded-lg border border-black/10 shrink-0"
                          style={{ backgroundColor: previewPalette.primary }}
                        />
                        <div>
                          <span className="block text-xs font-semibold text-[var(--text-primary)]">
                            {index === 0 ? 'Principal' : `Tom ${index + 1}`}
                          </span>
                          <span className="block font-mono text-[11px] text-[var(--text-secondary)]">
                            {hex}
                          </span>
                        </div>
                        {isSelected && (
                          <Check className="h-4 w-4 text-[var(--primary-color)] ml-1" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Preset Palettes Grid */}
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {PRESET_PALETTES.map((preset) => {
                const isActive = activePalette.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPalette(preset)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[var(--primary-color)] bg-[var(--brand-soft-tint)] ring-1 ring-[var(--primary-color)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-app)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex -space-x-1.5 shrink-0">
                        <span
                          className="h-6 w-6 rounded-full border border-white shadow-xs"
                          style={{ backgroundColor: preset.primary }}
                        />
                        <span
                          className="h-6 w-6 rounded-full border border-white shadow-xs"
                          style={{ backgroundColor: preset.hover }}
                        />
                        <span
                          className="h-6 w-6 rounded-full border border-slate-200 shadow-xs"
                          style={{ backgroundColor: preset.soft }}
                        />
                      </div>
                      <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {preset.name}
                      </span>
                    </div>

                    {isActive && (
                      <Check className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 8: Data & Backup (Excel/CSV Bulk Import + Bulk Delete + JSON Backup/Restore) */}
      {section === 'data-backup' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Database className="h-5 w-5 text-[var(--primary-color)]" />
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Dados e Backup
                  </h2>
                </div>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Cadastre chaves em lote via planilha Excel (.xlsx / .xls) ou CSV sem duplicar códigos, exclua todas as chaves de uma vez ou salve/restaure snapshots em JSON.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-muted)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap shrink-0">
                {state.keys.length} chaves · {state.reservations.length} reservas
              </span>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {/* Action 1: Baixar Modelo Excel (.xlsx) */}
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-5">
                <div className="space-y-2">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--primary-color)]">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Baixar Modelo Excel (.xlsx)
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Gera uma planilha Excel pronta com aba de exemplo e aba de instruções para{' '}
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      Código, Sala, Andar, Setor, Crítica
                    </span>{' '}
                    (+ Gabinete/Slot opcionais).
                  </p>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleDownloadExcelTemplate}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    Baixar Modelo Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="w-full text-center text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--primary-color)] cursor-pointer"
                  >
                    Ou baixar modelo alternativo em CSV
                  </button>
                </div>
              </div>

              {/* Action 2: Importar Chaves via Excel (.xlsx / .xls / .csv) */}
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-5">
                <div className="space-y-2">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--primary-color)]">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                      Importar Planilha Excel
                    </h3>
                    <HelpTooltip
                      title="Cadastro em Lote via Excel"
                      text="Aceita arquivos .xlsx, .xls ou .csv com Código, Sala, Andar, Setor e Crítica (Sim/Não). Se Gabinete/Slot estiverem vazios, o sistema aloca automaticamente nos próximos ganchos livres."
                    />
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Lê arquivos Excel (.xlsx / .xls) ou CSV, atribui gabinete e slot livres automaticamente e ignora códigos já existentes.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => spreadsheetImportInputRef.current?.click()}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
                >
                  <FileUp className="h-4 w-4 shrink-0" />
                  Importar Excel (.xlsx / .xls)
                </button>
              </div>

              {/* Action 3: Exportar / Restaurar Backup (JSON) */}
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-5">
                <div className="space-y-2">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--primary-color)]">
                    <HardDriveDownload className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Exportar / Restaurar Backup (JSON)
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Salve uma cópia integral de chaves, equipe, reservas, ocorrências e trilha de auditoria em JSON ou restaure um backup anterior.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportBackupJson}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handleExportBackupJson}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
                  >
                    <HardDriveDownload className="h-3.5 w-3.5 shrink-0" />
                    Exportar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] whitespace-nowrap cursor-pointer"
                  >
                    <FileUp className="h-3.5 w-3.5 shrink-0" />
                    Restaurar JSON
                  </button>
                </div>
              </div>
            </div>

            {batchImportReport && (
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  batchImportReport.ok
                    ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                    : 'border-amber-200 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/30'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      Resultado da Importação em Lote ({batchImportReport.sourceLabel})
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {batchImportReport.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBatchImportReport(null)}
                    aria-label="Fechar resumo da importação"
                    className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {batchImportReport.skippedDuplicates.length > 0 && (
                  <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Códigos duplicados ignorados ({batchImportReport.skippedDuplicates.length}):
                    </span>{' '}
                    {batchImportReport.skippedDuplicates.slice(0, 12).join(', ')}
                    {batchImportReport.skippedDuplicates.length > 12 ? '...' : ''}
                  </p>
                )}

                {batchImportReport.errors.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-red-600 dark:text-red-400">
                    {batchImportReport.errors.slice(0, 6).map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                    {batchImportReport.errors.length > 6 && (
                      <li>... e mais {batchImportReport.errors.length - 6} ocorrência(s).</li>
                    )}
                  </ul>
                )}
              </div>
            )}

            {/* Danger Zone: Excluir Todas as Chaves */}
            <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/60 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/60 dark:bg-red-950/30">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[#DC2626] dark:text-red-300">
                  Exclusão Total do Inventário de Chaves
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Remove todas as {state.keys.length} chave(s) cadastradas no claviculário de uma só vez (ideal antes de subir uma nova planilha Excel limpa). A ação exige confirmação explícita.
                </p>
              </div>
              <button
                type="button"
                disabled={state.keys.length === 0}
                onClick={() => setPendingConfirm({ kind: 'delete-all-keys' })}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                Excluir Todas as Chaves ({state.keys.length})
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Operator Modal */}
      {opModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {editingOpId ? 'Editar Operador e Escala' : 'Novo Operador e Escala'}
              </h2>
              <button
                type="button"
                onClick={() => setOpModalOpen(false)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveOperator}
              noValidate
              className="mt-4 max-h-[78dvh] overflow-y-auto pr-1 space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="op-fullname" className="mb-1 block text-xs font-semibold text-slate-600">
                    Nome Completo *
                  </label>
                  <input
                    id="op-fullname"
                    type="text"
                    required
                    value={opForm.fullName}
                    onChange={(e) => {
                      setOpForm({ ...opForm, fullName: e.target.value });
                      if (opFieldErrors.fullName) {
                        setOpFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                      }
                    }}
                    onBlur={() => validateOpSingleField('fullName', opForm.fullName)}
                    placeholder="Nome e sobrenome"
                    aria-invalid={Boolean(opFieldErrors.fullName)}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                      opFieldErrors.fullName
                        ? 'border-red-400 focus:border-[#DC2626]'
                        : 'border-slate-200 focus:border-[var(--brand-primary)]'
                    }`}
                  />
                  {opFieldErrors.fullName && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{opFieldErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="op-email" className="mb-1 block text-xs font-semibold text-slate-600">
                    E-mail (Opcional)
                  </label>
                  <input
                    id="op-email"
                    type="email"
                    value={opForm.email}
                    onChange={(e) => {
                      setOpForm({ ...opForm, email: e.target.value });
                      if (opFieldErrors.email) {
                        setOpFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    onBlur={() => validateOpSingleField('email', opForm.email)}
                    placeholder="nome@empresa.com.br"
                    aria-invalid={Boolean(opFieldErrors.email)}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                      opFieldErrors.email
                        ? 'border-red-400 focus:border-[#DC2626]'
                        : 'border-slate-200 focus:border-[var(--brand-primary)]'
                    }`}
                  />
                  {opFieldErrors.email && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{opFieldErrors.email}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="op-reg" className="mb-1 block text-xs font-semibold text-slate-600">
                    Matrícula *
                  </label>
                  <input
                    id="op-reg"
                    type="text"
                    required
                    value={opForm.registration}
                    onChange={(e) => {
                      setOpForm({ ...opForm, registration: e.target.value.toUpperCase() });
                      if (opFieldErrors.registration) {
                        setOpFieldErrors((prev) => ({ ...prev, registration: undefined }));
                      }
                    }}
                    onBlur={() => validateOpSingleField('registration', opForm.registration)}
                    placeholder="Ex: OP-3012"
                    aria-invalid={Boolean(opFieldErrors.registration)}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                      opFieldErrors.registration
                        ? 'border-red-400 focus:border-[#DC2626]'
                        : 'border-slate-200 focus:border-[var(--brand-primary)]'
                    }`}
                  />
                  {opFieldErrors.registration && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                      {opFieldErrors.registration}
                    </p>
                  )}
                </div>

                <div className="min-w-0">
                  <label htmlFor="op-role-title" className="mb-1 block text-xs font-semibold text-slate-600">
                    Função
                  </label>
                  <input
                    id="op-role-title"
                    type="text"
                    value={opForm.roleTitle}
                    onChange={(e) => setOpForm({ ...opForm, roleTitle: e.target.value })}
                    placeholder="Ex: Porteiro, Supervisor, Técnico"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="op-role" className="mb-1 block text-xs font-semibold text-slate-600">
                    Perfil de Acesso *
                  </label>
                  <select
                    id="op-role"
                    value={opForm.role}
                    onChange={(e) =>
                      setOpForm({ ...opForm, role: e.target.value as OperatorAccessRole })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm font-semibold text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                  >
                    <option value="Operador">Operador</option>
                    <option value="Administrador">Administrador</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label htmlFor="op-pin" className="mb-1 block text-xs font-semibold text-slate-600">
                    Senha de Acesso (Auto) *
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="op-pin"
                      type="text"
                      maxLength={32}
                      required
                      value={opForm.pin}
                      onChange={(e) => {
                        setOpForm({ ...opForm, pin: e.target.value.replace(/\s/g, '') });
                        if (opFieldErrors.pin) {
                          setOpFieldErrors((prev) => ({ ...prev, pin: undefined }));
                        }
                      }}
                      onBlur={() => validateOpSingleField('pin', opForm.pin)}
                      placeholder="Ex: Clv@4829"
                      aria-invalid={Boolean(opFieldErrors.pin)}
                      className={`min-h-[44px] min-w-0 flex-1 rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                        opFieldErrors.pin
                          ? 'border-red-400 focus:border-[#DC2626]'
                          : 'border-slate-200 focus:border-[var(--brand-primary)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setOpForm((prev) => ({ ...prev, pin: generateOperatorPassword() }));
                        setOpFieldErrors((prev) => ({ ...prev, pin: undefined }));
                      }}
                      title="Gerar nova senha automaticamente"
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Gerar
                    </button>
                  </div>
                  {opFieldErrors.pin && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{opFieldErrors.pin}</p>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <WorkScheduleEditor
                  value={opForm.workSchedule}
                  onChange={(nextSchedule) =>
                    setOpForm({
                      ...opForm,
                      workSchedule: nextSchedule,
                      shift: formatScheduleSummary(nextSchedule),
                    })
                  }
                  isAdminUser={opForm.role === 'Administrador'}
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opForm.active}
                  onChange={(e) => setOpForm({ ...opForm, active: e.target.checked })}
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                Cadastro ativo
              </label>

              {opFormError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  {opFormError}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setOpModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Key Modal */}
      {keyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {editingKeyId ? 'Editar Chave' : 'Nova Chave'}
              </h2>
              <button
                type="button"
                onClick={() => setKeyModalOpen(false)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveKey} noValidate className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="key-code" className="mb-1 block text-xs font-semibold text-slate-600">
                    Código *
                  </label>
                  <input
                    id="key-code"
                    type="text"
                    required
                    value={newKeyForm.code}
                    onChange={(e) => {
                      const nextCode = e.target.value.toUpperCase();
                      const match = /^(?:CH-)?(\d+)$/i.exec(nextCode.trim());
                      if (!editingKeyId && match) {
                        const parsedSlot = Number.parseInt(match[1], 10);
                        if (Number.isFinite(parsedSlot) && parsedSlot >= 1 && parsedSlot <= 2000) {
                          const oldAutoRfid = `RF-${(0x884000 + newKeyForm.slot * 37).toString(16).toUpperCase()}`;
                          setNewKeyForm({
                            ...newKeyForm,
                            code: nextCode,
                            slot: parsedSlot,
                            cabinet: getCabinetBySlot(parsedSlot, structureConfig),
                            rfidTag:
                              newKeyForm.rfidTag === oldAutoRfid
                                ? `RF-${(0x884000 + parsedSlot * 37).toString(16).toUpperCase()}`
                                : newKeyForm.rfidTag,
                          });
                        } else {
                          setNewKeyForm({ ...newKeyForm, code: nextCode });
                        }
                      } else {
                        setNewKeyForm({ ...newKeyForm, code: nextCode });
                      }
                      if (keyFieldErrors.code) {
                        setKeyFieldErrors((prev) => ({ ...prev, code: undefined }));
                      }
                    }}
                    onBlur={() => validateKeySingleField('code', newKeyForm.code)}
                    placeholder="CH-045"
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm font-semibold focus:bg-white focus:outline-none ${
                      keyFieldErrors.code
                        ? 'border-red-400 focus:border-[#DC2626]'
                        : 'border-slate-200 focus:border-[var(--brand-primary)]'
                    }`}
                  />
                  {keyFieldErrors.code && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{keyFieldErrors.code}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="key-rfid" className="mb-1 block text-xs font-semibold text-slate-600">
                    Tag RFID *
                  </label>
                  <input
                    id="key-rfid"
                    type="text"
                    required
                    value={newKeyForm.rfidTag}
                    onChange={(e) => {
                      setNewKeyForm({ ...newKeyForm, rfidTag: e.target.value.toUpperCase() });
                      if (keyFieldErrors.rfidTag) {
                        setKeyFieldErrors((prev) => ({ ...prev, rfidTag: undefined }));
                      }
                    }}
                    onBlur={() => validateKeySingleField('rfidTag', newKeyForm.rfidTag)}
                    placeholder="RF-884000"
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm font-semibold focus:bg-white focus:outline-none ${
                      keyFieldErrors.rfidTag
                        ? 'border-red-400 focus:border-[#DC2626]'
                        : 'border-slate-200 focus:border-[var(--brand-primary)]'
                    }`}
                  />
                  {keyFieldErrors.rfidTag && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                      {keyFieldErrors.rfidTag}
                    </p>
                  )}
                </div>

                <select
                  value={newKeyForm.cabinet}
                  disabled={Boolean(editingKeyId)}
                  onChange={(e) => {
                    const nextCab = e.target.value as CabinetId;
                    const suggestedSlot = findFirstFreeSlot(nextCab);
                    const oldAutoRfid = `RF-${(0x884000 + newKeyForm.slot * 37).toString(16).toUpperCase()}`;
                    const isAutoCode =
                      !newKeyForm.code.trim() || /^(?:CH-)?\d+$/i.test(newKeyForm.code.trim());
                    setNewKeyForm({
                      ...newKeyForm,
                      cabinet: nextCab,
                      slot: suggestedSlot,
                      code: isAutoCode ? `CH-${suggestedSlot}` : newKeyForm.code,
                      rfidTag:
                        newKeyForm.rfidTag === oldAutoRfid
                          ? `RF-${(0x884000 + suggestedSlot * 37).toString(16).toUpperCase()}`
                          : newKeyForm.rfidTag,
                    });
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold focus:border-[var(--brand-primary)] focus:outline-none disabled:opacity-60"
                >
                  {cabinetIds.map((cabId) => (
                    <option key={cabId} value={cabId}>
                      Gabinete {cabId}
                    </option>
                  ))}
                </select>
                <div>
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    required
                    disabled={Boolean(editingKeyId)}
                    value={newKeyForm.slot}
                    onChange={(e) => {
                      const nextSlot = Number(e.target.value);
                      const oldAutoRfid = `RF-${(0x884000 + newKeyForm.slot * 37).toString(16).toUpperCase()}`;
                      const isAutoCode =
                        !newKeyForm.code.trim() || /^(?:CH-)?\d+$/i.test(newKeyForm.code.trim());
                      if (Number.isFinite(nextSlot) && nextSlot >= 1 && nextSlot <= 2000) {
                        setNewKeyForm({
                          ...newKeyForm,
                          slot: nextSlot,
                          cabinet: getCabinetBySlot(nextSlot, structureConfig),
                          code: isAutoCode ? `CH-${nextSlot}` : newKeyForm.code,
                          rfidTag:
                            newKeyForm.rfidTag === oldAutoRfid
                              ? `RF-${(0x884000 + nextSlot * 37).toString(16).toUpperCase()}`
                              : newKeyForm.rfidTag,
                        });
                      } else {
                        setNewKeyForm({ ...newKeyForm, slot: nextSlot });
                      }
                      if (keyFieldErrors.slot) {
                        setKeyFieldErrors((prev) => ({ ...prev, slot: undefined }));
                      }
                    }}
                    placeholder="Slot"
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm font-semibold focus:bg-white focus:outline-none disabled:opacity-60 ${
                      keyFieldErrors.slot
                        ? 'border-red-400 focus:border-[#DC2626]'
                        : 'border-slate-200 focus:border-[var(--brand-primary)]'
                    }`}
                  />
                  {keyFieldErrors.slot && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{keyFieldErrors.slot}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="key-name" className="mb-1 block text-xs font-semibold text-slate-600">
                  Nome / Descrição da Sala *
                </label>
                <input
                  id="key-name"
                  type="text"
                  required
                  value={newKeyForm.name}
                  onChange={(e) => {
                    setNewKeyForm({ ...newKeyForm, name: e.target.value });
                    if (keyFieldErrors.name) {
                      setKeyFieldErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                  onBlur={() => validateKeySingleField('name', newKeyForm.name)}
                  placeholder="Ex: Sala de Reuniões A"
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 text-sm focus:bg-white focus:outline-none ${
                    keyFieldErrors.name
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {keyFieldErrors.name && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{keyFieldErrors.name}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newKeyForm.floor}
                  onChange={(e) => setNewKeyForm({ ...newKeyForm, floor: e.target.value as FloorName })}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold focus:border-[var(--brand-primary)] focus:outline-none"
                >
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
                <div>
                  <input
                    type="text"
                    required
                    value={newKeyForm.sector}
                    onChange={(e) => {
                      setNewKeyForm({ ...newKeyForm, sector: e.target.value });
                      if (keyFieldErrors.sector) {
                        setKeyFieldErrors((prev) => ({ ...prev, sector: undefined }));
                      }
                    }}
                    onBlur={() => validateKeySingleField('sector', newKeyForm.sector)}
                    placeholder="Setor *"
                    className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 text-sm focus:bg-white focus:outline-none ${
                      keyFieldErrors.sector
                        ? 'border-red-400 focus:border-[#DC2626]'
                        : 'border-slate-200 focus:border-[var(--brand-primary)]'
                    }`}
                  />
                  {keyFieldErrors.sector && (
                    <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                      {keyFieldErrors.sector}
                    </p>
                  )}
                </div>
              </div>

              <div
                className={`space-y-3 rounded-xl border p-3.5 transition-colors ${
                  newKeyForm.isCritical
                    ? 'border-amber-400 bg-amber-50/80 dark:border-amber-700 dark:bg-amber-950/40'
                    : 'border-slate-200 bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-start gap-3 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newKeyForm.isCritical}
                      onChange={(e) =>
                        setNewKeyForm({ ...newKeyForm, isCritical: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 accent-amber-600"
                    />
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                        Chave Crítica / Acesso Restrito
                      </span>
                      <span className="block text-[11px] text-slate-500 leading-snug">
                        Exibe selo de proteção e exige que o operador informe o Motivo / Ordem de Serviço antes da liberação.
                      </span>
                    </div>
                  </label>
                  <HelpTooltip
                    title="Chave Crítica / Acesso Restrito"
                    text="Ative para cofres, salas de servidores, subestações ou locais sensíveis. Você também pode restringir quem pode reservar ou retirar esta chave."
                  />
                </div>

                {newKeyForm.isCritical && (
                  <div className="space-y-2.5 border-t border-amber-200/80 pt-2.5 dark:border-amber-800/60">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-amber-900 dark:text-amber-200">
                        Quem pode reservar e retirar esta chave?
                      </label>
                      <select
                        value={newKeyForm.restrictedAccessMode}
                        onChange={(e) =>
                          setNewKeyForm({
                            ...newKeyForm,
                            restrictedAccessMode: e.target.value as RestrictedAccessMode,
                          })
                        }
                        className="min-h-[36px] w-full rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-amber-500 focus:outline-none cursor-pointer"
                      >
                        <option value="all">Qualquer solicitante (exige apenas Motivo / OS)</option>
                        <option value="technicians_only">Somente Técnicos cadastrados</option>
                        <option value="authorized_list">Somente pessoas autorizadas na lista abaixo</option>
                      </select>
                    </div>

                    {newKeyForm.restrictedAccessMode === 'authorized_list' && (
                      <div className="space-y-2 rounded-lg border border-amber-200 bg-white/90 p-2.5">
                        <div className="grid gap-1.5 sm:grid-cols-12">
                          <input
                            type="text"
                            value={authPersonDraft.fullName}
                            onChange={(e) =>
                              setAuthPersonDraft({ ...authPersonDraft, fullName: e.target.value })
                            }
                            placeholder="Nome completo *"
                            className="sm:col-span-5 min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#0F172A] focus:border-amber-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={authPersonDraft.registration}
                            onChange={(e) =>
                              setAuthPersonDraft({
                                ...authPersonDraft,
                                registration: e.target.value.toUpperCase(),
                              })
                            }
                            placeholder="Matrícula *"
                            className="sm:col-span-3 min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-[#0F172A] focus:border-amber-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={authPersonDraft.roleTitle}
                            onChange={(e) =>
                              setAuthPersonDraft({ ...authPersonDraft, roleTitle: e.target.value })
                            }
                            placeholder="Função (opcional)"
                            className="sm:col-span-3 min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#0F172A] focus:border-amber-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const name = authPersonDraft.fullName.trim().replace(/\s+/g, ' ');
                              const reg = authPersonDraft.registration.trim().toUpperCase();
                              if (name.length < 2 || !reg) return;
                              const already = newKeyForm.authorizedPeople.some(
                                (p) => p.registration.toUpperCase() === reg,
                              );
                              if (already) return;
                              setNewKeyForm((prev) => ({
                                ...prev,
                                authorizedPeople: [
                                  ...prev.authorizedPeople,
                                  {
                                    id: `auth-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                    fullName: name,
                                    registration: reg,
                                    roleTitle: authPersonDraft.roleTitle.trim() || undefined,
                                  },
                                ],
                              }));
                              setAuthPersonDraft({ fullName: '', registration: '', roleTitle: '' });
                            }}
                            className="sm:col-span-1 min-h-[34px] rounded-lg bg-amber-600 px-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
                            title="Adicionar autorizado"
                          >
                            +
                          </button>
                        </div>

                        {(state.technicians ?? DEFAULT_TECHNICIANS).filter((t) => t.active).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span className="text-[10px] font-semibold text-slate-500">
                              Adicionar técnico:
                            </span>
                            {(state.technicians ?? DEFAULT_TECHNICIANS)
                              .filter(
                                (t) =>
                                  t.active &&
                                  !newKeyForm.authorizedPeople.some(
                                    (p) => p.registration.toUpperCase() === t.registration.toUpperCase(),
                                  ),
                              )
                              .slice(0, 6)
                              .map((tech) => (
                                <button
                                  key={tech.id}
                                  type="button"
                                  onClick={() =>
                                    setNewKeyForm((prev) => ({
                                      ...prev,
                                      authorizedPeople: [
                                        ...prev.authorizedPeople,
                                        {
                                          id: `auth-${tech.id}`,
                                          fullName: tech.fullName,
                                          registration: tech.registration,
                                          roleTitle: tech.roleTitle,
                                        },
                                      ],
                                    }))
                                  }
                                  className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:border-amber-400 hover:bg-amber-50 cursor-pointer"
                                >
                                  + {tech.fullName.split(' ')[0]} ({tech.registration})
                                </button>
                              ))}
                          </div>
                        )}

                        {newKeyForm.authorizedPeople.length === 0 ? (
                          <p className="text-[11px] text-amber-700">
                            Nenhuma pessoa adicionada. Cadastre pelo menos 1 autorizado acima.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {newKeyForm.authorizedPeople.map((person) => (
                              <span
                                key={person.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900"
                              >
                                <span>
                                  {person.fullName} ({person.registration}
                                  {person.roleTitle ? ` · ${person.roleTitle}` : ''})
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNewKeyForm((prev) => ({
                                      ...prev,
                                      authorizedPeople: prev.authorizedPeople.filter(
                                        (p) => p.id !== person.id,
                                      ),
                                    }))
                                  }
                                  className="text-amber-700 hover:text-red-600 cursor-pointer"
                                  aria-label={`Remover ${person.fullName}`}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div
                className={`space-y-2.5 rounded-xl border p-3.5 transition-colors ${
                  newKeyForm.hasSpareKey
                    ? 'border-teal-400 bg-teal-50/75 dark:border-teal-700 dark:bg-teal-950/35'
                    : 'border-slate-200 bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-start gap-3 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newKeyForm.hasSpareKey}
                      onChange={(e) =>
                        setNewKeyForm({ ...newKeyForm, hasSpareKey: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 accent-teal-600"
                    />
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <Lock className="h-3.5 w-3.5 text-teal-600" />
                        Possui Chave Reserva no Cofre (+R)
                      </span>
                      <span className="block text-[11px] text-slate-500 leading-snug">
                        Controla uma cópia reserva guardada no Cofre para emergências ou promoção automática após perda, sem duplicar ganchos no mapa.
                      </span>
                    </div>
                  </label>
                  <HelpTooltip
                    title="Chave Reserva no Cofre"
                    text="Exibe o micro-selo +R no gancho desta chave. Permite registrar retirada emergencial do Cofre ou promover a reserva para principal em caso de extravio."
                  />
                </div>

                {newKeyForm.hasSpareKey && (
                  <div>
                    <label
                      htmlFor="key-spare-location"
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      Localização no Cofre (Opcional)
                    </label>
                    <input
                      id="key-spare-location"
                      type="text"
                      value={newKeyForm.spareVaultLocation}
                      onChange={(e) =>
                        setNewKeyForm({ ...newKeyForm, spareVaultLocation: e.target.value })
                      }
                      placeholder="Ex: Cofre · Gaveta 01 / Envelope A"
                      className="min-h-[38px] w-full rounded-lg border border-teal-300 bg-white px-3 text-xs font-medium text-[#0F172A] focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Bundle Keys (Molho) */}
              <div className="space-y-2 rounded-xl border border-indigo-200/80 bg-indigo-50/55 p-3.5 dark:border-indigo-800/70 dark:bg-indigo-950/25">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                      <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                      Molho / Múltiplas Chaves neste Gancho (Opcional)
                    </span>
                    <span className="block text-[11px] text-slate-500 leading-snug">
                      Ex.: quadros elétricos na mesma argola. Qualquer nome listado aqui acende o LED na busca e aparece na conferência de devolução.
                    </span>
                  </div>
                  <HelpTooltip
                    title="Molho com Várias Chaves (×N)"
                    text="Adicione cada chave presa nesta argola (ex.: QGBT Principal, QDC Iluminação). Você pode separar várias de uma vez com ponto e vírgula (;)."
                  />
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={bundleDraft}
                    onChange={(e) => setBundleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddBundleItems();
                      }
                    }}
                    placeholder="Ex: QGBT Principal; QDC Iluminação..."
                    className="min-h-[36px] flex-1 rounded-lg border border-indigo-200 bg-white px-3 text-xs text-[#0F172A] focus:border-indigo-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddBundleItems}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar
                  </button>
                </div>

                {newKeyForm.bundleKeys.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {newKeyForm.bundleKeys.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-900"
                      >
                        {item}
                        <button
                          type="button"
                          onClick={() =>
                            setNewKeyForm((prev) => ({
                              ...prev,
                              bundleKeys: prev.bundleKeys.filter((b) => b !== item),
                            }))
                          }
                          aria-label={`Remover ${item} do molho`}
                          className="text-indigo-500 hover:text-red-600 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {keyFormError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  {keyFormError}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setKeyModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                >
                  {editingKeyId ? 'Atualizar Chave' : 'Salvar Chave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <KeyQrTagModal
        isOpen={Boolean(qrModalKeys && qrModalKeys.length > 0)}
        keys={qrModalKeys ?? []}
        companyLogo={state.companyLogo}
        companyName={state.companyName}
        showCompanyName={state.showCompanyName}
        onClose={() => setQrModalKeys(null)}
      />

      <KeyHistoryDrawer
        isOpen={Boolean(historyKey)}
        keyItem={historyKey}
        state={state}
        onClose={() => setHistoryKeyId(null)}
      />

      <OperatorScheduleModal
        isOpen={Boolean(scheduleModalOperator) || bulkScheduleModalOpen}
        operator={scheduleModalOperator}
        bulkOperators={bulkScheduleModalOpen ? selectedBulkOperators : []}
        adminLabel={adminLabel}
        onClose={() => {
          setScheduleModalOperator(null);
          setBulkScheduleModalOpen(false);
        }}
        onSaved={(msg) => {
          setFeedback({ type: 'success', text: msg });
          setBulkSelectedOperatorIds([]);
        }}
      />

      <ConfirmActionModal
        isOpen={pendingConfirm !== null}
        title={
          pendingConfirm?.kind === 'delete-all-keys'
            ? `Excluir todas as ${state.keys.length} chaves?`
            : pendingConfirm?.kind === 'delete-key'
              ? `Excluir chave ${pendingConfirm.key.code}?`
              : pendingConfirm?.kind === 'delete-operator'
                ? `Excluir operador ${pendingConfirm.operator.fullName}?`
                : pendingConfirm?.kind === 'delete-technician'
                  ? `Excluir técnico ${pendingConfirm.tech.fullName}?`
                  : pendingConfirm?.kind === 'delete-loss'
                  ? `Excluir perda ${pendingConfirm.loss.oldKeyCode} → ${pendingConfirm.loss.newKeyCode}?`
                  : pendingConfirm?.kind === 'lgpd-anonymize-expired'
                    ? 'Anonimizar reservas expiradas (LGPD)?'
                    : pendingConfirm?.kind === 'lgpd-anonymize-subject'
                      ? `Anonimizar dados de "${pendingConfirm.query}"?`
                      : pendingConfirm?.kind === 'clear-movement-history'
                        ? 'Limpar todo o histórico de movimentações?'
                        : 'Remover logotipo da empresa?'
        }
        description={
          pendingConfirm?.kind === 'delete-all-keys'
            ? 'Esta ação removerá permanentemente todas as chaves cadastradas no claviculário.'
            : pendingConfirm?.kind === 'delete-key'
              ? `Deseja realmente excluir a chave ${pendingConfirm.key.code} (${pendingConfirm.key.name} · ${pendingConfirm.key.cabinet} ${pendingConfirm.key.slotFormatted})?`
              : pendingConfirm?.kind === 'delete-operator'
                ? `Deseja realmente remover ${pendingConfirm.operator.fullName} (Matrícula ${pendingConfirm.operator.registration}) da equipe?`
                : pendingConfirm?.kind === 'delete-technician'
                  ? `Deseja realmente remover o técnico ${pendingConfirm.tech.fullName} (${pendingConfirm.tech.registration} · ${pendingConfirm.tech.roleTitle})?`
                  : pendingConfirm?.kind === 'delete-loss'
                  ? `Deseja realmente excluir o registro de perda do Slot ${pendingConfirm.loss.slotFormatted} (${pendingConfirm.loss.keyName})?`
                  : pendingConfirm?.kind === 'lgpd-anonymize-expired'
                    ? `Serão anonimizados os dados pessoais de todas as reservas encerradas há mais de ${state.lgpdSettings?.retentionDays ?? DEFAULT_LGPD_RETENTION_DAYS} dias.`
                    : pendingConfirm?.kind === 'lgpd-anonymize-subject'
                      ? `Os dados pessoais (nome, matrícula, e-mail, telefone e setor) vinculados a "${pendingConfirm.query}" serão anonimizados permanentemente.`
                      : pendingConfirm?.kind === 'clear-movement-history'
                        ? 'Esta ação apagará permanentemente todo o histórico de auditoria e todas as movimentações já encerradas do sistema.'
                        : 'Deseja realmente remover o logotipo personalizado e restaurar o emblema padrão ClaviTech?'
        }
        details={
          pendingConfirm?.kind === 'delete-all-keys'
            ? [
                `${state.keys.length} chave(s) serão removidas do inventário imediatamente.`,
                ...(activeOpenReservationsForKeysCount > 0
                  ? [
                      `${activeOpenReservationsForKeysCount} reserva(s)/empréstimo(s) em aberto serão encerrados automaticamente.`,
                    ]
                  : []),
                'A exclusão ficará registrada na trilha de auditoria. Recomendamos exportar um backup JSON antes se desejar restaurar depois.',
              ]
            : pendingConfirm?.kind === 'delete-key'
              ? [
                  'O gancho físico ficará vago para alocação de outra chave.',
                  'O histórico de auditoria anterior continuará preservado para consulta.',
                ]
              : pendingConfirm?.kind === 'delete-operator'
                ? [
                    'O usuário perderá imediatamente o acesso ao sistema com este PIN.',
                  ]
                : pendingConfirm?.kind === 'delete-loss'
                  ? [
                      `A chave substituta (${pendingConfirm.loss.newKeyCode}) será revertida para o código original ${pendingConfirm.loss.oldKeyCode} (${pendingConfirm.loss.oldRfidTag}).`,
                      'A exclusão e a reversão ficarão registradas na trilha de auditoria.',
                    ]
                  : pendingConfirm?.kind === 'lgpd-anonymize-expired' ||
                      pendingConfirm?.kind === 'lgpd-anonymize-subject'
                    ? [
                        'O histórico técnico das chaves (código, gabinete, slot e horários) continuará preservado.',
                        'Esta ação é irreversível e será registrada no Log de Auditoria.',
                      ]
                    : pendingConfirm?.kind === 'clear-movement-history'
                      ? [
                          `${state.auditLogs.length} registro(s) de auditoria serão excluídos.`,
                          `${state.reservations.filter((r) => r.status !== 'Aprovada' && r.status !== 'Em Uso' && r.status !== 'Atrasada').length} movimentação(ões) encerrada(s) (devolvidas/canceladas/expiradas) serão removidas.`,
                          'Reservas e chaves atualmente Em Uso, Aprovadas ou Atrasadas permanecem intactas.',
                        ]
                      : undefined
        }
        confirmLabel={
          pendingConfirm?.kind === 'delete-all-keys'
            ? `Sim, Excluir Todas (${state.keys.length})`
            : pendingConfirm?.kind === 'remove-logo'
              ? 'Sim, Remover Logotipo'
              : pendingConfirm?.kind === 'delete-loss'
                ? 'Sim, Excluir e Reverter'
                : pendingConfirm?.kind === 'lgpd-anonymize-expired' ||
                    pendingConfirm?.kind === 'lgpd-anonymize-subject'
                  ? 'Sim, Anonimizar'
                  : pendingConfirm?.kind === 'clear-movement-history'
                    ? 'Sim, Limpar Tudo'
                    : 'Sim, Excluir'
        }
        cancelLabel="Cancelar"
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          if (!pendingConfirm) return;
          if (pendingConfirm.kind === 'delete-key') {
            executeDeleteKey(pendingConfirm.key.id);
          } else if (pendingConfirm.kind === 'delete-all-keys') {
            executeDeleteAllKeys();
          } else if (pendingConfirm.kind === 'delete-operator') {
            executeDeleteOperator(pendingConfirm.operator);
          } else if (pendingConfirm.kind === 'delete-technician') {
            const res = keyVaultEngine.deleteTechnician(pendingConfirm.tech.id, adminLabel);
            if (res.ok) soundAlert.playSuccessChime();
            setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
            setPendingConfirm(null);
          } else if (pendingConfirm.kind === 'delete-loss') {
            executeDeleteLoss(pendingConfirm.loss.id);
          } else if (pendingConfirm.kind === 'lgpd-anonymize-expired') {
            const res = keyVaultEngine.anonymizeExpiredReservations(adminLabel);
            if (res.ok) soundAlert.playSuccessChime();
            setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
            setPendingConfirm(null);
          } else if (pendingConfirm.kind === 'lgpd-anonymize-subject') {
            const res = keyVaultEngine.anonymizeDataSubject(pendingConfirm.query, adminLabel);
            if (res.ok) {
              soundAlert.playSuccessChime();
              setDsarQuery('');
            }
            setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
            setPendingConfirm(null);
          } else if (pendingConfirm.kind === 'remove-logo') {
            executeRemoveLogo();
          } else if (pendingConfirm.kind === 'clear-movement-history') {
            const res = keyVaultEngine.clearMovementHistory(adminLabel);
            if (res.ok) soundAlert.playSuccessChime();
            setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
            setPendingConfirm(null);
          }
        }}
      />

      <LgpdPolicyModal
        isOpen={lgpdModalOpen}
        onClose={() => setLgpdModalOpen(false)}
        companyName={state.companyName}
        retentionDays={state.lgpdSettings?.retentionDays}
      />

      {techModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tech-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#0F172A] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 id="tech-modal-title" className="font-display text-base font-bold">
                  {editingTechId ? 'Editar Técnico' : 'Novo Técnico (Sem Login)'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Apenas nome, matrícula e função para retirada rápida de chaves.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTechModalOpen(false)}
                aria-label="Fechar modal de técnico"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = editingTechId
                  ? keyVaultEngine.updateTechnician({
                      id: editingTechId,
                      fullName: techForm.fullName,
                      registration: techForm.registration,
                      roleTitle: techForm.roleTitle,
                      active: techForm.active,
                      adminName: adminLabel,
                    })
                  : keyVaultEngine.addTechnician({
                      fullName: techForm.fullName,
                      registration: techForm.registration,
                      roleTitle: techForm.roleTitle,
                      adminName: adminLabel,
                    });
                if (res.ok) {
                  soundAlert.playSuccessChime();
                  setFeedback({ type: 'success', text: res.message });
                  setTechModalOpen(false);
                  setTechFormError(null);
                } else {
                  setTechFormError(res.message);
                }
              }}
              className="space-y-4 p-5"
            >
              {techFormError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]">
                  {techFormError}
                </div>
              )}

              <div>
                <label htmlFor="tech-name" className="mb-1 block text-xs font-semibold text-slate-700">
                  Nome Completo *
                </label>
                <input
                  id="tech-name"
                  type="text"
                  required
                  value={techForm.fullName}
                  onChange={(e) => setTechForm({ ...techForm, fullName: e.target.value })}
                  placeholder="Ex: Marcos Vinícius Lima"
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="tech-reg" className="mb-1 block text-xs font-semibold text-slate-700">
                    Matrícula *
                  </label>
                  <input
                    id="tech-reg"
                    type="text"
                    required
                    value={techForm.registration}
                    onChange={(e) =>
                      setTechForm({ ...techForm, registration: e.target.value.toUpperCase() })
                    }
                    placeholder="Ex: TEC-3104"
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="tech-role-title" className="mb-1 block text-xs font-semibold text-slate-700">
                    Função *
                  </label>
                  <input
                    id="tech-role-title"
                    type="text"
                    required
                    value={techForm.roleTitle}
                    onChange={(e) => setTechForm({ ...techForm, roleTitle: e.target.value })}
                    placeholder="Ex: Manutenção Elétrica"
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {editingTechId && (
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={techForm.active}
                    onChange={(e) => setTechForm({ ...techForm, active: e.target.checked })}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  Técnico ativo para retirada rápida
                </label>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setTechModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                >
                  {editingTechId ? 'Salvar Alterações' : 'Cadastrar Técnico'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingLoss && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-loss-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#0F172A] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 id="edit-loss-modal-title" className="font-display text-base font-bold">
                  Editar Registro de Chave Perdida
                </h3>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {editingLoss.oldKeyCode} → {editingLoss.newKeyCode} · Gab. {editingLoss.cabinet} · Slot {editingLoss.slotFormatted}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLoss(null)}
                aria-label="Fechar modal de edição de perda"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLossEdit} className="flex-1 space-y-4 overflow-y-auto p-5">
              {lossEditError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]">
                  {lossEditError}
                </div>
              )}

              <div>
                <label htmlFor="loss-edit-name" className="mb-1 block text-xs font-semibold text-slate-700">
                  Responsável pela Perda
                </label>
                <input
                  id="loss-edit-name"
                  type="text"
                  required
                  value={lossEditForm.responsibleFullName}
                  onChange={(e) =>
                    setLossEditForm({ ...lossEditForm, responsibleFullName: e.target.value })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="loss-edit-reg" className="mb-1 block text-xs font-semibold text-slate-700">
                    Matrícula
                  </label>
                  <input
                    id="loss-edit-reg"
                    type="text"
                    required
                    value={lossEditForm.responsibleRegistration}
                    onChange={(e) =>
                      setLossEditForm({
                        ...lossEditForm,
                        responsibleRegistration: e.target.value.toUpperCase(),
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="loss-edit-phone" className="mb-1 block text-xs font-semibold text-slate-700">
                    Telefone (opcional)
                  </label>
                  <input
                    id="loss-edit-phone"
                    type="text"
                    value={lossEditForm.responsiblePhone}
                    onChange={(e) =>
                      setLossEditForm({ ...lossEditForm, responsiblePhone: e.target.value })
                    }
                    placeholder="(31) 99999-9999"
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="loss-edit-rfid" className="mb-1 block text-xs font-semibold text-slate-700">
                    Nova Tag RFID
                  </label>
                  <input
                    id="loss-edit-rfid"
                    type="text"
                    required
                    value={lossEditForm.newRfidTag}
                    onChange={(e) =>
                      setLossEditForm({ ...lossEditForm, newRfidTag: e.target.value.toUpperCase() })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="loss-edit-date" className="mb-1 block text-xs font-semibold text-slate-700">
                    Data e Hora do Registro
                  </label>
                  <input
                    id="loss-edit-date"
                    type="datetime-local"
                    required
                    value={lossEditForm.recordedAt}
                    onChange={(e) =>
                      setLossEditForm({ ...lossEditForm, recordedAt: e.target.value })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="loss-edit-reason" className="mb-1 block text-xs font-semibold text-slate-700">
                  Motivo / Ocorrência
                </label>
                <textarea
                  id="loss-edit-reason"
                  rows={3}
                  required
                  value={lossEditForm.reason}
                  onChange={(e) => setLossEditForm({ ...lossEditForm, reason: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingLoss(null)}
                  className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] cursor-pointer"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingImportReview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-review-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="import-review-title" className="font-display text-base font-bold">
                    Alertas na importação da planilha ({pendingImportReview.sourceLabel})
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {pendingImportReview.validCount} linha(s) válidas pronta(s) ·{' '}
                    <strong className="text-amber-600 dark:text-amber-400">
                      {pendingImportReview.warningRows.length} linha(s) com alerta(s)
                    </strong>
                    {pendingImportReview.skippedDuplicatesCount > 0
                      ? ` · ${pendingImportReview.skippedDuplicatesCount} duplicada(s) ignorada(s)`
                      : ''}
                    . Você pode corrigir os campos abaixo ou manter como está na planilha.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingImportReview(null)}
                aria-label="Cancelar revisão de importação"
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[var(--bg-app)]">
              {pendingImportReview.blockingErrors.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 space-y-1">
                  <p className="font-bold">Impedimentos estruturais (não importáveis):</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {pendingImportReview.blockingErrors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {pendingImportReview.warningRows.map((item, idx) => (
                <div
                  key={item.rowNumber}
                  className="rounded-xl border border-amber-200 bg-[var(--bg-surface)] p-3.5 space-y-2.5 dark:border-amber-800/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      Linha {item.rowNumber}
                    </span>
                    <span className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      {item.reasons.join(' · ')}
                    </span>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Código
                      </label>
                      <input
                        type="text"
                        value={item.code}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, code: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Sala / Descrição
                      </label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, name: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Setor
                      </label>
                      <input
                        type="text"
                        value={item.sector}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, sector: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setPendingImportReview(null)}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleConfirmImportReview('keep')}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
              >
                Manter como está e Importar Tudo
              </button>
              <button
                type="button"
                onClick={() => handleConfirmImportReview('corrected')}
                style={{ backgroundColor: 'var(--brand-primary)' }}
                className="inline-flex min-h-[38px] items-center rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                Corrigir e Importar Tudo
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingOperatorImportReview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="operator-import-review-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="operator-import-review-title" className="font-display text-base font-bold">
                    Alertas no cadastro em lote de operadores ({pendingOperatorImportReview.sourceLabel})
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {pendingOperatorImportReview.validCount} operador(es) válido(s) ·{' '}
                    <strong className="text-amber-600 dark:text-amber-400">
                      {pendingOperatorImportReview.warningRows.length} linha(s) com alerta(s)
                    </strong>
                    {pendingOperatorImportReview.skippedDuplicatesCount > 0
                      ? ` · ${pendingOperatorImportReview.skippedDuplicatesCount} matrícula(s) duplicada(s)`
                      : ''}
                    . Corrija os campos abaixo ou mantenha como está na planilha.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingOperatorImportReview(null)}
                aria-label="Cancelar revisão de operadores"
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[var(--bg-app)]">
              {pendingOperatorImportReview.warningRows.map((item, idx) => (
                <div
                  key={item.rowNumber}
                  className="rounded-xl border border-amber-200 bg-[var(--bg-surface)] p-3.5 space-y-2.5 dark:border-amber-800/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      Linha {item.rowNumber}
                    </span>
                    <span className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      {item.reasons.join(' · ')}
                    </span>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Nome Completo
                      </label>
                      <input
                        type="text"
                        value={item.fullName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingOperatorImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, fullName: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Matrícula
                      </label>
                      <input
                        type="text"
                        value={item.registration}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingOperatorImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, registration: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Função
                      </label>
                      <input
                        type="text"
                        value={item.roleTitle}
                        placeholder="Ex: Porteiro"
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingOperatorImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, roleTitle: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        E-mail (opcional)
                      </label>
                      <input
                        type="text"
                        value={item.email}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingOperatorImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, email: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Senha (vazio = automática)
                      </label>
                      <input
                        type="text"
                        value={item.pin}
                        placeholder="Gerada auto"
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingOperatorImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, pin: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setPendingOperatorImportReview(null)}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleConfirmOperatorImportReview('keep')}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
              >
                Manter como está e Importar Tudo
              </button>
              <button
                type="button"
                onClick={() => handleConfirmOperatorImportReview('corrected')}
                style={{ backgroundColor: 'var(--brand-primary)' }}
                className="inline-flex min-h-[38px] items-center rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                Corrigir e Importar Tudo
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingTechImportReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Alertas no cadastro em lote de técnicos ({pendingTechImportReview.sourceLabel})
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {pendingTechImportReview.validCount} técnico(s) válido(s) ·{' '}
                    <span className="font-semibold text-amber-600">
                      {pendingTechImportReview.warningRows.length} linha(s) com alerta(s)
                    </span>
                    {pendingTechImportReview.skippedDuplicatesCount > 0
                      ? ` · ${pendingTechImportReview.skippedDuplicatesCount} matrícula(s) duplicada(s)`
                      : ''}
                    . Corrija os campos abaixo ou importe mantendo como está.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingTechImportReview(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Fechar revisão"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {pendingTechImportReview.warningRows.map((item, idx) => (
                <div
                  key={item.rowNumber}
                  className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5 dark:border-amber-900/60 dark:bg-amber-950/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      Linha {item.rowNumber}
                    </span>
                    <span className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      {item.reasons.join(' · ')}
                    </span>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Nome Completo
                      </label>
                      <input
                        type="text"
                        value={item.fullName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingTechImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, fullName: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Matrícula
                      </label>
                      <input
                        type="text"
                        value={item.registration}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingTechImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, registration: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Função
                      </label>
                      <input
                        type="text"
                        value={item.roleTitle}
                        placeholder="Ex: Manutenção Elétrica"
                        onChange={(e) => {
                          const val = e.target.value;
                          setPendingTechImportReview((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  warningRows: prev.warningRows.map((w, i) =>
                                    i === idx ? { ...w, roleTitle: val } : w,
                                  ),
                                }
                              : null,
                          );
                        }}
                        className="min-h-[36px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setPendingTechImportReview(null)}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleConfirmTechImportReview('keep')}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
              >
                Manter como está e Importar Tudo
              </button>
              <button
                type="button"
                onClick={() => handleConfirmTechImportReview('corrected')}
                style={{ backgroundColor: 'var(--brand-primary)' }}
                className="inline-flex min-h-[38px] items-center rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                Corrigir e Importar Tudo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
