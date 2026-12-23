export type PortalRole = 'solicitante' | 'dashboard' | 'operador' | 'administrador';

export type CabinetId = string;

export type KeyStatus =
  | 'Disponível'
  | 'Em Uso'
  | 'Reservada'
  | 'Atrasada'
  | 'Substituída/Perdida';

export type FloorName = string;

export type RestrictedAccessMode = 'all' | 'technicians_only' | 'authorized_list';

export interface AuthorizedKeyPerson {
  id: string;
  fullName: string;
  registration?: string;
  roleTitle?: string;
}

export type SpareKeyStatus = 'No Cofre' | 'Em Uso (Emergência)';

export interface VaultKey {
  id: string;
  code: string;
  rfidTag: string;
  cabinet: CabinetId;
  slot: number;
  slotFormatted: string;
  name: string;
  floor: FloorName;
  sector: string;
  status: KeyStatus;
  isCritical?: boolean;
  hasSpareKey?: boolean;
  spareKeyStatus?: SpareKeyStatus;
  spareVaultLocation?: string;
  spareHolderName?: string;
  spareHolderRegistration?: string;
  spareHolderPhone?: string;
  spareReason?: string;
  spareCheckoutAt?: string;
  spareCheckedOutBy?: string;
  bundleKeys?: string[];
  restrictedAccessMode?: RestrictedAccessMode;
  authorizedPeople?: AuthorizedKeyPerson[];
}

export interface RequesterInfo {
  fullName: string;
  registration: string;
  department: string;
  email: string;
  phone: string;
}

export type ReservationStatus =
  | 'Aprovada'
  | 'Em Uso'
  | 'Devolvida'
  | 'Atrasada'
  | 'Cancelada'
  | 'Perdida';

export interface ReturnCourierInfo {
  fullName: string;
  registration: string;
  isThirdParty: boolean;
  relation?: string;
}

export interface ChargeHistoryEntry {
  id: string;
  timestamp: string;
  operatorName: string;
  summary: string;
}

export interface KeyReservation {
  id: string;
  keyId: string;
  pin: string;
  requester: RequesterInfo;
  pickupAt: string;
  dueAt: string;
  actualPickupAt?: string;
  returnedAt?: string;
  returnedBy?: ReturnCourierInfo;
  status: ReservationStatus;
  lastChargedAt?: string;
  chargeCount: number;
  chargeHistory?: ChargeHistoryEntry[];
  releaseJustification?: string;
  isInternalMaintenance?: boolean;
  retroactiveAudit?: boolean;
  lgpdConsentAt?: string;
  lgpdPolicyVersion?: string;
  createdAt: string;
}

export interface LossReplacementRecord {
  id: string;
  oldKeyId: string;
  oldKeyCode: string;
  oldRfidTag: string;
  newKeyId: string;
  newKeyCode: string;
  newRfidTag: string;
  keyName: string;
  cabinet: CabinetId;
  slotFormatted: string;
  floor: FloorName;
  sector: string;
  recordedAt: string;
  responsiblePerson: RequesterInfo;
  reason: string;
  recordedBy: string;
  promotedFromSpareVault?: boolean;
}

export type OperatorShift = string;
export type OperatorAccessRole = 'Operador' | 'Administrador';

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type WorkScheduleType =
  | '5x2'
  | '6x1'
  | '12x36'
  | '24x48'
  | '4x2'
  | '5x1'
  | '6x2'
  | 'personalizada_ciclo'
  | 'personalizada_semanal';

export interface DailyScheduleOverride {
  enabled: boolean;
  startTime: string;
  endTime: string;
  breakStartTime?: string;
  breakEndTime?: string;
}

export interface OperatorWorkSchedule {
  type: WorkScheduleType;
  presetLabel?: string;
  startTime: string;
  endTime: string;
  breakStartTime?: string;
  breakEndTime?: string;
  weeklyDays?: WeekdayIndex[];
  dailyOverrides?: Partial<Record<WeekdayIndex, DailyScheduleOverride>>;
  workDaysCount?: number;
  offDaysCount?: number;
  anchorDate?: string;
  toleranceBeforeMinutes?: number;
  toleranceAfterMinutes?: number;
  restrictAccessOutsideSchedule?: boolean;
}

export interface TechnicianProfile {
  id: string;
  fullName: string;
  registration: string;
  roleTitle: string;
  active: boolean;
  createdAt: string;
}

export interface OperatorUser {
  id: string;
  fullName: string;
  registration: string;
  email: string;
  shift: OperatorShift;
  workSchedule?: OperatorWorkSchedule;
  role: OperatorAccessRole;
  roleTitle?: string;
  pin: string;
  active: boolean;
  createdAt: string;
}

export type AuditActionType =
  | 'RESERVA'
  | 'LIBERAÇÃO'
  | 'DEVOLUÇÃO'
  | 'PRORROGAÇÃO'
  | 'ATRASO'
  | 'COBRANÇA'
  | 'PERDA_SUBSTITUIÇÃO'
  | 'CADASTRO_CHAVE'
  | 'EDIÇÃO_CHAVE'
  | 'EXCLUSÃO_CHAVE'
  | 'GESTÃO_OPERADOR'
  | 'BACKUP_SISTEMA'
  | 'CANCELAMENTO'
  | 'PASSAGEM_TURNO'
  | 'AUDITORIA_FISICA'
  | 'TREINAMENTO_CLAVICULARIO'
  | 'CHAVE_RESERVA';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: AuditActionType;
  keyCode: string;
  slotFormatted: string;
  actorName: string;
  requesterName: string;
  details: string;
}

