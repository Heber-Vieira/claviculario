import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import type {
  KeyVaultState,
  NotificationChannelDeliveryResult,
  NotificationChannelId,
  NotificationDispatchLogEntry,
  NotificationServersConfig,
  OperatorUser,
} from './src/types/keyVault.ts';
import {
  authenticateOperatorWithSupabase,
  ensureSupabaseAuthUserForOperator,
  isSupabaseConfigured,
  loadVaultStateFromSupabase,
  saveVaultStateToSupabase,
} from './src/server/supabaseStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    ? crypto
        .createHmac('sha256', 'clavitech-session-fallback')
        .update(process.env.SUPABASE_SERVICE_ROLE_KEY.trim())
        .digest('hex')
    : crypto.randomBytes(32).toString('hex'));

interface StaffCredentialRecord {
  id: string;
  registration: string;
  fullName: string;
  role: 'Operador' | 'Administrador';
  active: boolean;
  salt: string;
  pinHash: string;
}

interface StaffTokenPayload {
  id: string;
  registration: string;
  fullName: string;
  role: 'Operador' | 'Administrador';
  exp: number;
}

interface AuthenticatedRequest extends Request {
  staffUser?: StaffTokenPayload;
}

interface ServerNotificationSecrets {
  smtpPass: string;
  whatsappToken: string;
  webhookAuthToken: string;
  smsApiKey: string;
}

function hashPin(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 32).toString('hex');
}

function verifyPinHash(pin: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPin(pin, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function createStaffRecord(
  id: string,
  registration: string,
  fullName: string,
  role: 'Operador' | 'Administrador',
  pin: string,
  active: boolean,
): StaffCredentialRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    id,
    registration: registration.trim().toUpperCase(),
    fullName: fullName.trim(),
    role,
    active,
    salt,
    pinHash: hashPin(pin.trim(), salt),
  };
}

const ADMIN_PASSCODE_OVERRIDE = process.env.ADMIN_PASSCODE?.trim();

let staffRegistry: StaffCredentialRecord[] = [
  createStaffRecord(
    'op-1',
    'OP-1042',
    'Camila Ferreira Duarte',
    'Administrador',
    ADMIN_PASSCODE_OVERRIDE || '9042',
    true,
  ),
  createStaffRecord('op-2', 'OP-2087', 'Lucas Henrique Barbosa', 'Operador', '3318', true),
  createStaffRecord('op-3', 'OP-3114', 'Mariana Costa Ribeiro', 'Operador', '7751', true),
  createStaffRecord('op-4', 'OP-4009', 'Eduardo Alves Nogueira', 'Operador', '5190', true),
];

const loginAttemptsByIp = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttemptsByIp.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttemptsByIp.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}

function signStaffToken(payload: StaffTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyStaffToken(token: string): StaffTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as StaffTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    if (parsed.role !== 'Operador' && parsed.role !== 'Administrador') return null;
    return parsed;
  } catch {
    return null;
  }
}

function requireStaff(requiredRole?: 'Administrador') {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ ok: false, message: 'Sessão da equipe não autenticada.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyStaffToken(token);
    if (!payload) {
      res.status(401).json({ ok: false, message: 'Sessão expirada ou inválida. Faça login novamente.' });
      return;
    }
    if (requiredRole === 'Administrador' && payload.role !== 'Administrador') {
      res.status(403).json({
        ok: false,
        message: 'Apenas Administradores podem alterar configurações de servidores.',
      });
      return;
    }
    req.staffUser = payload;
    next();
  };
}

function isPrivateOrDisallowedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').toLowerCase();
  if (
    clean === '::1' ||
    clean === '::' ||
    clean.startsWith('fc') ||
    clean.startsWith('fd') ||
    clean.startsWith('fe80')
  ) {
    return true;
  }
  if (net.isIPv4(clean)) {
    const [a, b] = clean.split('.').map((part) => Number.parseInt(part, 10));
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

async function assertSafeExternalHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL inválida.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Por segurança, o endpoint externo deve utilizar HTTPS.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    !hostname.includes('.') ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Domínio local ou interno não permitido.');
  }
  if (net.isIP(hostname) && isPrivateOrDisallowedIp(hostname)) {
    throw new Error('Endereço IP privado ou reservado não permitido.');
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (records.length === 0) {
      throw new Error('Não foi possível resolver o domínio informado.');
    }
    for (const rec of records) {
      if (isPrivateOrDisallowedIp(rec.address)) {
        throw new Error('O domínio informado aponta para um endereço de rede privada ou reservada.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('rede privada')) throw err;
    throw new Error(`Falha ao resolver o endereço externo (${hostname}).`);
  }
  return parsed;
}

async function assertSafeSmtpHost(rawHost: string): Promise<string> {
  const host = rawHost.trim().toLowerCase();
  if (
    !host ||
    /\s/.test(host) ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('169.254.')
  ) {
    throw new Error('Host SMTP local ou reservado não permitido.');
  }
  if (net.isIP(host)) {
    if (isPrivateOrDisallowedIp(host)) {
      throw new Error('IP SMTP privado ou reservado não permitido.');
    }
    return host;
  }
  const records = await dns.lookup(host, { all: true });
  if (records.length === 0) {
    throw new Error(`Servidor SMTP "${host}" não encontrado no DNS.`);
  }
  for (const rec of records) {
    if (isPrivateOrDisallowedIp(rec.address)) {
      throw new Error('O servidor SMTP aponta para um endereço de rede privada ou reservada.');
    }
  }
  return host;
}

const initialEnvPort = Number.parseInt(process.env.SMTP_PORT || '587', 10);
const initialEnvSecurity =
  process.env.SMTP_SECURITY === 'ssl' || process.env.SMTP_SECURITY === 'none'
    ? process.env.SMTP_SECURITY
    : 'starttls';

let serverConfig: NotificationServersConfig = {
  smtp: {
    enabled: Boolean(process.env.SMTP_HOST),
    host: process.env.SMTP_HOST?.trim() || '',
    port: Number.isInteger(initialEnvPort) && initialEnvPort > 0 && initialEnvPort <= 65535 ? initialEnvPort : 587,
    security: initialEnvSecurity,
    username: process.env.SMTP_USER?.trim() || '',
    fromName: process.env.SMTP_FROM_NAME?.trim() || 'ClaviTech · Controle de Chaves',
    fromEmail: process.env.SMTP_FROM_EMAIL?.trim() || process.env.SMTP_USER?.trim() || '',
    subjectTemplate: 'Aviso de Atraso: Devolução da Chave {chave} ({sala})',
    hasPassword: Boolean(process.env.SMTP_PASS),
  },
  whatsapp: {
    enabled: Boolean(process.env.WHATSAPP_API_URL),
    provider: 'meta-cloud',
    endpointUrl: process.env.WHATSAPP_API_URL?.trim() || '',
    instanceOrPhoneId: process.env.WHATSAPP_INSTANCE_ID?.trim() || '',
    hasToken: Boolean(process.env.WHATSAPP_TOKEN),
  },
  webhook: {
    enabled: Boolean(process.env.WEBHOOK_URL),
    endpointUrl: process.env.WEBHOOK_URL?.trim() || '',
    httpMethod: 'POST',
    authHeaderName: process.env.WEBHOOK_AUTH_HEADER?.trim() || 'Authorization',
    hasAuthToken: Boolean(process.env.WEBHOOK_TOKEN),
  },
  sms: {
    enabled: Boolean(process.env.SMS_API_URL),
    provider: 'twilio',
    endpointUrl: process.env.SMS_API_URL?.trim() || '',
    senderId: process.env.SMS_SENDER_ID?.trim() || 'ClaviTech',
    hasApiKey: Boolean(process.env.SMS_TOKEN),
  },
  policy: {
    autoSendOnOverdue: false,
    repeatIntervalMinutes: 60,
    maxAutoCharges: 3,
    messageTemplate:
      'Olá, {nome}. Consta em nosso sistema o atraso de {atraso} na devolução da chave {chave} ({sala} · {andar}), cujo prazo encerrou às {prazo}. Por favor, devolva a chave ao claviculário imediatamente.',
  },
};

const serverSecrets: ServerNotificationSecrets = {
  smtpPass: process.env.SMTP_PASS || '',
  whatsappToken: process.env.WHATSAPP_TOKEN || '',
  webhookAuthToken: process.env.WEBHOOK_TOKEN || '',
  smsApiKey: process.env.SMS_TOKEN || '',
};

const envConfiguredChannels: NotificationChannelId[] = [
  ...(process.env.SMTP_HOST ? (['smtp'] as const) : []),
  ...(process.env.WHATSAPP_API_URL ? (['whatsapp'] as const) : []),
  ...(process.env.WEBHOOK_URL ? (['webhook'] as const) : []),
  ...(process.env.SMS_API_URL ? (['sms'] as const) : []),
];

const recentDispatchLogs: NotificationDispatchLogEntry[] = [];

function getSanitizedConfig(): NotificationServersConfig {
  return {
    smtp: { ...serverConfig.smtp, hasPassword: Boolean(serverSecrets.smtpPass) },
    whatsapp: { ...serverConfig.whatsapp, hasToken: Boolean(serverSecrets.whatsappToken) },
    webhook: { ...serverConfig.webhook, hasAuthToken: Boolean(serverSecrets.webhookAuthToken) },
    sms: { ...serverConfig.sms, hasApiKey: Boolean(serverSecrets.smsApiKey) },
    policy: { ...serverConfig.policy },
  };
}

function buildSmtpTransport() {
  const { host, port, security, username } = serverConfig.smtp;
  const auth =
    username && serverSecrets.smtpPass
      ? { user: username, pass: serverSecrets.smtpPass }
      : undefined;

  return nodemailer.createTransport({
    host,
    port,
    secure: security === 'ssl',
    requireTLS: security === 'starttls',
    ignoreTLS: security === 'none',
    auth,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

async function sendViaSmtp(params: {
  toEmail: string;
  subject: string;
  text: string;
}): Promise<NotificationChannelDeliveryResult> {
  const timestamp = new Date().toISOString();
  if (!serverConfig.smtp.enabled) {
    return {
      channel: 'smtp',
      channelLabel: 'E-mail (SMTP)',
      status: 'skipped',
      detail: 'Canal SMTP desativado nas configurações.',
      timestamp,
    };
  }
  if (!serverConfig.smtp.host || !serverConfig.smtp.fromEmail) {
    return {
      channel: 'smtp',
      channelLabel: 'E-mail (SMTP)',
      status: 'failed',
      detail: 'Host SMTP ou e-mail remetente não configurado.',
      timestamp,
    };
  }
  if (!params.toEmail || !params.toEmail.includes('@')) {
    return {
      channel: 'smtp',
      channelLabel: 'E-mail (SMTP)',
      status: 'failed',
      detail: 'Solicitante sem endereço de e-mail válido.',
      timestamp,
    };
  }
  try {
    await assertSafeSmtpHost(serverConfig.smtp.host);
    const transporter = buildSmtpTransport();
    const info = await transporter.sendMail({
      from: serverConfig.smtp.fromName
        ? `"${serverConfig.smtp.fromName.replace(/"/g, '')}" <${serverConfig.smtp.fromEmail}>`
        : serverConfig.smtp.fromEmail,
      to: params.toEmail,
      subject: params.subject,
      text: params.text,
    });
    return {
      channel: 'smtp',
      channelLabel: 'E-mail (SMTP)',
      status: 'sent',
      detail: `E-mail aceito pelo servidor SMTP (${info.messageId || 'enviado'}) para ${params.toEmail}.`,
      timestamp,
    };
  } catch (err) {
    return {
      channel: 'smtp',
      channelLabel: 'E-mail (SMTP)',
      status: 'failed',
      detail: err instanceof Error ? err.message : 'Falha na conexão SMTP.',
      timestamp,
    };
  }
}

async function sendViaWhatsApp(params: {
  phone: string;
  requesterName: string;
  messageText: string;
}): Promise<NotificationChannelDeliveryResult> {
  const timestamp = new Date().toISOString();
  if (!serverConfig.whatsapp.enabled) {
    return {
      channel: 'whatsapp',
      channelLabel: 'WhatsApp API',
      status: 'skipped',
      detail: 'Canal WhatsApp desativado nas configurações.',
      timestamp,
    };
  }
  if (!serverConfig.whatsapp.endpointUrl) {
    return {
      channel: 'whatsapp',
      channelLabel: 'WhatsApp API',
      status: 'failed',
      detail: 'URL da API WhatsApp não configurada.',
      timestamp,
    };
  }

  try {
    const safeUrl = await assertSafeExternalHttpsUrl(serverConfig.whatsapp.endpointUrl);
    const digitsOnly = params.phone.replace(/\D/g, '');
    const e164 = digitsOnly.startsWith('55') ? digitsOnly : `55${digitsOnly}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (serverSecrets.whatsappToken) {
      headers.Authorization = `Bearer ${serverSecrets.whatsappToken}`;
    }

    const body =
      serverConfig.whatsapp.provider === 'meta-cloud'
        ? {
            messaging_product: 'whatsapp',
            to: e164,
            type: 'text',
            text: { body: params.messageText },
          }
        : {
            provider: serverConfig.whatsapp.provider,
            instanceId: serverConfig.whatsapp.instanceOrPhoneId,
            to: e164,
            recipientName: params.requesterName,
            message: params.messageText,
          };

    const res = await fetch(safeUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return {
        channel: 'whatsapp',
        channelLabel: 'WhatsApp API',
        status: 'failed',
        detail: `Servidor WhatsApp retornou HTTP ${res.status}.`,
        timestamp,
      };
    }

    return {
      channel: 'whatsapp',
      channelLabel: 'WhatsApp API',
      status: 'sent',
      detail: `Mensagem enviada para +${e164} (HTTP ${res.status}).`,
      timestamp,
    };
  } catch (err) {
    return {
      channel: 'whatsapp',
      channelLabel: 'WhatsApp API',
      status: 'failed',
      detail: err instanceof Error ? err.message : 'Erro ao conectar na API WhatsApp.',
      timestamp,
    };
  }
}

async function sendViaWebhook(payload: Record<string, unknown>): Promise<NotificationChannelDeliveryResult> {
  const timestamp = new Date().toISOString();
  if (!serverConfig.webhook.enabled) {
    return {
      channel: 'webhook',
      channelLabel: 'Webhook HTTP',
      status: 'skipped',
      detail: 'Canal Webhook desativado nas configurações.',
      timestamp,
    };
  }
  if (!serverConfig.webhook.endpointUrl) {
    return {
      channel: 'webhook',
      channelLabel: 'Webhook HTTP',
      status: 'failed',
      detail: 'URL do Webhook não configurada.',
      timestamp,
    };
  }

  try {
    const safeUrl = await assertSafeExternalHttpsUrl(serverConfig.webhook.endpointUrl);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'ClaviTech-Notifier/1.0',
    };
    const headerName = serverConfig.webhook.authHeaderName.trim();
    if (headerName && serverSecrets.webhookAuthToken) {
      headers[headerName] =
        headerName.toLowerCase() === 'authorization' &&
        !serverSecrets.webhookAuthToken.toLowerCase().startsWith('bearer ')
          ? `Bearer ${serverSecrets.webhookAuthToken}`
          : serverSecrets.webhookAuthToken;
    }

    const res = await fetch(safeUrl, {
      method: serverConfig.webhook.httpMethod,
      headers,
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return {
        channel: 'webhook',
        channelLabel: 'Webhook HTTP',
        status: 'failed',
        detail: `Webhook retornou HTTP ${res.status}.`,
        timestamp,
      };
    }

    return {
      channel: 'webhook',
      channelLabel: 'Webhook HTTP',
      status: 'sent',
      detail: `Payload ${serverConfig.webhook.httpMethod} entregue com sucesso (HTTP ${res.status}).`,
      timestamp,
    };
  } catch (err) {
    return {
      channel: 'webhook',
      channelLabel: 'Webhook HTTP',
      status: 'failed',
      detail: err instanceof Error ? err.message : 'Erro ao enviar para o Webhook.',
      timestamp,
    };
  }
}

async function sendViaSms(params: {
  phone: string;
  messageText: string;
}): Promise<NotificationChannelDeliveryResult> {
  const timestamp = new Date().toISOString();
  if (!serverConfig.sms.enabled) {
    return {
      channel: 'sms',
      channelLabel: 'Gateway SMS',
      status: 'skipped',
      detail: 'Gateway SMS desativado nas configurações.',
      timestamp,
    };
  }
  if (!serverConfig.sms.endpointUrl) {
    return {
      channel: 'sms',
      channelLabel: 'Gateway SMS',
      status: 'failed',
      detail: 'URL do gateway SMS não configurada.',
      timestamp,
    };
  }

  try {
    const safeUrl = await assertSafeExternalHttpsUrl(serverConfig.sms.endpointUrl);
    const digitsOnly = params.phone.replace(/\D/g, '');
    const e164 = digitsOnly.startsWith('55') ? `+${digitsOnly}` : `+55${digitsOnly}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (serverSecrets.smsApiKey) {
      headers.Authorization = `Bearer ${serverSecrets.smsApiKey}`;
    }

    const res = await fetch(safeUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        provider: serverConfig.sms.provider,
        from: serverConfig.sms.senderId || 'ClaviTech',
        to: e164,
        message: params.messageText,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return {
        channel: 'sms',
        channelLabel: 'Gateway SMS',
        status: 'failed',
        detail: `Gateway SMS retornou HTTP ${res.status}.`,
        timestamp,
      };
    }

    return {
      channel: 'sms',
      channelLabel: 'Gateway SMS',
      status: 'sent',
      detail: `SMS encaminhado para ${e164} (HTTP ${res.status}).`,
      timestamp,
    };
  } catch (err) {
    return {
      channel: 'sms',
      channelLabel: 'Gateway SMS',
      status: 'failed',
      detail: err instanceof Error ? err.message : 'Erro ao conectar no gateway SMS.',
      timestamp,
    };
  }
}

let cachedApp: express.Express | null = null;
let bootstrapPromise: Promise<void> | null = null;

async function ensureSupabaseBootstrapped() {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      if (isSupabaseConfigured()) {
        try {
          const boot = await loadVaultStateFromSupabase();
          const loadedOps = boot.state?.operators;
          if (Array.isArray(loadedOps) && loadedOps.length > 0) {
            staffRegistry = loadedOps.map((o) =>
              createStaffRecord(o.id, o.registration, o.fullName, o.role, o.pin, Boolean(o.active)),
            );
          }
          console.log('Supabase persistence enabled (project connected).');
        } catch (err) {
          console.warn('Supabase preload warning:', err instanceof Error ? err.message : err);
        }
      } else {
        console.warn('Supabase persistence not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).');
      }
    })();
  }
  await bootstrapPromise;
}

export async function createServerApp(): Promise<express.Express> {
  await ensureSupabaseBootstrapped();
  if (cachedApp) return cachedApp;

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Load persisted KeyVaultState from Supabase
  app.get('/api/vault/state', async (_req: Request, res: Response) => {
    try {
      const result = await loadVaultStateFromSupabase();
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({
        ok: false,
        configured: isSupabaseConfigured(),
        hasData: false,
        state: null,
        message: err instanceof Error ? err.message : 'Erro ao carregar dados do Supabase.',
      });
    }
  });

  // Persist KeyVaultState to Supabase
  app.put('/api/vault/state', async (req: Request, res: Response) => {
    try {
      const incoming = req.body?.state as KeyVaultState | undefined;
      if (!incoming || !Array.isArray(incoming.keys) || !Array.isArray(incoming.operators)) {
        res.status(400).json({ ok: false, message: 'Payload de estado inválido.' });
        return;
      }

      const saved = await saveVaultStateToSupabase(incoming);
      if (incoming.operators.length > 0) {
        staffRegistry = incoming.operators.map((o) =>
          createStaffRecord(o.id, o.registration, o.fullName, o.role, o.pin, Boolean(o.active)),
        );
      }
      res.json({ ok: true, saved });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Erro ao salvar dados no Supabase.',
      });
    }
  });

  // Staff Session Issue (verifies against Supabase Auth/Postgres or fallback scrypt registry)
  app.post('/api/staff/session', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkLoginRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        message: 'Muitas tentativas de autenticação. Aguarde um minuto e tente novamente.',
      });
      return;
    }

    const rawIdentifier =
      typeof req.body?.registration === 'string' ? req.body.registration.trim() : '';
    const registration = rawIdentifier.toUpperCase();
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';

    if (!rawIdentifier || !pin) {
      res.status(400).json({ ok: false, message: 'Informe matrícula/e-mail e senha.' });
      return;
    }

    if (isSupabaseConfigured()) {
      try {
        const sbAuth = await authenticateOperatorWithSupabase(rawIdentifier, pin);
        if (!sbAuth.ok || !sbAuth.user) {
          res.status(sbAuth.statusCode ?? 401).json({
            ok: false,
            message: sbAuth.message ?? 'Matrícula/e-mail ou senha inválidos.',
          });
          return;
        }

        const matchedUser = sbAuth.user;
        const token = signStaffToken({
          id: matchedUser.id,
          registration: matchedUser.registration,
          fullName: matchedUser.fullName,
          role: matchedUser.role,
          exp: Date.now() + SESSION_TTL_MS,
        });

        res.json({
          ok: true,
          token,
          user: matchedUser,
        });
        return;
      } catch (err) {
        res.status(500).json({
          ok: false,
          message: err instanceof Error ? err.message : 'Erro ao autenticar no Supabase.',
        });
        return;
      }
    }

    const matched = staffRegistry.find((u) => u.registration === registration);
    if (!matched || !verifyPinHash(pin, matched.salt, matched.pinHash)) {
      res.status(401).json({ ok: false, message: 'Credenciais da equipe inválidas.' });
      return;
    }
    if (!matched.active) {
      res.status(403).json({ ok: false, message: 'Cadastro da equipe está inativo.' });
      return;
    }

    const token = signStaffToken({
      id: matched.id,
      registration: matched.registration,
      fullName: matched.fullName,
      role: matched.role,
      exp: Date.now() + SESSION_TTL_MS,
    });

    res.json({
      ok: true,
      token,
      user: {
        id: matched.id,
        registration: matched.registration,
        fullName: matched.fullName,
        role: matched.role,
      },
    });
  });

  // Sync updated operator credentials (Admin-only)
  app.post('/api/staff/sync-operators', requireStaff('Administrador'), async (req: AuthenticatedRequest, res: Response) => {
    const incoming = req.body?.operators;
    if (!Array.isArray(incoming) || incoming.length === 0) {
      res.status(400).json({ ok: false, message: 'Lista de operadores inválida.' });
      return;
    }

    const nextRegistry: StaffCredentialRecord[] = [];
    const validOperators: OperatorUser[] = [];
    for (const item of incoming) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        typeof item.registration !== 'string' ||
        typeof item.fullName !== 'string' ||
        typeof item.pin !== 'string' ||
        (item.role !== 'Operador' && item.role !== 'Administrador')
      ) {
        continue;
      }
      validOperators.push(item as OperatorUser);
      nextRegistry.push(
        createStaffRecord(
          item.id,
          item.registration,
          item.fullName,
          item.role,
          item.pin,
          Boolean(item.active),
        ),
      );
    }

    if (!nextRegistry.some((o) => o.role === 'Administrador' && o.active)) {
      res.status(400).json({
        ok: false,
        message: 'É obrigatório manter pelo menos 1 Administrador ativo.',
      });
      return;
    }

    staffRegistry = nextRegistry;
    if (isSupabaseConfigured()) {
      await Promise.allSettled(
        validOperators.map((op) => ensureSupabaseAuthUserForOperator(op)),
      );
    }
    res.json({ ok: true, count: staffRegistry.length });
  });

  // Read sanitized notification server status (never exposes passwords/tokens)
  app.get('/api/notifications/status', requireStaff(), (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      ok: true,
      snapshot: {
        config: getSanitizedConfig(),
        envConfiguredChannels,
        recentLogs: recentDispatchLogs.slice(0, 20),
      },
    });
  });

  // Update notification server configuration & secrets (Admin-only)
  app.post('/api/notifications/config', requireStaff('Administrador'), async (req: AuthenticatedRequest, res: Response) => {
    const incomingConfig = req.body?.config as NotificationServersConfig | undefined;
    const secrets = (req.body?.secrets ?? {}) as {
      smtpPass?: string;
      clearSmtpPass?: boolean;
      whatsappToken?: string;
      clearWhatsappToken?: boolean;
      webhookAuthToken?: string;
      clearWebhookAuthToken?: boolean;
      smsApiKey?: string;
      clearSmsApiKey?: boolean;
    };

    if (!incomingConfig || typeof incomingConfig !== 'object') {
      res.status(400).json({ ok: false, message: 'Payload de configuração inválido.' });
      return;
    }

    try {
      if (incomingConfig.smtp?.enabled && incomingConfig.smtp.host) {
        await assertSafeSmtpHost(incomingConfig.smtp.host);
      }
      if (incomingConfig.whatsapp?.enabled && incomingConfig.whatsapp.endpointUrl) {
        await assertSafeExternalHttpsUrl(incomingConfig.whatsapp.endpointUrl);
      }
      if (incomingConfig.webhook?.enabled && incomingConfig.webhook.endpointUrl) {
        await assertSafeExternalHttpsUrl(incomingConfig.webhook.endpointUrl);
      }
      if (incomingConfig.sms?.enabled && incomingConfig.sms.endpointUrl) {
        await assertSafeExternalHttpsUrl(incomingConfig.sms.endpointUrl);
      }
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Endereço de servidor inválido ou não permitido.',
      });
      return;
    }

    serverConfig = {
      smtp: {
        enabled: Boolean(incomingConfig.smtp?.enabled),
        host: String(incomingConfig.smtp?.host || '').trim(),
        port: Math.max(1, Math.min(65535, Math.round(Number(incomingConfig.smtp?.port) || 587))),
        security:
          incomingConfig.smtp?.security === 'ssl' || incomingConfig.smtp?.security === 'none'
            ? incomingConfig.smtp.security
            : 'starttls',
        username: String(incomingConfig.smtp?.username || '').trim(),
        fromName: String(incomingConfig.smtp?.fromName || 'ClaviTech · Controle de Chaves').trim(),
        fromEmail: String(incomingConfig.smtp?.fromEmail || '').trim(),
        subjectTemplate: String(
          incomingConfig.smtp?.subjectTemplate || 'Aviso de Atraso: Devolução da Chave {chave} ({sala})',
        ).trim(),
      },
      whatsapp: {
        enabled: Boolean(incomingConfig.whatsapp?.enabled),
        provider: incomingConfig.whatsapp?.provider || 'meta-cloud',
        endpointUrl: String(incomingConfig.whatsapp?.endpointUrl || '').trim(),
        instanceOrPhoneId: String(incomingConfig.whatsapp?.instanceOrPhoneId || '').trim(),
      },
      webhook: {
        enabled: Boolean(incomingConfig.webhook?.enabled),
        endpointUrl: String(incomingConfig.webhook?.endpointUrl || '').trim(),
        httpMethod: incomingConfig.webhook?.httpMethod === 'PUT' ? 'PUT' : 'POST',
        authHeaderName: String(incomingConfig.webhook?.authHeaderName || 'Authorization').trim(),
      },
      sms: {
        enabled: Boolean(incomingConfig.sms?.enabled),
        provider: incomingConfig.sms?.provider || 'twilio',
        endpointUrl: String(incomingConfig.sms?.endpointUrl || '').trim(),
        senderId: String(incomingConfig.sms?.senderId || 'ClaviTech').trim(),
      },
      policy: {
        autoSendOnOverdue: Boolean(incomingConfig.policy?.autoSendOnOverdue),
        repeatIntervalMinutes: Math.max(
          5,
          Math.min(1440, Math.round(Number(incomingConfig.policy?.repeatIntervalMinutes) || 60)),
        ),
        maxAutoCharges: Math.max(
          1,
          Math.min(20, Math.round(Number(incomingConfig.policy?.maxAutoCharges) || 3)),
        ),
        messageTemplate: String(incomingConfig.policy?.messageTemplate || serverConfig.policy.messageTemplate).trim(),
      },
    };

    if (secrets.clearSmtpPass) serverSecrets.smtpPass = '';
    else if (typeof secrets.smtpPass === 'string' && secrets.smtpPass.length > 0) {
      serverSecrets.smtpPass = secrets.smtpPass;
    }

    if (secrets.clearWhatsappToken) serverSecrets.whatsappToken = '';
    else if (typeof secrets.whatsappToken === 'string' && secrets.whatsappToken.length > 0) {
      serverSecrets.whatsappToken = secrets.whatsappToken;
    }

    if (secrets.clearWebhookAuthToken) serverSecrets.webhookAuthToken = '';
    else if (typeof secrets.webhookAuthToken === 'string' && secrets.webhookAuthToken.length > 0) {
      serverSecrets.webhookAuthToken = secrets.webhookAuthToken;
    }

    if (secrets.clearSmsApiKey) serverSecrets.smsApiKey = '';
    else if (typeof secrets.smsApiKey === 'string' && secrets.smsApiKey.length > 0) {
      serverSecrets.smsApiKey = secrets.smsApiKey;
    }

    res.json({
      ok: true,
      message: 'Configurações dos servidores atualizadas no backend.',
      snapshot: {
        config: getSanitizedConfig(),
        envConfiguredChannels,
        recentLogs: recentDispatchLogs.slice(0, 20),
      },
    });
  });

  // Test a single configured channel (Admin-only)
  app.post('/api/notifications/test', requireStaff('Administrador'), async (req: AuthenticatedRequest, res: Response) => {
    const channel = req.body?.channel as NotificationChannelId | undefined;
    const testRecipient = typeof req.body?.testRecipient === 'string' ? req.body.testRecipient.trim() : '';

    if (channel === 'smtp') {
      if (!serverConfig.smtp.host) {
        res.status(400).json({ ok: false, message: 'Informe e salve o host SMTP antes de testar.' });
        return;
      }
      try {
        await assertSafeSmtpHost(serverConfig.smtp.host);
        const transporter = buildSmtpTransport();
        await transporter.verify();
        if (testRecipient) {
          if (!testRecipient.includes('@')) {
            res.status(400).json({ ok: false, message: 'Informe um e-mail destinatário válido para o teste.' });
            return;
          }
          await transporter.sendMail({
            from: serverConfig.smtp.fromName
              ? `"${serverConfig.smtp.fromName.replace(/"/g, '')}" <${serverConfig.smtp.fromEmail || serverConfig.smtp.username}>`
              : serverConfig.smtp.fromEmail || serverConfig.smtp.username,
            to: testRecipient,
            subject: 'ClaviTech · Teste de Servidor SMTP para Cobranças',
            text: 'Conexão SMTP validada com sucesso. O ClaviTech está pronto para enviar cobranças de chaves em atraso.',
          });
          res.json({
            ok: true,
            message: `Conexão SMTP verificada e e-mail de teste enviado para ${testRecipient}.`,
          });
          return;
        }
        res.json({
          ok: true,
          message: `Conexão com o servidor SMTP ${serverConfig.smtp.host}:${serverConfig.smtp.port} verificada com sucesso!`,
        });
      } catch (err) {
        res.status(502).json({
          ok: false,
          message: err instanceof Error ? err.message : 'Falha ao conectar no servidor SMTP.',
        });
      }
      return;
    }

    if (channel === 'whatsapp') {
      const result = await sendViaWhatsApp({
        phone: testRecipient || '31999990000',
        requesterName: 'Teste ClaviTech',
        messageText: '[Teste ClaviTech] Verificação do servidor WhatsApp para cobranças de chaves em atraso.',
      });
      res.status(result.status === 'sent' ? 200 : 502).json({
        ok: result.status === 'sent',
        message: result.detail,
      });
      return;
    }

    if (channel === 'webhook') {
      const result = await sendViaWebhook({
        event: 'clavitech.overdue_notice.test',
        timestamp: new Date().toISOString(),
        actor: req.staffUser?.fullName || 'Administrador',
        message: 'Teste de conectividade Webhook do ClaviTech.',
      });
      res.status(result.status === 'sent' ? 200 : 502).json({
        ok: result.status === 'sent',
        message: result.detail,
      });
      return;
    }

    if (channel === 'sms') {
      const result = await sendViaSms({
        phone: testRecipient || '31999990000',
        messageText: '[Teste ClaviTech] Verificação do gateway SMS para cobranças de atraso.',
      });
      res.status(result.status === 'sent' ? 200 : 502).json({
        ok: result.status === 'sent',
        message: result.detail,
      });
      return;
    }

    res.status(400).json({ ok: false, message: 'Canal de teste inválido.' });
  });

  // Dispatch overdue collection notice through all enabled servers (Operator or Admin)
  app.post('/api/notifications/dispatch', requireStaff(), async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      requester?: {
        fullName?: string;
        registration?: string;
        department?: string;
        email?: string;
        phone?: string;
      };
      key?: {
        code?: string;
        name?: string;
        floor?: string;
        cabinet?: string;
        slotFormatted?: string;
      };
      dueAt?: string;
      overdueDuration?: string;
      chargeCount?: number;
      isAutomatic?: boolean;
      subjectText?: string;
      messageText?: string;
    };

    if (!body?.requester?.fullName || !body?.key?.code || !body?.messageText) {
      res.status(400).json({ ok: false, message: 'Dados incompletos para envio da cobrança.' });
      return;
    }

    const enabledCount = [
      serverConfig.smtp.enabled,
      serverConfig.whatsapp.enabled,
      serverConfig.webhook.enabled,
      serverConfig.sms.enabled,
    ].filter(Boolean).length;

    if (enabledCount === 0) {
      res.json({
        ok: false,
        noServersConfigured: true,
        summary:
          'Cobrança registrada no painel. Nenhum servidor externo (SMTP, WhatsApp, Webhook ou SMS) está ativado em Administração → Servidores de Cobrança.',
        results: [],
      });
      return;
    }

    const webhookPayload = {
      event: 'clavitech.overdue_notice',
      timestamp: new Date().toISOString(),
      isAutomatic: Boolean(body.isAutomatic),
      dispatchedBy: req.staffUser?.fullName || 'Operador',
      chargeCount: body.chargeCount ?? 1,
      overdueDuration: body.overdueDuration || '',
      dueAt: body.dueAt || '',
      requester: body.requester,
      key: body.key,
      message: body.messageText,
    };

    const promises: Promise<NotificationChannelDeliveryResult>[] = [];
    if (serverConfig.smtp.enabled) {
      promises.push(
        sendViaSmtp({
          toEmail: body.requester.email || '',
          subject: body.subjectText || `Aviso de Atraso: Chave ${body.key.code}`,
          text: body.messageText,
        }),
      );
    }
    if (serverConfig.whatsapp.enabled) {
      promises.push(
        sendViaWhatsApp({
          phone: body.requester.phone || '',
          requesterName: body.requester.fullName,
          messageText: body.messageText,
        }),
      );
    }
    if (serverConfig.webhook.enabled) {
      promises.push(sendViaWebhook(webhookPayload));
    }
    if (serverConfig.sms.enabled) {
      promises.push(
        sendViaSms({
          phone: body.requester.phone || '',
          messageText: body.messageText,
        }),
      );
    }

    const results = await Promise.all(promises);
    const sentChannels = results.filter((r) => r.status === 'sent');
    const failedChannels = results.filter((r) => r.status === 'failed');

    const logEntry: NotificationDispatchLogEntry = {
      id: `disp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      requesterName: `${body.requester.fullName} (${body.requester.registration || ''})`,
      requesterContact: `${body.requester.email || ''} · ${body.requester.phone || ''}`.trim(),
      keyCode: body.key.code,
      isAutomatic: Boolean(body.isAutomatic),
      results,
    };
    recentDispatchLogs.unshift(logEntry);
    if (recentDispatchLogs.length > 30) recentDispatchLogs.length = 30;

    let summary = '';
    if (sentChannels.length > 0 && failedChannels.length === 0) {
      summary = `Cobrança enviada via ${sentChannels.map((c) => c.channelLabel).join(', ')}.`;
    } else if (sentChannels.length > 0 && failedChannels.length > 0) {
      summary = `Enviado por ${sentChannels.map((c) => c.channelLabel).join(', ')}; falha em ${failedChannels
        .map((c) => `${c.channelLabel}: ${c.detail}`)
        .join(' | ')}.`;
    } else {
      summary = `Falha no envio pelos servidores (${failedChannels
        .map((c) => `${c.channelLabel}: ${c.detail}`)
        .join(' | ')}).`;
    }

    res.json({
      ok: sentChannels.length > 0,
      noServersConfigured: false,
      summary,
      results,
      recentLogs: recentDispatchLogs.slice(0, 20),
    });
  });

  if (!process.env.VERCEL) {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  cachedApp = app;
  return app;
}

if (!process.env.VERCEL) {
  createServerApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`ClaviTech server running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start ClaviTech server:', err);
      process.exit(1);
    });
}
