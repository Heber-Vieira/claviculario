import type {
  NotificationChannelDeliveryResult,
  NotificationChannelId,
  NotificationDispatchLogEntry,
  NotificationServersConfig,
  NotificationServerStatusSnapshot,
  OperatorUser,
} from '../types/keyVault';

// Kept strictly in JS module memory (never written to localStorage or sessionStorage)
let staffAuthToken: string | null = null;

export interface ServerSecretInputs {
  smtpPass?: string;
  clearSmtpPass?: boolean;
  whatsappToken?: string;
  clearWhatsappToken?: boolean;
  webhookAuthToken?: string;
  clearWebhookAuthToken?: boolean;
  smsApiKey?: string;
  clearSmsApiKey?: boolean;
}

export function hasStaffAuthToken(): boolean {
  return Boolean(staffAuthToken);
}

export function clearStaffAuthToken(): void {
  staffAuthToken = null;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (staffAuthToken) {
    headers.Authorization = `Bearer ${staffAuthToken}`;
  }
  return headers;
}

export async function createStaffSession(
  registration: string,
  pin: string,
): Promise<{ ok: boolean; user?: OperatorUser; statusCode?: number; message?: string }> {
  try {
    const res = await fetch('/api/staff/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ registration, pin }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      token?: string;
      user?: OperatorUser;
      message?: string;
    };
    if (res.ok && data.ok && data.token) {
      staffAuthToken = data.token;
      return { ok: true, user: data.user };
    }
    return {
      ok: false,
      statusCode: res.status,
      message: data.message || 'Falha ao iniciar sessão no servidor.',
    };
  } catch {
    return {
      ok: false,
      statusCode: 0,
      message: 'Servidor de autenticação indisponível no momento.',
    };
  }
}

export async function syncOperatorsWithServer(operators: OperatorUser[]): Promise<void> {
  if (!staffAuthToken) return;
  try {
    await fetch('/api/staff/sync-operators', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        operators: operators.map((o) => ({
          id: o.id,
          registration: o.registration,
          fullName: o.fullName,
          role: o.role,
          pin: o.pin,
          active: o.active,
        })),
      }),
    });
  } catch {
    // Ignore transient network errors
  }
}

export async function fetchServerNotificationStatus(): Promise<{
  ok: boolean;
  snapshot?: NotificationServerStatusSnapshot;
  message?: string;
}> {
  if (!staffAuthToken) {
    return { ok: false, message: 'Sessão de servidor não iniciada.' };
  }
  try {
    const res = await fetch('/api/notifications/status', {
      headers: authHeaders(),
    });
    const data = (await res.json()) as {
      ok: boolean;
      snapshot?: NotificationServerStatusSnapshot;
      message?: string;
    };
    return data;
  } catch {
    return { ok: false, message: 'Não foi possível consultar o status dos servidores.' };
  }
}

export async function saveServerNotificationConfig(
  config: NotificationServersConfig,
  secrets: ServerSecretInputs,
): Promise<{
  ok: boolean;
  message: string;
  snapshot?: NotificationServerStatusSnapshot;
}> {
  if (!staffAuthToken) {
    return { ok: false, message: 'Autenticação de Administrador necessária para salvar no servidor.' };
  }
  try {
    const res = await fetch('/api/notifications/config', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ config, secrets }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      message: string;
      snapshot?: NotificationServerStatusSnapshot;
    };
    return data;
  } catch {
    return { ok: false, message: 'Erro de comunicação ao salvar configurações no servidor.' };
  }
}

export async function testNotificationChannel(
  channel: NotificationChannelId,
  testRecipient?: string,
): Promise<{ ok: boolean; message: string }> {
  if (!staffAuthToken) {
    return { ok: false, message: 'Autenticação de Administrador necessária para testar o servidor.' };
  }
  try {
    const res = await fetch('/api/notifications/test', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ channel, testRecipient }),
    });
    const data = (await res.json()) as { ok: boolean; message: string };
    return data;
  } catch {
    return { ok: false, message: 'Erro de comunicação ao testar o servidor selecionado.' };
  }
}

export async function dispatchOverdueNotification(payload: {
  requester: {
    fullName: string;
    registration: string;
    department: string;
    email: string;
    phone: string;
  };
  key: {
    code: string;
    name: string;
    floor: string;
    cabinet: string;
    slotFormatted: string;
  };
  dueAt: string;
  overdueDuration: string;
  chargeCount: number;
  isAutomatic: boolean;
  subjectText: string;
  messageText: string;
}): Promise<{
  ok: boolean;
  noServersConfigured?: boolean;
  summary: string;
  results: NotificationChannelDeliveryResult[];
  recentLogs?: NotificationDispatchLogEntry[];
}> {
  if (!staffAuthToken) {
    return {
      ok: false,
      noServersConfigured: true,
      summary: 'Cobrança registrada localmente (faça login para disparar pelos servidores externos).',
      results: [],
    };
  }
  try {
    const res = await fetch('/api/notifications/dispatch', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok: boolean;
      noServersConfigured?: boolean;
      summary: string;
      results: NotificationChannelDeliveryResult[];
      recentLogs?: NotificationDispatchLogEntry[];
    };
    return data;
  } catch {
    return {
      ok: false,
      summary: 'Cobrança registrada no sistema, mas o servidor de envio não respondeu.',
      results: [],
    };
  }
}