export interface SuggestedTimeSlot {
  pickupAt: string;
  dueAt: string;
  label: string;
}

export interface BookingValidationResult {
  approved: boolean;
  restrictedAccessDenied?: boolean;
  reservation?: KeyReservation;
  key?: VaultKey;
  reason?: string;
  conflictUntil?: string;
  suggestedTimeSlots?: SuggestedTimeSlot[];
  sameFloorAlternatives?: VaultKey[];
}

export interface ThemePalette {
  id: string;
  name: string;
  primary: string;
  hover: string;
  soft: string;
  source: 'preset' | 'logo' | 'custom';
}

export interface BuildingStructureConfig {
  floorCount: number;
  includeGroundFloor: boolean;
  garageEnabled: boolean;
  garageFloorCount: number;
  garageTopIsPlaza: boolean;
  garagePlazaLabel: string;
  cabinetCount: number;
  slotsPerCabinet: number;
  cabinetSlots?: Record<string, number>;
}

export type NotificationChannelId = 'smtp' | 'whatsapp' | 'webhook' | 'sms';

export type SmtpSecurityMode = 'starttls' | 'ssl' | 'none';

export type WhatsAppProvider =
  | 'meta-cloud'
  | 'evolution-api'
  | 'twilio'
  | 'z-api'
  | 'custom-http';

export type SmsProvider = 'twilio' | 'zenvia' | 'totalvoice' | 'custom-http';

export interface SmtpServerConfig {
  enabled: boolean;
  host: string;
  port: number;
  security: SmtpSecurityMode;
  username: string;
  fromName: string;
  fromEmail: string;
  subjectTemplate: string;
  hasPassword?: boolean;
}

export interface WhatsAppServerConfig {
  enabled: boolean;
  provider: WhatsAppProvider;
  endpointUrl: string;
  instanceOrPhoneId: string;
  hasToken?: boolean;
}

export interface WebhookServerConfig {
  enabled: boolean;
  endpointUrl: string;
  httpMethod: 'POST' | 'PUT';
  authHeaderName: string;
  hasAuthToken?: boolean;
}

export interface SmsServerConfig {
  enabled: boolean;
  provider: SmsProvider;
  endpointUrl: string;
  senderId: string;
  hasApiKey?: boolean;
}

export interface CollectionDispatchPolicy {
  autoSendOnOverdue: boolean;
  repeatIntervalMinutes: number;
  maxAutoCharges: number;
  messageTemplate: string;
}

export interface NotificationServersConfig {
  smtp: SmtpServerConfig;
  whatsapp: WhatsAppServerConfig;
  webhook: WebhookServerConfig;
  sms: SmsServerConfig;
  policy: CollectionDispatchPolicy;
}

export interface NotificationChannelDeliveryResult {
  channel: NotificationChannelId;
  channelLabel: string;
  status: 'sent' | 'failed' | 'skipped';
  detail: string;
  timestamp: string;
}

export interface NotificationDispatchLogEntry {
  id: string;
  timestamp: string;
  requesterName: string;
  requesterContact: string;
  keyCode: string;
  isAutomatic: boolean;
  results: NotificationChannelDeliveryResult[];
}

export interface NotificationServerStatusSnapshot {
  config: NotificationServersConfig;
  envConfiguredChannels: NotificationChannelId[];
  recentLogs: NotificationDispatchLogEntry[];
}

export interface PhysicalOrgTrainingAck {
  id: string;
  operatorId: string;
  operatorName: string;
  registration: string;
  role: OperatorAccessRole;
  acknowledgedAt: string;
  confirmedUnderstanding: boolean;
  checklistCompletedCount: number;
  checklistTotalCount: number;
  trainingVersion: string;
  recordedBy: string;
  signatureCode: string;
}

export interface LgpdSettings {
  retentionDays: number;
  policyVersion: string;
  lastRetentionCleanupAt?: string;
}

export interface ReservationFormConfig {
  showTeams: boolean;
  showPhone: boolean;
  showDepartment: boolean;
  showRegistration: boolean;
}

export interface KeyVaultState {
  keys: VaultKey[];
  reservations: KeyReservation[];
  lossHistory: LossReplacementRecord[];
  operators: OperatorUser[];
  auditLogs: AuditLogEntry[];
  highlightedSlotId: string | null;
  overdueToleranceMinutes: number;
  companyLogo: string | null;
  companyName?: string;
  showCompanyName?: boolean;
  themePalette: ThemePalette;
  logoExtractedColors: string[];
  structureConfig: BuildingStructureConfig;
  requireQrCodeForMovement?: boolean;
  operatorCanAccessDashboard?: boolean;
  operatorCanAccessRequester?: boolean;
  notificationServers?: NotificationServersConfig;
  physicalTrainingAcks?: PhysicalOrgTrainingAck[];
  lgpdSettings?: LgpdSettings;
  reservationFormConfig?: ReservationFormConfig;
  technicians?: TechnicianProfile[];
}
