import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  Globe,
  KeyRound,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  Server,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  validateEmail,
  validateHttpsEndpointUrl,
  validateNotificationServersConfig,
  validateNotificationText,
  validatePortNumber,
  validateServerHost,
  type ServerConfigFieldErrors,
} from '../services/fieldValidation';
import {
  DEFAULT_NOTIFICATION_SERVERS_CONFIG,
  keyVaultEngine,
  renderCollectionTemplate,
} from '../services/keyVaultEngine';
import {
  fetchServerNotificationStatus,
  saveServerNotificationConfig,
  testNotificationChannel,
  type ServerSecretInputs,
} from '../services/notificationClient';
import { soundAlert } from '../services/soundAlert';
import type {
  KeyVaultState,
  NotificationChannelId,
  NotificationDispatchLogEntry,
  NotificationServersConfig,
  SmsProvider,
  SmtpSecurityMode,
  WhatsAppProvider,
} from '../types/keyVault';
import { ConfirmActionModal } from './ConfirmActionModal';

interface NotificationServersPanelProps {
  state: KeyVaultState;
  adminLabel: string;
  onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void;
}

const TEMPLATE_VARIABLES = [
  '{nome}',
  '{matricula}',
  '{chave}',
  '{sala}',
  '{andar}',
  '{atraso}',
  '{prazo}',
] as const;

