import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AuditLogEntry,
  KeyReservation,
  KeyVaultState,
  LossReplacementRecord,
  OperatorUser,
  PhysicalOrgTrainingAck,
  VaultKey,
} from '../types/keyVault';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url = (process.env.SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  return Boolean(url && key);
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(
      process.env.SUPABASE_URL!.trim(),
      process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return cachedClient;
}

function mapDbRowToOperator(r: Record<string, unknown>): OperatorUser {
  return {
    id: String(r.id),
    fullName: String(r.full_name),
    registration: String(r.registration),
    email: String(r.email ?? ''),
    shift: String(r.shift) as OperatorUser['shift'],
    workSchedule: (r.work_schedule as OperatorUser['workSchedule']) ?? undefined,
    role: r.role as OperatorUser['role'],
    pin: String(r.pin),
    active: Boolean(r.active),
    createdAt: String(r.created_at),
  };
}

function resolveAuthEmailForOperator(op: Pick<OperatorUser, 'email' | 'registration'>): string {
  const cleanEmail = (op.email ?? '').trim().toLowerCase();
  if (cleanEmail && cleanEmail.includes('@')) {
    return cleanEmail;
  }
  const safeReg = op.registration.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${safeReg || 'operator'}@clavitech.local`;
}

/**
 * Ensures an operator/admin record exists and is synced in Supabase Auth (auth.users).
 */
export async function ensureSupabaseAuthUserForOperator(op: OperatorUser): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;

  const authEmail = resolveAuthEmailForOperator(op);
  const password = op.pin.trim();
  if (password.length < 6) {
    // Supabase Auth requires >= 6 chars; pad deterministically only for Auth internal record while keeping legacy short PINs
    return;
  }

  try {
    const { data: listed } = await sb.auth.admin.listUsers({ page: 1, perPage: 500 });
    const existing = listed?.users?.find(
      (u) =>
        u.email?.toLowerCase() === authEmail ||
        u.user_metadata?.operatorId === op.id ||
        u.user_metadata?.registration === op.registration,
    );

    const metadata = {
      operatorId: op.id,
      registration: op.registration,
      role: op.role,
      fullName: op.fullName,
      active: op.active,
    };

    if (existing) {
      await sb.auth.admin.updateUserById(existing.id, {
        email: authEmail,
        password,
        email_confirm: true,
        user_metadata: metadata,
      });
    } else {
      await sb.auth.admin.createUser({
        email: authEmail,
        password,
        email_confirm: true,
        user_metadata: metadata,
      });
    }
  } catch {
    // Non-fatal: operators table remains authoritative for legacy/offline sync
  }
}

/**
 * Authenticates an Operator or Administrator against Supabase (public.operators + Supabase Auth).
 * Accepts either Matrícula (e.g. ADM-0001) or E-mail (e.g. heber.vieira.hv@gmail.com).
 */
export async function authenticateOperatorWithSupabase(
  identifier: string,
  password: string,
): Promise<{ ok: boolean; user?: OperatorUser; message?: string; statusCode?: number }> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    return { ok: false, message: 'Supabase não configurado.', statusCode: 503 };
  }

  const trimmedId = identifier.trim();
  const trimmedPass = password.trim();
  if (!trimmedId || !trimmedPass) {
    return { ok: false, message: 'Informe matrícula/e-mail e senha.', statusCode: 400 };
  }

  const upperReg = trimmedId.toUpperCase();
  const lowerEmail = trimmedId.toLowerCase();

  const { data: rows, error } = await sb
    .from('operators')
    .select('*')
    .or(`registration.eq.${upperReg},email.ilike.${lowerEmail}`)
    .limit(5);

  if (error) {
    return { ok: false, message: error.message, statusCode: 500 };
  }

  const matchedRow = (rows ?? []).find(
    (r) =>
      String(r.registration).trim().toUpperCase() === upperReg ||
      String(r.email ?? '').trim().toLowerCase() === lowerEmail,
  );

  if (!matchedRow) {
    return { ok: false, message: 'Matrícula/e-mail ou senha inválidos.', statusCode: 401 };
  }

  const op = mapDbRowToOperator(matchedRow as Record<string, unknown>);
  if (!op.active) {
    return {
      ok: false,
      message: 'Este cadastro está inativo. Solicite liberação a um Administrador.',
      statusCode: 403,
    };
  }

  // Verify via Supabase Auth when password >= 6 chars, falling back to stored operator password check
  let verified = op.pin === trimmedPass;
  if (trimmedPass.length >= 6) {
    await ensureSupabaseAuthUserForOperator(op);
    const authEmail = resolveAuthEmailForOperator(op);
    const authClient = createClient(
      process.env.SUPABASE_URL!.trim(),
      process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: signInData, error: signInErr } = await authClient.auth.signInWithPassword({
      email: authEmail,
      password: trimmedPass,
    });
    if (!signInErr && signInData.user) {
      verified = true;
    }
  }

  if (!verified) {
    return { ok: false, message: 'Matrícula/e-mail ou senha inválidos.', statusCode: 401 };
  }

  return { ok: true, user: op };
}

/**
 * Loads the complete KeyVaultState from Supabase normalized tables.
 * Returns null if Supabase is not configured or if no data has been seeded yet.
 */
export async function loadVaultStateFromSupabase(): Promise<{
  configured: boolean;
  hasData: boolean;
  state: Partial<KeyVaultState> | null;
}> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    return { configured: false, hasData: false, state: null };
  }

  const [
    operatorsRes,
    keysRes,
    reservationsRes,
    auditRes,
    lossRes,
    trainingRes,
    settingsRes,
  ] = await Promise.all([
    sb.from('operators').select('*').order('created_at', { ascending: false }),
    sb.from('vault_keys').select('*').order('slot', { ascending: true }),
    sb.from('key_reservations').select('*').order('created_at', { ascending: false }),
    sb.from('audit_logs').select('*').order('timestamp', { ascending: false }).limit(500),
    sb.from('loss_history').select('*').order('occurred_at', { ascending: false }),
    sb.from('physical_training_acks').select('*').order('confirmed_at', { ascending: false }),
    sb.from('system_settings').select('*').eq('id', 'default').maybeSingle(),
  ]);

  const firstErr =
    operatorsRes.error ??
    keysRes.error ??
    reservationsRes.error ??
    auditRes.error ??
    lossRes.error ??
    trainingRes.error ??
    settingsRes.error;

  if (firstErr) {
    throw new Error(firstErr.message);
  }

  const operatorsRows = operatorsRes.data ?? [];
  const keysRows = keysRes.data ?? [];

  if (operatorsRows.length === 0 && keysRows.length === 0 && !settingsRes.data) {
    return { configured: true, hasData: false, state: null };
  }

  const operators: OperatorUser[] = operatorsRows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    registration: r.registration,
    email: r.email ?? '',
    shift: r.shift,
    workSchedule: r.work_schedule ?? undefined,
    role: r.role,
    roleTitle: r.role_title ?? undefined,
    pin: r.pin,
    active: Boolean(r.active),
    createdAt: r.created_at,
  }));

  const keys: VaultKey[] = keysRows.map((r) => ({
    id: r.id,
    code: r.code,
    rfidTag: r.rfid_tag ?? '',
    cabinet: r.cabinet,
    slot: Number(r.slot),
    slotFormatted: r.slot_formatted,
    name: r.name,
    floor: r.floor,
    sector: r.sector ?? '',
    status: r.status,
    isCritical: Boolean(r.is_critical),
    hasSpareKey: Boolean(r.has_spare_key),
    spareKeyStatus: r.spare_key_status ?? undefined,
    spareVaultLocation: r.spare_vault_location ?? undefined,
    spareCheckoutAt: r.spare_checkout_at ?? undefined,
    spareCheckedOutBy: r.spare_checked_out_by ?? undefined,
    bundleKeys: Array.isArray(r.bundle_keys) ? r.bundle_keys : undefined,
    restrictedAccessMode: r.restricted_access_mode ?? undefined,
    authorizedPeople: Array.isArray(r.authorized_people) ? r.authorized_people : undefined,
  }));

  const reservations: KeyReservation[] = (reservationsRes.data ?? [])
    .map((r) => (r.payload as KeyReservation | null) ?? null)
    .filter((r): r is KeyReservation => Boolean(r && r.id));

  const auditLogs: AuditLogEntry[] = (auditRes.data ?? []).map((r) => ({
    id: r.id,
    timestamp: r.timestamp,
    action: r.action,
    keyCode: r.key_code,
    slotFormatted: r.slot_formatted,
    actorName: r.actor_name,
    requesterName: r.requester_name ?? '',
    details: r.details,
  }));

  const lossHistory: LossReplacementRecord[] = (lossRes.data ?? [])
    .map((r) => (r.payload as LossReplacementRecord | null) ?? null)
    .filter((r): r is LossReplacementRecord => Boolean(r && r.id));

  const physicalTrainingAcks: PhysicalOrgTrainingAck[] = (trainingRes.data ?? [])
    .map((r) => (r.payload as PhysicalOrgTrainingAck | null) ?? null)
    .filter((r): r is PhysicalOrgTrainingAck => Boolean(r && r.operatorId));

  const settings = settingsRes.data;

  return {
    configured: true,
    hasData: true,
    state: {
      operators,
      keys,
      reservations,
      auditLogs,
      lossHistory,
      physicalTrainingAcks,
      ...(settings
        ? {
            structureConfig: settings.structure_config ?? undefined,
            themePalette: settings.theme_palette ?? undefined,
            companyName: settings.company_name ?? undefined,
            companyLogo: settings.company_logo ?? undefined,
            showCompanyName: Boolean(settings.show_company_name),
            logoExtractedColors: settings.logo_extracted_colors ?? undefined,
            overdueToleranceMinutes: settings.overdue_tolerance_minutes ?? 30,
            requireQrCodeForMovement: settings.require_qr_code_for_movement ?? undefined,
            operatorCanAccessDashboard: Boolean(settings.operator_can_access_dashboard),
            operatorCanAccessRequester: Boolean(settings.operator_can_access_requester),
            notificationServers: settings.notification_servers ?? undefined,
            lgpdSettings: settings.lgpd_settings ?? undefined,
            reservationFormConfig: settings.reservation_form_config ?? undefined,
            technicians: settings.technicians ?? undefined,
          }
        : {}),
    },
  };
}

async function syncTableById(
  sb: SupabaseClient,
  table: string,
  idColumn: string,
  rows: Record<string, unknown>[],
): Promise<void> {
  const { data: existingRows, error: listErr } = await sb.from(table).select(idColumn);
  if (listErr) throw new Error(`${table}: ${listErr.message}`);

  const nextIds = new Set(rows.map((r) => String(r[idColumn])));
  const toDelete = (existingRows ?? [])
    .map((r) => String((r as unknown as Record<string, unknown>)[idColumn]))
    .filter((id) => !nextIds.has(id));

  for (let i = 0; i < toDelete.length; i += 200) {
    const chunk = toDelete.slice(i, i + 200);
    const { error } = await sb.from(table).delete().in(idColumn, chunk);
    if (error) throw new Error(`${table} delete: ${error.message}`);
  }

  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const { error } = await sb.from(table).upsert(chunk, { onConflict: idColumn });
    if (error) throw new Error(`${table} upsert: ${error.message}`);
  }
}

/**
 * Persists the complete KeyVaultState to Supabase normalized tables.
 */
export async function saveVaultStateToSupabase(state: KeyVaultState): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb) return false;

  const operatorRows = (state.operators ?? []).map((o) => ({
    id: o.id,
    full_name: o.fullName,
    registration: o.registration,
    email: o.email ?? '',
    shift: o.shift,
    work_schedule: o.workSchedule ?? null,
    role: o.role,
    role_title: o.roleTitle ?? null,
    pin: o.pin,
    active: Boolean(o.active),
    created_at: o.createdAt || new Date().toISOString(),
  }));

  const keyRows = (state.keys ?? []).map((k) => ({
    id: k.id,
    code: k.code,
    rfid_tag: k.rfidTag ?? '',
    cabinet: k.cabinet,
    slot: k.slot,
    slot_formatted: k.slotFormatted,
    name: k.name,
    floor: k.floor,
    sector: k.sector ?? '',
    status: k.status,
    is_critical: Boolean(k.isCritical),
    has_spare_key: Boolean(k.hasSpareKey),
    spare_key_status: k.spareKeyStatus ?? null,
    spare_vault_location: k.spareVaultLocation ?? null,
    spare_checkout_at: k.spareCheckoutAt ?? null,
    spare_checked_out_by: k.spareCheckedOutBy ?? null,
    bundle_keys: k.bundleKeys ?? null,
    restricted_access_mode: k.restrictedAccessMode ?? null,
    authorized_people: k.authorizedPeople ?? null,
  }));

  const reservationRows = (state.reservations ?? []).map((r) => ({
    id: r.id,
    key_id: r.keyId,
    requester: r.requester,
    purpose: r.releaseJustification ?? '',
    pin: r.pin,
    status: r.status,
    created_at: r.createdAt,
    scheduled_for: r.pickupAt,
    expected_return_at: r.dueAt,
    released_at: r.actualPickupAt ?? null,
    returned_at: r.returnedAt ?? null,
    operator_name: null,
    return_courier: r.returnedBy ?? null,
    extension_count: 0,
    overdue_alerts_sent: r.chargeCount ?? 0,
    last_charge_at: r.lastChargedAt ?? null,
    is_internal_maintenance: Boolean(r.isInternalMaintenance),
    critical_justification: r.releaseJustification ?? null,
    payload: r,
  }));

  const auditRows = (state.auditLogs ?? []).slice(0, 500).map((a) => ({
    id: a.id,
    timestamp: a.timestamp,
    action: a.action,
    key_code: a.keyCode,
    slot_formatted: a.slotFormatted,
    actor_name: a.actorName,
    requester_name: a.requesterName ?? '',
    details: a.details,
  }));

  const lossRows = (state.lossHistory ?? []).map((l) => ({
    id: l.id,
    key_id: l.oldKeyId,
    old_code: l.oldKeyCode,
    new_code: l.newKeyCode,
    slot_formatted: l.slotFormatted,
    reported_by: l.recordedBy,
    responsible_person: l.responsiblePerson.fullName,
    reason: l.reason,
    occurred_at: l.recordedAt,
    promoted_from_spare: l.promotedFromSpareVault ?? null,
    payload: l,
  }));

  const trainingRows = (state.physicalTrainingAcks ?? []).map((t) => ({
    operator_id: t.operatorId,
    operator_name: t.operatorName,
    registration: t.registration,
    confirmed_at: t.acknowledgedAt,
    training_version: t.trainingVersion,
    payload: t,
  }));

  await Promise.all([
    syncTableById(sb, 'operators', 'id', operatorRows),
    syncTableById(sb, 'vault_keys', 'id', keyRows),
    syncTableById(sb, 'key_reservations', 'id', reservationRows),
    syncTableById(sb, 'audit_logs', 'id', auditRows),
    syncTableById(sb, 'loss_history', 'id', lossRows),
    syncTableById(sb, 'physical_training_acks', 'operator_id', trainingRows),
    sb.from('system_settings').upsert(
      {
        id: 'default',
        structure_config: state.structureConfig ?? null,
        theme_palette: state.themePalette ?? null,
        company_name: state.companyName ?? null,
        company_logo: state.companyLogo ?? null,
        show_company_name: Boolean(state.showCompanyName),
        logo_extracted_colors: state.logoExtractedColors ?? null,
        overdue_tolerance_minutes: state.overdueToleranceMinutes ?? 30,
        require_qr_code_for_movement: state.requireQrCodeForMovement ?? null,
        operator_can_access_dashboard: Boolean(state.operatorCanAccessDashboard),
        operator_can_access_requester: Boolean(state.operatorCanAccessRequester),
        notification_servers: state.notificationServers ?? null,
        lgpd_settings: state.lgpdSettings ?? null,
        reservation_form_config: state.reservationFormConfig ?? null,
        technicians: state.technicians ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    ),
  ]);

  return true;
}