export const NotificationServersPanel: React.FC<NotificationServersPanelProps> = ({
  state,
  adminLabel,
  onFeedback,
}) => {
  const initialConfig = state.notificationServers ?? DEFAULT_NOTIFICATION_SERVERS_CONFIG;
  const [draft, setDraft] = useState<NotificationServersConfig>(initialConfig);
  const [activeChannel, setActiveChannel] = useState<NotificationChannelId>('smtp');
  const [fieldErrors, setFieldErrors] = useState<ServerConfigFieldErrors>({});

  // Ephemeral secrets kept only in component state during entry, sent to server memory on save
  const [smtpPassInput, setSmtpPassInput] = useState('');
  const [whatsappTokenInput, setWhatsappTokenInput] = useState('');
  const [webhookTokenInput, setWebhookTokenInput] = useState('');
  const [smsApiKeyInput, setSmsApiKeyInput] = useState('');

  const [envChannels, setEnvChannels] = useState<NotificationChannelId[]>([]);
  const [recentLogs, setRecentLogs] = useState<NotificationDispatchLogEntry[]>([]);
  const [testRecipient, setTestRecipient] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [testingChannel, setTestingChannel] = useState<NotificationChannelId | null>(null);
  const [channelTestResult, setChannelTestResult] = useState<{
    channel: NotificationChannelId;
    ok: boolean;
    message: string;
  } | null>(null);
  const [pendingClearChannel, setPendingClearChannel] = useState<NotificationChannelId | null>(null);
  const [clearingSecret, setClearingSecret] = useState(false);

  useEffect(() => {
    setDraft(state.notificationServers ?? DEFAULT_NOTIFICATION_SERVERS_CONFIG);
  }, [state.notificationServers]);

  const refreshServerStatus = async () => {
    const res = await fetchServerNotificationStatus();
    if (res.ok && res.snapshot) {
      setEnvChannels(res.snapshot.envConfiguredChannels);
      setRecentLogs(res.snapshot.recentLogs);
      setDraft((prev) => ({
        smtp: {
          ...prev.smtp,
          ...(res.snapshot!.config.smtp.host && !prev.smtp.host ? res.snapshot!.config.smtp : {}),
          hasPassword: res.snapshot!.config.smtp.hasPassword,
        },
        whatsapp: {
          ...prev.whatsapp,
          ...(res.snapshot!.config.whatsapp.endpointUrl && !prev.whatsapp.endpointUrl
            ? res.snapshot!.config.whatsapp
            : {}),
          hasToken: res.snapshot!.config.whatsapp.hasToken,
        },
        webhook: {
          ...prev.webhook,
          ...(res.snapshot!.config.webhook.endpointUrl && !prev.webhook.endpointUrl
            ? res.snapshot!.config.webhook
            : {}),
          hasAuthToken: res.snapshot!.config.webhook.hasAuthToken,
        },
        sms: {
          ...prev.sms,
          ...(res.snapshot!.config.sms.endpointUrl && !prev.sms.endpointUrl
            ? res.snapshot!.config.sms
            : {}),
          hasApiKey: res.snapshot!.config.sms.hasApiKey,
        },
        policy: prev.policy,
      }));
    }
  };

  useEffect(() => {
    refreshServerStatus();
  }, []);

  const clearFieldError = (key: string) => {
    if (!fieldErrors[key]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const validateSingleServerField = (key: string, value: string) => {
    if (!value.trim()) return;
    let check: { valid: boolean; message?: string } = { valid: true };
    if (key === 'smtp.host') check = validateServerHost(value);
    else if (key === 'smtp.port') check = validatePortNumber(value);
    else if (key === 'smtp.fromEmail') check = validateEmail(value);
    else if (key === 'smtp.fromName') check = validateNotificationText(value, 'o nome remetente', 2, 80);
    else if (key === 'smtp.subjectTemplate') {
      check = validateNotificationText(value, 'o assunto do e-mail', 5, 160);
    } else if (key === 'whatsapp.endpointUrl') {
      check = validateHttpsEndpointUrl(value, 'URL da API WhatsApp');
    } else if (key === 'webhook.endpointUrl') {
      check = validateHttpsEndpointUrl(value, 'URL do Webhook');
    } else if (key === 'sms.endpointUrl') {
      check = validateHttpsEndpointUrl(value, 'URL do gateway SMS');
    } else if (key === 'policy.messageTemplate') {
      check = validateNotificationText(value, 'o modelo da mensagem', 10, 1200);
    }

    setFieldErrors((prev) => {
      const next = { ...prev };
      if (check.valid) delete next[key];
      else if (check.message) next[key] = check.message;
      return next;
    });
  };

  const applySmtpPreset = (preset: 'office365' | 'gmail' | 'ssl465') => {
    setDraft((prev) => ({
      ...prev,
      smtp: {
        ...prev.smtp,
        enabled: true,
        host:
          preset === 'office365'
            ? 'smtp.office365.com'
            : preset === 'gmail'
              ? 'smtp.gmail.com'
              : prev.smtp.host || 'smtp.empresa.com.br',
        port: preset === 'ssl465' ? 465 : 587,
        security: preset === 'ssl465' ? 'ssl' : 'starttls',
      },
    }));
    clearFieldError('smtp.host');
    clearFieldError('smtp.port');
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateNotificationServersConfig(draft);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      onFeedback({
        type: 'error',
        text: validation.firstError ?? 'Corrija os campos destacados antes de salvar.',
      });
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const secrets: ServerSecretInputs = {
        ...(smtpPassInput ? { smtpPass: smtpPassInput } : {}),
        ...(whatsappTokenInput ? { whatsappToken: whatsappTokenInput } : {}),
        ...(webhookTokenInput ? { webhookAuthToken: webhookTokenInput } : {}),
        ...(smsApiKeyInput ? { smsApiKey: smsApiKeyInput } : {}),
      };

      const serverRes = await saveServerNotificationConfig(draft, secrets);
      if (!serverRes.ok) {
        onFeedback({ type: 'error', text: serverRes.message });
        return;
      }

      const syncedConfig: NotificationServersConfig = serverRes.snapshot?.config ?? {
        ...draft,
        smtp: { ...draft.smtp, hasPassword: Boolean(draft.smtp.hasPassword || smtpPassInput) },
        whatsapp: {
          ...draft.whatsapp,
          hasToken: Boolean(draft.whatsapp.hasToken || whatsappTokenInput),
        },
        webhook: {
          ...draft.webhook,
          hasAuthToken: Boolean(draft.webhook.hasAuthToken || webhookTokenInput),
        },
        sms: { ...draft.sms, hasApiKey: Boolean(draft.sms.hasApiKey || smsApiKeyInput) },
      };

      const localRes = keyVaultEngine.updateNotificationServersConfig(syncedConfig, adminLabel);
      setSmtpPassInput('');
      setWhatsappTokenInput('');
      setWebhookTokenInput('');
      setSmsApiKeyInput('');

      if (serverRes.snapshot) {
        setRecentLogs(serverRes.snapshot.recentLogs);
        setEnvChannels(serverRes.snapshot.envConfiguredChannels);
      }

      if (localRes.ok) {
        soundAlert.playSuccessChime();
        onFeedback({ type: 'success', text: localRes.message });
      } else {
        onFeedback({ type: 'error', text: localRes.message });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleClearSecret = async (channel: NotificationChannelId) => {
    setClearingSecret(true);
    try {
      const secrets: ServerSecretInputs = {};
      if (channel === 'smtp') {
        secrets.clearSmtpPass = true;
        setSmtpPassInput('');
      } else if (channel === 'whatsapp') {
        secrets.clearWhatsappToken = true;
        setWhatsappTokenInput('');
      } else if (channel === 'webhook') {
        secrets.clearWebhookAuthToken = true;
        setWebhookTokenInput('');
      } else if (channel === 'sms') {
        secrets.clearSmsApiKey = true;
        setSmsApiKeyInput('');
      }

      const res = await saveServerNotificationConfig(draft, secrets);
      if (res.ok && res.snapshot) {
        keyVaultEngine.updateNotificationServersConfig(res.snapshot.config, adminLabel);
        onFeedback({ type: 'success', text: 'Credencial removida da memória do servidor.' });
      } else {
        onFeedback({ type: 'error', text: res.message });
      }
    } finally {
      setClearingSecret(false);
      setPendingClearChannel(null);
    }
  };

  const handleTestChannel = async (channel: NotificationChannelId) => {
    const validation = validateNotificationServersConfig(draft);
    const channelPrefix = `${channel}.`;
    const channelErr = Object.entries(validation.errors).find(([k]) => k.startsWith(channelPrefix));
    if (channelErr) {
      setFieldErrors((prev) => ({ ...prev, [channelErr[0]]: channelErr[1] }));
      setChannelTestResult({ channel, ok: false, message: channelErr[1] });
      return;
    }

    setTestingChannel(channel);
    setChannelTestResult(null);
    try {
      // Save latest non-empty settings/secrets to server before testing
      const secrets: ServerSecretInputs = {
        ...(smtpPassInput ? { smtpPass: smtpPassInput } : {}),
        ...(whatsappTokenInput ? { whatsappToken: whatsappTokenInput } : {}),
        ...(webhookTokenInput ? { webhookAuthToken: webhookTokenInput } : {}),
        ...(smsApiKeyInput ? { smsApiKey: smsApiKeyInput } : {}),
      };
      const saveRes = await saveServerNotificationConfig(draft, secrets);
      if (!saveRes.ok) {
        setChannelTestResult({ channel, ok: false, message: saveRes.message });
        return;
      }

      const recipient =
        channel === 'smtp' ? testRecipient.trim() : channel === 'whatsapp' || channel === 'sms' ? testPhone.trim() : '';
      const testRes = await testNotificationChannel(channel, recipient || undefined);
      setChannelTestResult({ channel, ok: testRes.ok, message: testRes.message });
      if (testRes.ok) {
        soundAlert.playSuccessChime();
      }
      await refreshServerStatus();
    } finally {
      setTestingChannel(null);
    }
  };

  const insertVariable = (variable: string) => {
    setDraft((prev) => ({
      ...prev,
      policy: {
        ...prev.policy,
        messageTemplate: `${prev.policy.messageTemplate}${prev.policy.messageTemplate.endsWith(' ') ? '' : ' '}${variable}`,
      },
    }));
    clearFieldError('policy.messageTemplate');
  };

  const renderedPreview = useMemo(() => {
    return renderCollectionTemplate(draft.policy.messageTemplate, {
      nome: 'Rafael Mendes Vasconcelos',
      matricula: 'MAT-44812',
      chave: 'CH-008',
      sala: 'Laboratório Digital 0008',
      andar: 'Térreo',
      atraso: '42min',
      prazo: '14:30',
    });
  }, [draft.policy.messageTemplate]);

  const channelsMeta: {
    id: NotificationChannelId;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    enabled: boolean;
    ready: boolean;
  }[] = [
    {
      id: 'smtp',
      title: 'E-mail Corporativo (SMTP)',
      subtitle: draft.smtp.host ? `${draft.smtp.host}:${draft.smtp.port}` : 'Não configurado',
      icon: <Mail className="h-5 w-5" />,
      enabled: draft.smtp.enabled,
      ready: Boolean(draft.smtp.host && draft.smtp.fromEmail),
    },
    {
      id: 'whatsapp',
      title: 'WhatsApp API',
      subtitle: draft.whatsapp.endpointUrl ? draft.whatsapp.provider : 'Não configurado',
      icon: <MessageSquare className="h-5 w-5" />,
      enabled: draft.whatsapp.enabled,
      ready: Boolean(draft.whatsapp.endpointUrl),
    },
    {
      id: 'webhook',
      title: 'Webhook / ERP / Teams',
      subtitle: draft.webhook.endpointUrl ? `${draft.webhook.httpMethod} HTTPS` : 'Não configurado',
      icon: <Globe className="h-5 w-5" />,
      enabled: draft.webhook.enabled,
      ready: Boolean(draft.webhook.endpointUrl),
    },
    {
      id: 'sms',
      title: 'Gateway SMS',
      subtitle: draft.sms.endpointUrl ? draft.sms.provider : 'Não configurado',
      icon: <Smartphone className="h-5 w-5" />,
      enabled: draft.sms.enabled,
      ready: Boolean(draft.sms.endpointUrl),
    },
  ];

  const activeCount = channelsMeta.filter((c) => c.enabled).length;

  return (
    <div className="space-y-6">
      {/* Overview Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Server className="h-5 w-5 text-[var(--brand-primary)]" />
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Servidores de Cobrança para Chaves em Atraso
              </h2>
              <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--brand-primary)] tabular-nums">
                {activeCount}/4 ativos
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Configure os servidores reais utilizados ao acionar &quot;Cobrar Solicitante&quot; ou no disparo automático de atrasos. Senhas e tokens são mantidos apenas na memória do servidor (nunca no navegador).
            </p>
          </div>
        </div>

        {/* 4 Channel Selector Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {channelsMeta.map((ch) => {
            const isSelected = activeChannel === ch.id;
            const hasEnv = envChannels.includes(ch.id);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setActiveChannel(ch.id)}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft-tint)] ring-1 ring-[var(--brand-primary)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      ch.enabled
                        ? 'bg-[var(--brand-primary)] text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {ch.icon}
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      ch.enabled
                        ? ch.ready
                          ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {ch.enabled ? (ch.ready ? 'Ativo' : 'Pendente') : 'Desativado'}
                  </span>
                </div>

                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#0F172A] truncate">
                    {ch.title}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500 truncate">
                    {hasEnv ? `${ch.subtitle} · ENV` : ch.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Form */}
      <form onSubmit={handleSaveAll} noValidate className="space-y-6">
        {/* CHANNEL 1: SMTP */}
        {activeChannel === 'smtp' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Servidor de E-mail Corporativo (SMTP)
                </h3>
                <p className="text-xs text-slate-500">
                  Envia notificações formais de cobrança diretamente para o e-mail do solicitante atrasado.
                </p>
              </div>

              <label className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-bold text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.smtp.enabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      smtp: { ...prev.smtp, enabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                Ativar servidor SMTP
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500">Modelos rápidos:</span>
              <button
                type="button"
                onClick={() => applySmtpPreset('office365')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
              >
                Microsoft 365 (587 · STARTTLS)
              </button>
              <button
                type="button"
                onClick={() => applySmtpPreset('gmail')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
              >
                Google Workspace (587 · STARTTLS)
              </button>
              <button
                type="button"
                onClick={() => applySmtpPreset('ssl465')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
              >
                SSL/TLS Padrão (465)
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label htmlFor="smtp-host" className="mb-1 block text-xs font-semibold text-slate-600">
                  Host SMTP *
                </label>
                <input
                  id="smtp-host"
                  type="text"
                  value={draft.smtp.host}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, smtp: { ...prev.smtp, host: e.target.value } }));
                    clearFieldError('smtp.host');
                  }}
                  onBlur={() => validateSingleServerField('smtp.host', draft.smtp.host)}
                  placeholder="Ex: smtp.office365.com"
                  aria-invalid={Boolean(fieldErrors['smtp.host'])}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['smtp.host']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['smtp.host'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['smtp.host']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="smtp-port" className="mb-1 block text-xs font-semibold text-slate-600">
                  Porta *
                </label>
                <input
                  id="smtp-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={draft.smtp.port}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      smtp: { ...prev.smtp, port: Number.parseInt(e.target.value || '0', 10) || 0 },
                    }));
                    clearFieldError('smtp.port');
                  }}
                  onBlur={() => validateSingleServerField('smtp.port', String(draft.smtp.port))}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none tabular-nums ${
                    fieldErrors['smtp.port']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['smtp.port'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['smtp.port']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="smtp-sec" className="mb-1 block text-xs font-semibold text-slate-600">
                  Segurança
                </label>
                <select
                  id="smtp-sec"
                  value={draft.smtp.security}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      smtp: { ...prev.smtp, security: e.target.value as SmtpSecurityMode },
                    }))
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                >
                  <option value="starttls">STARTTLS (Porta 587)</option>
                  <option value="ssl">SSL/TLS (Porta 465)</option>
                  <option value="none">Sem criptografia</option>
                </select>
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="smtp-user" className="mb-1 block text-xs font-semibold text-slate-600">
                  Usuário / Login SMTP *
                </label>
                <input
                  id="smtp-user"
                  type="text"
                  value={draft.smtp.username}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      smtp: { ...prev.smtp, username: e.target.value },
                    }));
                    clearFieldError('smtp.username');
                  }}
                  placeholder="claviculario@empresa.com.br"
                  aria-invalid={Boolean(fieldErrors['smtp.username'])}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['smtp.username']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['smtp.username'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['smtp.username']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-6">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="smtp-pass" className="text-xs font-semibold text-slate-600">
                    Senha / App Password SMTP
                  </label>
                  {draft.smtp.hasPassword && (
                    <button
                      type="button"
                      onClick={() => setPendingClearChannel('smtp')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Limpar senha salva
                    </button>
                  )}
                </div>
                <input
                  id="smtp-pass"
                  type="password"
                  autoComplete="new-password"
                  value={smtpPassInput}
                  onChange={(e) => setSmtpPassInput(e.target.value)}
                  placeholder={
                    draft.smtp.hasPassword
                      ? '•••••••••••• (salva no servidor — preencha só para trocar)'
                      : 'Informe a senha ou App Password'
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="smtp-from-name" className="mb-1 block text-xs font-semibold text-slate-600">
                  Nome do Remetente
                </label>
                <input
                  id="smtp-from-name"
                  type="text"
                  value={draft.smtp.fromName}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      smtp: { ...prev.smtp, fromName: e.target.value },
                    }));
                    clearFieldError('smtp.fromName');
                  }}
                  onBlur={() => validateSingleServerField('smtp.fromName', draft.smtp.fromName)}
                  placeholder="ClaviTech · Controle de Chaves"
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['smtp.fromName']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['smtp.fromName'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['smtp.fromName']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="smtp-from-email" className="mb-1 block text-xs font-semibold text-slate-600">
                  E-mail Remetente *
                </label>
                <input
                  id="smtp-from-email"
                  type="email"
                  value={draft.smtp.fromEmail}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      smtp: { ...prev.smtp, fromEmail: e.target.value },
                    }));
                    clearFieldError('smtp.fromEmail');
                  }}
                  onBlur={() => validateSingleServerField('smtp.fromEmail', draft.smtp.fromEmail)}
                  placeholder="noreply@empresa.com.br"
                  aria-invalid={Boolean(fieldErrors['smtp.fromEmail'])}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['smtp.fromEmail']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['smtp.fromEmail'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['smtp.fromEmail']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-12">
                <label htmlFor="smtp-subject" className="mb-1 block text-xs font-semibold text-slate-600">
                  Assunto do E-mail de Cobrança *
                </label>
                <input
                  id="smtp-subject"
                  type="text"
                  value={draft.smtp.subjectTemplate}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      smtp: { ...prev.smtp, subjectTemplate: e.target.value },
                    }));
                    clearFieldError('smtp.subjectTemplate');
                  }}
                  onBlur={() =>
                    validateSingleServerField('smtp.subjectTemplate', draft.smtp.subjectTemplate)
                  }
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['smtp.subjectTemplate']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['smtp.subjectTemplate'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['smtp.subjectTemplate']}
                  </p>
                )}
              </div>
            </div>

            {/* Test SMTP bar */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1">
                <input
                  type="email"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="E-mail opcional para envio de teste (vazio apenas testa conexão)"
                  aria-label="E-mail para envio de teste"
                  className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={testingChannel === 'smtp'}
                onClick={() => handleTestChannel('smtp')}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {testingChannel === 'smtp' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Testar Conexão SMTP
              </button>
            </div>
          </div>
        )}

        {/* CHANNEL 2: WHATSAPP */}
        {activeChannel === 'whatsapp' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Servidor WhatsApp Corporativo (API)
                </h3>
                <p className="text-xs text-slate-500">
                  Dispara cobranças instantâneas para o celular/WhatsApp cadastrado do solicitante.
                </p>
              </div>

              <label className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-bold text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.whatsapp.enabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      whatsapp: { ...prev.whatsapp, enabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                Ativar WhatsApp API
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label htmlFor="wa-provider" className="mb-1 block text-xs font-semibold text-slate-600">
                  Provedor / Gateway
                </label>
                <select
                  id="wa-provider"
                  value={draft.whatsapp.provider}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      whatsapp: { ...prev.whatsapp, provider: e.target.value as WhatsAppProvider },
                    }))
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                >
                  <option value="meta-cloud">Meta WhatsApp Cloud API</option>
                  <option value="evolution-api">Evolution API</option>
                  <option value="twilio">Twilio WhatsApp</option>
                  <option value="z-api">Z-API</option>
                  <option value="custom-http">Gateway HTTP Customizado</option>
                </select>
              </div>

              <div className="sm:col-span-8">
                <label htmlFor="wa-url" className="mb-1 block text-xs font-semibold text-slate-600">
                  URL do Endpoint HTTPS *
                </label>
                <input
                  id="wa-url"
                  type="url"
                  value={draft.whatsapp.endpointUrl}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      whatsapp: { ...prev.whatsapp, endpointUrl: e.target.value },
                    }));
                    clearFieldError('whatsapp.endpointUrl');
                  }}
                  onBlur={() =>
                    validateSingleServerField('whatsapp.endpointUrl', draft.whatsapp.endpointUrl)
                  }
                  placeholder="https://graph.facebook.com/v20.0/123456789/messages"
                  aria-invalid={Boolean(fieldErrors['whatsapp.endpointUrl'])}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['whatsapp.endpointUrl']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['whatsapp.endpointUrl'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['whatsapp.endpointUrl']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="wa-instance" className="mb-1 block text-xs font-semibold text-slate-600">
                  ID da Instância / Phone Number ID *
                </label>
                <input
                  id="wa-instance"
                  type="text"
                  value={draft.whatsapp.instanceOrPhoneId}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      whatsapp: { ...prev.whatsapp, instanceOrPhoneId: e.target.value },
                    }));
                    clearFieldError('whatsapp.instanceOrPhoneId');
                  }}
                  placeholder="Ex: clavitech-prod ou 1092837465"
                  aria-invalid={Boolean(fieldErrors['whatsapp.instanceOrPhoneId'])}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['whatsapp.instanceOrPhoneId']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['whatsapp.instanceOrPhoneId'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['whatsapp.instanceOrPhoneId']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-6">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="wa-token" className="text-xs font-semibold text-slate-600">
                    Token Bearer / API Key
                  </label>
                  {draft.whatsapp.hasToken && (
                    <button
                      type="button"
                      onClick={() => setPendingClearChannel('whatsapp')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Limpar token salvo
                    </button>
                  )}
                </div>
                <input
                  id="wa-token"
                  type="password"
                  autoComplete="new-password"
                  value={whatsappTokenInput}
                  onChange={(e) => setWhatsappTokenInput(e.target.value)}
                  placeholder={
                    draft.whatsapp.hasToken
                      ? '•••••••••••• (salvo no servidor — preencha só para trocar)'
                      : 'Informe o token de acesso'
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="tel"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="Telefone com DDD para teste (ex: 31999990000)"
                aria-label="Telefone para teste WhatsApp"
                className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <button
                type="button"
                disabled={testingChannel === 'whatsapp'}
                onClick={() => handleTestChannel('whatsapp')}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {testingChannel === 'whatsapp' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Testar WhatsApp API
              </button>
            </div>
          </div>
        )}

        {/* CHANNEL 3: WEBHOOK */}
        {activeChannel === 'webhook' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Webhook HTTP / Integração ERP, Teams ou Slack
                </h3>
                <p className="text-xs text-slate-500">
                  Envia evento JSON estruturado via HTTPS para sistemas externos de mensageria, portaria ou ERP.
                </p>
              </div>

              <label className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-bold text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.webhook.enabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      webhook: { ...prev.webhook, enabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                Ativar Webhook
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-9">
                <label htmlFor="wh-url" className="mb-1 block text-xs font-semibold text-slate-600">
                  URL do Endpoint HTTPS *
                </label>
                <input
                  id="wh-url"
                  type="url"
                  value={draft.webhook.endpointUrl}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      webhook: { ...prev.webhook, endpointUrl: e.target.value },
                    }));
                    clearFieldError('webhook.endpointUrl');
                  }}
                  onBlur={() =>
                    validateSingleServerField('webhook.endpointUrl', draft.webhook.endpointUrl)
                  }
                  placeholder="https://api.suaempresa.com.br/hooks/clavitech-cobranca"
                  aria-invalid={Boolean(fieldErrors['webhook.endpointUrl'])}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['webhook.endpointUrl']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['webhook.endpointUrl'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['webhook.endpointUrl']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="wh-method" className="mb-1 block text-xs font-semibold text-slate-600">
                  Método HTTP
                </label>
                <select
                  id="wh-method"
                  value={draft.webhook.httpMethod}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      webhook: {
                        ...prev.webhook,
                        httpMethod: e.target.value === 'PUT' ? 'PUT' : 'POST',
                      },
                    }))
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-xs font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                >
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                </select>
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="wh-header" className="mb-1 block text-xs font-semibold text-slate-600">
                  Cabeçalho de Autenticação
                </label>
                <input
                  id="wh-header"
                  type="text"
                  value={draft.webhook.authHeaderName}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      webhook: { ...prev.webhook, authHeaderName: e.target.value },
                    }));
                    clearFieldError('webhook.authHeaderName');
                  }}
                  placeholder="Authorization"
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['webhook.authHeaderName']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['webhook.authHeaderName'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['webhook.authHeaderName']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-7">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="wh-token" className="text-xs font-semibold text-slate-600">
                    Token / Chave Secreta do Cabeçalho
                  </label>
                  {draft.webhook.hasAuthToken && (
                    <button
                      type="button"
                      onClick={() => setPendingClearChannel('webhook')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Limpar token salvo
                    </button>
                  )}
                </div>
                <input
                  id="wh-token"
                  type="password"
                  autoComplete="new-password"
                  value={webhookTokenInput}
                  onChange={(e) => setWebhookTokenInput(e.target.value)}
                  placeholder={
                    draft.webhook.hasAuthToken
                      ? '•••••••••••• (salvo no servidor — preencha só para trocar)'
                      : 'Opcional: Bearer token ou secret da integração'
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-[#0F172A]">Payload enviado:</span>{' '}
                <span className="font-mono">
                  {'{ event: "clavitech.overdue_notice", requester, key, overdueDuration, message }'}
                </span>
              </div>
              <button
                type="button"
                disabled={testingChannel === 'webhook'}
                onClick={() => handleTestChannel('webhook')}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {testingChannel === 'webhook' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Disparar Teste Webhook
              </button>
            </div>
          </div>
        )}

        {/* CHANNEL 4: SMS */}
        {activeChannel === 'sms' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Gateway de SMS Corporativo
                </h3>
                <p className="text-xs text-slate-500">
                  Canal alternativo de alta entrega quando o solicitante estiver sem acesso à internet.
                </p>
              </div>

              <label className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-bold text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.sms.enabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      sms: { ...prev.sms, enabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                Ativar Gateway SMS
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label htmlFor="sms-provider" className="mb-1 block text-xs font-semibold text-slate-600">
                  Provedor SMS
                </label>
                <select
                  id="sms-provider"
                  value={draft.sms.provider}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      sms: { ...prev.sms, provider: e.target.value as SmsProvider },
                    }))
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                >
                  <option value="twilio">Twilio SMS</option>
                  <option value="zenvia">Zenvia</option>
                  <option value="totalvoice">TotalVoice / Broadnet</option>
                  <option value="custom-http">Gateway HTTP Customizado</option>
                </select>
              </div>

              <div className="sm:col-span-8">
                <label htmlFor="sms-url" className="mb-1 block text-xs font-semibold text-slate-600">
                  URL do Gateway HTTPS *
                </label>
                <input
                  id="sms-url"
                  type="url"
                  value={draft.sms.endpointUrl}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      sms: { ...prev.sms, endpointUrl: e.target.value },
                    }));
                    clearFieldError('sms.endpointUrl');
                  }}
                  onBlur={() => validateSingleServerField('sms.endpointUrl', draft.sms.endpointUrl)}
                  placeholder="https://api.zenvia.com/v2/channels/sms/messages"
                  aria-invalid={Boolean(fieldErrors['sms.endpointUrl'])}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['sms.endpointUrl']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['sms.endpointUrl'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['sms.endpointUrl']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="sms-sender" className="mb-1 block text-xs font-semibold text-slate-600">
                  Remetente / Sender ID *
                </label>
                <input
                  id="sms-sender"
                  type="text"
                  value={draft.sms.senderId}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      sms: { ...prev.sms, senderId: e.target.value },
                    }));
                    clearFieldError('sms.senderId');
                  }}
                  placeholder="ClaviTech"
                  aria-invalid={Boolean(fieldErrors['sms.senderId'])}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                    fieldErrors['sms.senderId']
                      ? 'border-red-400 focus:border-[#DC2626]'
                      : 'border-slate-200 focus:border-[var(--brand-primary)]'
                  }`}
                />
                {fieldErrors['sms.senderId'] && (
                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                    {fieldErrors['sms.senderId']}
                  </p>
                )}
              </div>

              <div className="sm:col-span-7">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="sms-key" className="text-xs font-semibold text-slate-600">
                    API Key / Token de Autenticação
                  </label>
                  {draft.sms.hasApiKey && (
                    <button
                      type="button"
                      onClick={() => setPendingClearChannel('sms')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Limpar chave salva
                    </button>
                  )}
                </div>
                <input
                  id="sms-key"
                  type="password"
                  autoComplete="new-password"
                  value={smsApiKeyInput}
                  onChange={(e) => setSmsApiKeyInput(e.target.value)}
                  placeholder={
                    draft.sms.hasApiKey
                      ? '•••••••••••• (salva no servidor — preencha só para trocar)'
                      : 'Informe a API Key do gateway SMS'
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="tel"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="Celular com DDD para teste (ex: 31999990000)"
                aria-label="Telefone para teste SMS"
                className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <button
                type="button"
                disabled={testingChannel === 'sms'}
                onClick={() => handleTestChannel('sms')}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {testingChannel === 'sms' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Testar Gateway SMS
              </button>
            </div>
          </div>
        )}

        {/* Inline Test Feedback Banner */}
        {channelTestResult && channelTestResult.channel === activeChannel && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold ${
              channelTestResult.ok
                ? 'border-[var(--brand-border-soft)] bg-[var(--brand-soft)] text-[var(--text-primary)]'
                : 'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
            }`}
          >
            {channelTestResult.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--brand-primary)] mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626] mt-0.5" />
            )}
            <span>{channelTestResult.message}</span>
          </div>
        )}

        {/* DISPATCH POLICY & MESSAGE TEMPLATE */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <BellRing className="h-5 w-5 text-[var(--brand-primary)]" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Regras de Disparo e Mensagem de Cobrança
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Personalize a frequência automática e o texto enviado aos solicitantes em atraso.
              </p>
            </div>

            <label className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-bold text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.policy.autoSendOnOverdue}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    policy: { ...prev.policy, autoSendOnOverdue: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-[var(--brand-primary)]"
              />
              Disparar cobrança automaticamente no atraso
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="policy-interval"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Intervalo mínimo entre reenvios automáticos (min)
              </label>
              <input
                id="policy-interval"
                type="number"
                min={5}
                max={1440}
                value={draft.policy.repeatIntervalMinutes}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    policy: {
                      ...prev.policy,
                      repeatIntervalMinutes: Number.parseInt(e.target.value || '0', 10) || 0,
                    },
                  }));
                  clearFieldError('policy.repeatIntervalMinutes');
                }}
                className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none tabular-nums ${
                  fieldErrors['policy.repeatIntervalMinutes']
                    ? 'border-red-400 focus:border-[#DC2626]'
                    : 'border-slate-200 focus:border-[var(--brand-primary)]'
                }`}
              />
              {fieldErrors['policy.repeatIntervalMinutes'] && (
                <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                  {fieldErrors['policy.repeatIntervalMinutes']}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="policy-max" className="mb-1 block text-xs font-semibold text-slate-600">
                Limite de cobranças automáticas por empréstimo
              </label>
              <input
                id="policy-max"
                type="number"
                min={1}
                max={20}
                value={draft.policy.maxAutoCharges}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    policy: {
                      ...prev.policy,
                      maxAutoCharges: Number.parseInt(e.target.value || '0', 10) || 0,
                    },
                  }));
                  clearFieldError('policy.maxAutoCharges');
                }}
                className={`min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:bg-white focus:outline-none tabular-nums ${
                  fieldErrors['policy.maxAutoCharges']
                    ? 'border-red-400 focus:border-[#DC2626]'
                    : 'border-slate-200 focus:border-[var(--brand-primary)]'
                }`}
              />
              {fieldErrors['policy.maxAutoCharges'] && (
                <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                  {fieldErrors['policy.maxAutoCharges']}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="policy-template" className="text-xs font-semibold text-slate-600">
                Modelo da Mensagem de Cobrança *
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {TEMPLATE_VARIABLES.map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => insertVariable(token)}
                    className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                  >
                    {token}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="policy-template"
              rows={3}
              value={draft.policy.messageTemplate}
              onChange={(e) => {
                setDraft((prev) => ({
                  ...prev,
                  policy: { ...prev.policy, messageTemplate: e.target.value },
                }));
                clearFieldError('policy.messageTemplate');
              }}
              onBlur={() =>
                validateSingleServerField('policy.messageTemplate', draft.policy.messageTemplate)
              }
              aria-invalid={Boolean(fieldErrors['policy.messageTemplate'])}
              className={`w-full rounded-xl border bg-[#F8FAFC] p-3.5 text-sm text-[#0F172A] focus:bg-white focus:outline-none ${
                fieldErrors['policy.messageTemplate']
                  ? 'border-red-400 focus:border-[#DC2626]'
                  : 'border-slate-200 focus:border-[var(--brand-primary)]'
              }`}
            />
            {fieldErrors['policy.messageTemplate'] && (
              <p className="text-[11px] font-medium text-[#DC2626]">
                {fieldErrors['policy.messageTemplate']}
              </p>
            )}

            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs text-slate-600">
              <span className="block font-bold text-[#0F172A] mb-1">
                Pré-visualização da cobrança:
              </span>
              <p className="leading-relaxed">{renderedPreview}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <KeyRound className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
              Credenciais sensíveis permanecem protegidas somente no servidor backend.
            </span>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar Configurações de Servidores
            </button>
          </div>
        </div>
      </form>

      {/* Recent Server Dispatch History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--brand-primary)]" />
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Histórico Recente de Envios pelos Servidores
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {recentLogs.length} registro(s)
          </span>
        </div>

        {recentLogs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-5 text-center text-xs text-slate-500">
            Nenhum disparo registrado nesta sessão do servidor. Ao cobrar um solicitante atrasado, o status de entrega de cada canal aparecerá aqui.
          </p>
        ) : (
          <div className="space-y-2.5">
            {recentLogs.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-[#0F172A]">
                    <span className="font-mono text-[var(--brand-primary)]">{entry.keyCode}</span> ·{' '}
                    {entry.requesterName}
                    <span className="ml-2 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 border border-slate-200">
                      {entry.isAutomatic ? 'Automático' : 'Manual'}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {new Date(entry.timestamp).toLocaleString('pt-BR')}
                  </span>
                </div>

                <div className="grid gap-1.5 sm:grid-cols-2">
                  {entry.results.map((res, idx) => (
                    <div
                      key={`${entry.id}-${res.channel}-${idx}`}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                        res.status === 'sent'
                          ? 'border-[var(--brand-border-soft)] bg-white text-[#0F172A]'
                          : res.status === 'failed'
                            ? 'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
                            : 'border-slate-200 bg-white text-slate-500'
                      }`}
                    >
                      <span className="font-bold">{res.channelLabel}:</span> {res.detail}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmActionModal
        isOpen={pendingClearChannel !== null}
        title="Excluir credencial salva?"
        description={
          pendingClearChannel === 'smtp'
            ? 'Deseja realmente remover a senha/App Password SMTP salva no servidor?'
            : pendingClearChannel === 'whatsapp'
              ? 'Deseja realmente remover o Token Bearer / API Key de WhatsApp salvo no servidor?'
              : pendingClearChannel === 'webhook'
                ? 'Deseja realmente remover o Token secreto do Webhook salvo no servidor?'
                : 'Deseja realmente remover a API Key do gateway SMS salva no servidor?'
        }
        details={[
          'Os disparos automáticos desse canal deixarão de autenticar até que uma nova credencial seja informada.',
        ]}
        confirmLabel="Sim, Remover Credencial"
        cancelLabel="Cancelar"
        busy={clearingSecret}
        onCancel={() => {
          if (!clearingSecret) setPendingClearChannel(null);
        }}
        onConfirm={() => {
          if (pendingClearChannel) {
            void handleClearSecret(pendingClearChannel);
          }
        }}
      />
    </div>
  );
};
