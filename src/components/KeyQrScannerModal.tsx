import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  KeyRound,
  Lightbulb,
  Mail,
  Phone,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  formatBrazilianPhone,
  validateDepartment,
  validateFullName,
  validateRegistration,
  validateRequesterInfo,
  type RequesterFieldErrors,
} from '../services/fieldValidation';
import { getFloorIdentity } from '../services/floorIdentity';
import {
  buildKeyQrPayload,
  formatOverdueDuration,
  keyVaultEngine,
  resolveQrPayload,
  toLocalDateTimeInput,
  type ResolvedQrScan,
} from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import type { KeyVaultState, RequesterInfo, VaultKey } from '../types/keyVault';
import { CriticalKeyBadge } from './CriticalKeyBadge';
import { KeyStatusIcon } from './KeyStatusIcon';

interface KeyQrScannerModalProps {
  isOpen: boolean;
  state: KeyVaultState;
  operatorLabel: string;
  expectedKey?: VaultKey | null;
  initialPin?: string;
  onClose: () => void;
  onCompleted?: (message: string) => void;
}

export const KeyQrScannerModal: React.FC<KeyQrScannerModalProps> = ({
  isOpen,
  state,
  operatorLabel,
  expectedKey = null,
  initialPin = '',
  onClose,
  onCompleted,
}) => {
  const [scanInput, setScanInput] = useState('');
  const [resolved, setResolved] = useState<ResolvedQrScan | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Pickup / Return sub-states
  const [releasePin, setReleasePin] = useState('');
  const [releaseJustification, setReleaseJustification] = useState('');
  const [isThirdPartyReturn, setIsThirdPartyReturn] = useState(false);
  const [thirdPartyName, setThirdPartyName] = useState('');
  const [thirdPartyReg, setThirdPartyReg] = useState('');
  const [thirdPartyRelation, setThirdPartyRelation] = useState('');

  // Walk-up direct checkout form when scanned key is available
  const [directCheckoutOpen, setDirectCheckoutOpen] = useState(false);
  const [directRequester, setDirectRequester] = useState<RequesterInfo>({
    fullName: '',
    registration: '',
    department: '',
    email: '',
    phone: '',
  });
  const [directDueAt, setDirectDueAt] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 180 * 60_000)),
  );
  const [directFieldErrors, setDirectFieldErrors] = useState<RequesterFieldErrors>({});

  const requireQr = state.requireQrCodeForMovement ?? true;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const resetForNextScan = useCallback(() => {
    setScanInput('');
    setResolved(null);
    setScanError(null);
    setActionSuccess(null);
    setReleasePin(initialPin);
    setReleaseJustification('');
    setIsThirdPartyReturn(false);
    setThirdPartyName('');
    setThirdPartyReg('');
    setThirdPartyRelation('');
    setDirectCheckoutOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 60);
  }, [initialPin]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    resetForNextScan();
    return () => {
      stopCamera();
    };
  }, [isOpen, resetForNextScan, stopCamera]);

  const handleDecodePayload = useCallback(
    (raw: string) => {
      const result = resolveQrPayload(raw, state.keys, state.reservations);
      if (!result) {
        setScanError(
          'QR Code ou código não reconhecido no inventário. Verifique a etiqueta da chave.',
        );
        setResolved(null);
        return;
      }

      if (requireQr && result.sourceType !== 'key-tag') {
        setScanError(
          'Leitura obrigatória do QR Code ativada: escaneie o QR Code anexado à chave (não é permitido confirmar apenas digitando o código ou usando o comprovante).',
        );
        setResolved(null);
        return;
      }

      if (expectedKey && result.key.id !== expectedKey.id) {
        setScanError(
          `QR Code divergente: o código lido pertence à chave ${result.key.code} (${result.key.name}), mas a operação exige a chave ${expectedKey.code} (${expectedKey.name}).`,
        );
        setResolved(null);
        return;
      }

      setScanError(null);
      setActionSuccess(null);
      setResolved(result);
      setScanInput(raw);
      setReleasePin(result.scannedPin ?? initialPin ?? '');
      setReleaseJustification('');
      setIsThirdPartyReturn(false);
      setThirdPartyName('');
      setThirdPartyReg('');
      setThirdPartyRelation('');
      setDirectCheckoutOpen(false);
      keyVaultEngine.setHighlightedSlot(result.key.id);
      soundAlert.playSuccessChime();
      stopCamera();
    },
    [state.keys, state.reservations, requireQr, expectedKey, initialPin, stopCamera],
  );

  // Camera frame scanning loop via jsQR
  useEffect(() => {
    if (!cameraActive || !isOpen) return;

    let cancelled = false;
    let timerId: number | null = null;

    const scanFrame = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w > 0 && h > 0) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const qrCode = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (qrCode && qrCode.data) {
              handleDecodePayload(qrCode.data);
              return;
            }
          }
        }
      }

      timerId = window.setTimeout(scanFrame, 140);
    };

    timerId = window.setTimeout(scanFrame, 250);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [cameraActive, isOpen, handleDecodePayload]);

  const startCamera = async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Navegador sem acesso à câmera. Utilize um leitor QR 2D USB/Bluetooth.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 40);
    } catch {
      setCameraError(
        'Não foi possível acessar a câmera (permissão negada ou dispositivo ausente). Use um leitor QR 2D USB/Bluetooth.',
      );
      stopCamera();
    }
  };

  // Sample keys for quick testing without physical hardware
  const sampleReservedKey = useMemo(() => {
    const res = state.reservations.find((r) => r.status === 'Aprovada');
    return res ? state.keys.find((k) => k.id === res.keyId) ?? null : null;
  }, [state.reservations, state.keys]);

  const sampleLoanedKey = useMemo(() => {
    const res = state.reservations.find((r) => r.status === 'Em Uso' || r.status === 'Atrasada');
    return res ? state.keys.find((k) => k.id === res.keyId) ?? null : null;
  }, [state.reservations, state.keys]);

  if (!isOpen) return null;

  const handleSubmitInput = (e: React.FormEvent) => {
    e.preventDefault();
    handleDecodePayload(scanInput);
  };

  const handleConfirmRelease = () => {
    if (!resolved?.reservation) return;
    if (resolved.key.isCritical && releaseJustification.trim().length < 3) {
      setScanError(
        `Chave restrita (${resolved.key.code}): preencha o campo "Motivo / Ordem de Serviço" (mín. 3 caracteres) antes de confirmar a retirada.`,
      );
      return;
    }
    const res = keyVaultEngine.releaseKey(resolved.reservation.id, releasePin, operatorLabel, {
      verifiedViaQr: resolved.sourceType === 'key-tag',
      justification: releaseJustification.trim() || undefined,
    });
    if (res.ok) {
      soundAlert.playSuccessChime();
      setActionSuccess(res.message);
      onCompleted?.(res.message);
    } else {
      setScanError(res.message);
    }
  };

  const handleConfirmReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolved?.reservation) return;

    if (isThirdPartyReturn) {
      const nameCheck = validateFullName(thirdPartyName);
      if (!nameCheck.valid) {
        setScanError(nameCheck.message);
        return;
      }
      const regCheck = validateRegistration(thirdPartyReg);
      if (!regCheck.valid) {
        setScanError(regCheck.message);
        return;
      }
      if (thirdPartyRelation.trim()) {
        const relCheck = validateDepartment(thirdPartyRelation);
        if (!relCheck.valid) {
          setScanError(relCheck.message);
          return;
        }
      }
    }

    const res = keyVaultEngine.returnKey(
      resolved.reservation.id,
      isThirdPartyReturn
        ? {
            fullName: thirdPartyName.trim(),
            registration: thirdPartyReg.trim().toUpperCase(),
            isThirdParty: true,
            relation: thirdPartyRelation.trim() || 'Terceiro',
          }
        : {
            fullName: resolved.reservation.requester.fullName,
            registration: resolved.reservation.requester.registration,
            isThirdParty: false,
          },
      operatorLabel,
      { verifiedViaQr: resolved.sourceType === 'key-tag' },
    );

    if (res.ok) {
      soundAlert.playSuccessChime();
      setActionSuccess(res.message);
      onCompleted?.(res.message);
    } else {
      setScanError(res.message);
    }
  };

  const handleDirectCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolved?.key) return;

    const validation = validateRequesterInfo(directRequester);
    if (!validation.valid) {
      setDirectFieldErrors(validation.errors);
      setScanError(validation.firstError ?? 'Verifique os dados informados antes de liberar.');
      return;
    }
    setDirectFieldErrors({});

    const parsedDue = new Date(directDueAt).getTime();
    if (Number.isNaN(parsedDue) || parsedDue <= Date.now() + 5 * 60_000) {
      setScanError('Informe uma previsão de devolução futura válida (mínimo 5 minutos à frente).');
      return;
    }

    if (resolved.key.isCritical && releaseJustification.trim().length < 3) {
      setScanError(
        `Chave restrita (${resolved.key.code}): informe o Motivo / Ordem de Serviço antes de liberar.`,
      );
      return;
    }

    const nowIso = toLocalDateTimeInput(new Date());
    const booking = keyVaultEngine.requestReservation({
      keyId: resolved.key.id,
      requester: directRequester,
      pickupAt: nowIso,
      dueAt: directDueAt,
    });
    if (!booking.approved || !booking.reservation) {
      setScanError(booking.reason ?? 'Não foi possível registrar a retirada.');
      return;
    }
    const released = keyVaultEngine.releaseKey(
      booking.reservation.id,
      booking.reservation.pin,
      operatorLabel,
      {
        verifiedViaQr: resolved.sourceType === 'key-tag',
        justification: releaseJustification.trim() || undefined,
      },
    );
    if (released.ok) {
      soundAlert.playSuccessChime();
      setActionSuccess(released.message);
      onCompleted?.(released.message);
    } else {
      setScanError(released.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-auto space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-primary)]">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <h2 id="qr-scanner-title" className="font-display text-lg font-bold text-[#0F172A]">
                {expectedKey
                  ? `Validar QR Code — ${expectedKey.code}`
                  : 'Leitor QR Code da Chave'}
              </h2>
              <p className="text-xs text-slate-500">
                {requireQr
                  ? 'Leitura obrigatória ativa: leia o QR Code anexado ao chaveiro para carregar os dados da chave e confirmar.'
                  : 'Leia o QR Code anexado ao chaveiro para carregar os dados e identificar retirada ou devolução.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Fechar"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {actionSuccess ? (
          <div className="rounded-2xl border border-[var(--brand-border-soft)] bg-[var(--brand-soft-tint)] p-6 text-center space-y-4">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-[var(--brand-primary)] shadow-xs">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                Movimentação Confirmada via QR
              </h3>
              <p className="mt-1 text-sm text-slate-700">{actionSuccess}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {!expectedKey && (
                <button
                  type="button"
                  onClick={resetForNextScan}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                >
                  <QrCode className="h-4 w-4" />
                  Ler Próximo QR
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Concluir
              </button>
            </div>
          </div>
        ) : (
          <>
            {expectedKey && !resolved && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--brand-border-soft)] bg-[var(--brand-soft-tint)] px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--brand-primary)]">
                    Chave selecionada para conferência obrigatória
                  </p>
                  <p className="truncate font-bold text-[#0F172A]">
                    {expectedKey.code} — {expectedKey.name} · Gabinete {expectedKey.cabinet} · Slot{' '}
                    {expectedKey.slotFormatted}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500">
                  {expectedKey.rfidTag}
                </span>
              </div>
            )}

            {/* Input Bar: USB/Bluetooth 2D Scanner + Camera Toggle */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <form onSubmit={handleSubmitInput} className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <QrCode className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder={
                      requireQr
                        ? 'Bipe o leitor QR 2D USB/Bluetooth com a etiqueta da chave ou use a câmera...'
                        : 'Bipe o leitor 2D USB/Bluetooth ou digite o código (ex: CH-004)...'
                    }
                    aria-label="Código lido do QR Code da chave"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 font-mono text-xs sm:text-sm text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
                >
                  <ScanLine className="h-4 w-4" />
                  Carregar QR
                </button>

                <button
                  type="button"
                  onClick={cameraActive ? stopCamera : startCamera}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer ${
                    cameraActive
                      ? 'border-red-200 bg-red-50 text-[#DC2626] hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/80'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]'
                  }`}
                >
                  {cameraActive ? (
                    <>
                      <CameraOff className="h-4 w-4" />
                      Parar Câmera
                    </>
                  ) : (
                    <>
                      <Camera className="h-4 w-4" />
                      Usar Câmera
                    </>
                  )}
                </button>
              </form>

              {!resolved && (expectedKey || sampleReservedKey || sampleLoanedKey) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span>Simular leitura QR:</span>
                  {expectedKey ? (
                    <button
                      type="button"
                      onClick={() => handleDecodePayload(buildKeyQrPayload(expectedKey))}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono font-semibold text-[var(--brand-primary)] hover:border-[var(--brand-primary)] cursor-pointer"
                    >
                      QR {expectedKey.code} ({expectedKey.cabinet}-{expectedKey.slotFormatted})
                    </button>
                  ) : (
                    <>
                      {sampleReservedKey && (
                        <button
                          type="button"
                          onClick={() => handleDecodePayload(buildKeyQrPayload(sampleReservedKey))}
                          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono font-semibold text-amber-800 dark:text-amber-300 hover:border-amber-400 cursor-pointer"
                        >
                          QR Retirada ({sampleReservedKey.code})
                        </button>
                      )}
                      {sampleLoanedKey && (
                        <button
                          type="button"
                          onClick={() => handleDecodePayload(buildKeyQrPayload(sampleLoanedKey))}
                          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono font-semibold text-sky-800 dark:text-sky-300 hover:border-sky-400 cursor-pointer"
                        >
                          QR Devolução ({sampleLoanedKey.code})
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {cameraActive && (
                <div className="relative overflow-hidden rounded-xl border border-slate-300 bg-slate-950">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="mx-auto max-h-60 w-full object-cover"
                  />
                  <canvas ref={canvasRef} className="hidden" />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-36 w-36 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
                  </div>
                </div>
              )}

              {cameraError && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                  {cameraError}
                </p>
              )}

              {scanError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  {scanError}
                </p>
              )}
            </div>

            {/* Identified Key & All QR-Loaded Information */}
            {resolved && (() => {
              const { key, qrKeyData, reservation, mode, sourceType } = resolved;
              const info = qrKeyData ?? {
                v: 2,
                id: key.id,
                code: key.code,
                rfidTag: key.rfidTag,
                cabinet: key.cabinet,
                slot: key.slot,
                slotFormatted: key.slotFormatted,
                name: key.name,
                floor: key.floor,
                sector: key.sector,
              };
              const floorTheme = getFloorIdentity(info.floor);
              const isOverdue = reservation?.status === 'Atrasada';

              return (
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 pt-5 space-y-4">
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 top-0 h-1 ${
                      isOverdue ? 'bg-[#DC2626]' : floorTheme.barBg
                    }`}
                  />

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <KeyStatusIcon status={key.status} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 tabular-nums">
                          <span className={`font-bold ${floorTheme.badgeText}`}>
                            {floorTheme.shortCode}
                          </span>
                          <span>·</span>
                          <span className="font-bold text-[#0F172A]">{info.code}</span>
                          {key.isCritical && <CriticalKeyBadge />}
                          <span>·</span>
                          <span>
                            Gabinete {info.cabinet} · Slot {info.slotFormatted}
                          </span>
                        </div>
                        <h3 className="mt-0.5 font-display text-base font-bold text-[#0F172A]">
                          {info.name}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {info.floor} · {info.sector}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold ${
                          mode === 'return'
                            ? isOverdue
                              ? 'bg-red-50 text-[#DC2626] dark:bg-red-950/60 dark:text-red-300'
                              : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                            : mode === 'release'
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : mode === 'lost'
                                ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {mode === 'return'
                          ? isOverdue
                            ? `Devolução · Atraso (${formatOverdueDuration(reservation!.dueAt)})`
                            : 'Identificada para Devolução'
                          : mode === 'release'
                            ? 'Identificada para Retirada'
                            : mode === 'lost'
                              ? 'Chave Substituída / Inativa'
                              : 'Disponível no Claviculário'}
                      </span>

                      {sourceType === 'key-tag' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-primary)]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Dados completos lidos do QR
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Full Key Metadata Loaded from QR Code */}
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Código da Chave
                      </p>
                      <p className="font-mono font-bold text-[#0F172A] tabular-nums">{info.code}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Tag RFID
                      </p>
                      <p className="font-mono font-semibold text-slate-700 tabular-nums">
                        {info.rfidTag}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Claviculário
                      </p>
                      <p className="font-mono font-bold text-[#0F172A] tabular-nums">
                        Gab. {info.cabinet} · Slot {info.slotFormatted}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Pavimento / Andar
                      </p>
                      <p className="font-semibold text-[#0F172A] truncate">{info.floor}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Setor
                      </p>
                      <p className="font-semibold text-slate-700 truncate">{info.sector}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Situação / ID
                      </p>
                      <p className="font-mono text-slate-700 truncate">
                        {key.status} · {info.id}
                      </p>
                    </div>
                  </div>

                  {/* Requester Info for Release / Return */}
                  {reservation && (
                    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          {mode === 'return' ? 'Retirada por' : 'Reservada para'}
                        </span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          PIN ••••{reservation.pin.slice(-2)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <p className="font-display text-sm font-bold text-[#0F172A]">
                          {reservation.requester.fullName}
                        </p>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {reservation.requester.registration} · {reservation.requester.department}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {reservation.requester.phone}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Mail className="h-3 w-3 text-slate-400" />
                          {reservation.requester.email}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* MODE: RELEASE (RETIRADA) */}
                  {mode === 'release' && reservation && (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      {key.isCritical && (
                        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2 dark:border-amber-800/60 dark:bg-amber-950/40">
                          <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
                            Atenção: Chave Crítica / Acesso Restrito
                          </div>
                          <input
                            type="text"
                            required
                            maxLength={140}
                            value={releaseJustification}
                            onChange={(e) => {
                              setReleaseJustification(e.target.value);
                              if (scanError) setScanError(null);
                            }}
                            placeholder="Motivo / Ordem de Serviço (obrigatório) *"
                            aria-label="Motivo ou Ordem de Serviço"
                            className="min-h-[38px] w-full rounded-lg border border-amber-300 bg-white px-3 text-xs font-medium text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                          />
                        </div>
                      )}

                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={releasePin}
                          onChange={(e) => setReleasePin(e.target.value)}
                          placeholder="PIN de 6 dígitos *"
                          aria-label="PIN de 6 dígitos do solicitante"
                          className="min-h-[42px] sm:w-56 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 font-mono text-xs font-bold text-[#0F172A] focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleConfirmRelease}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                        >
                          <KeyRound className="h-4 w-4" />
                          Confirmar Retirada via QR
                        </button>
                      </div>
                    </div>
                  )}

                  {/* MODE: RETURN (DEVOLUÇÃO) */}
                  {mode === 'return' && reservation && (
                    <form onSubmit={handleConfirmReturn} noValidate className="space-y-3 border-t border-slate-100 pt-3">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isThirdPartyReturn}
                          onChange={(e) => setIsThirdPartyReturn(e.target.checked)}
                          className="h-4 w-4 accent-[var(--brand-primary)]"
                        />
                        Devolução realizada por terceiro
                      </label>

                      {isThirdPartyReturn && (
                        <div className="grid gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            required
                            value={thirdPartyName}
                            onChange={(e) => setThirdPartyName(e.target.value)}
                            placeholder="Nome completo"
                            className="min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs focus:border-[var(--brand-primary)] focus:outline-none"
                          />
                          <input
                            type="text"
                            required
                            value={thirdPartyReg}
                            onChange={(e) => setThirdPartyReg(e.target.value)}
                            placeholder="Matrícula"
                            className="min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 font-mono text-xs focus:border-[var(--brand-primary)] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={thirdPartyRelation}
                            onChange={(e) => setThirdPartyRelation(e.target.value)}
                            placeholder="Vínculo / Setor"
                            className="min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs focus:border-[var(--brand-primary)] focus:outline-none"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={resetForNextScan}
                          className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          Ler Outro QR
                        </button>
                        <button
                          type="submit"
                          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Confirmar Devolução via QR
                        </button>
                      </div>
                    </form>
                  )}

                  {/* MODE: AVAILABLE (SEM RESERVA ATIVA) */}
                  {mode === 'available' && (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                          <Lightbulb className="h-4 w-4 text-[var(--brand-primary)]" />
                          LED aceso no Gabinete {key.cabinet} · Slot {key.slotFormatted}
                        </span>

                        <button
                          type="button"
                          onClick={() => setDirectCheckoutOpen((v) => !v)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          {directCheckoutOpen ? 'Ocultar Retirada Direta' : 'Registrar Retirada Direta'}
                        </button>
                      </div>

                      {directCheckoutOpen && (
                        <form
                          onSubmit={handleDirectCheckout}
                          noValidate
                          className="grid gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 sm:grid-cols-2"
                        >
                          <div className="sm:col-span-2">
                            <input
                              type="text"
                              required
                              value={directRequester.fullName}
                              onChange={(e) => {
                                setDirectRequester({ ...directRequester, fullName: e.target.value });
                                if (directFieldErrors.fullName) {
                                  setDirectFieldErrors((p) => ({ ...p, fullName: undefined }));
                                }
                              }}
                              placeholder="Nome completo"
                              className={`min-h-[38px] w-full rounded-lg border bg-white px-3 text-xs focus:outline-none ${
                                directFieldErrors.fullName
                                  ? 'border-red-400'
                                  : 'border-slate-200 focus:border-[var(--brand-primary)]'
                              }`}
                            />
                            {directFieldErrors.fullName && (
                              <p className="mt-0.5 text-[11px] font-medium text-[#DC2626]">
                                {directFieldErrors.fullName}
                              </p>
                            )}
                          </div>
                          <div>
                            <input
                              type="text"
                              required
                              value={directRequester.registration}
                              onChange={(e) => {
                                setDirectRequester({
                                  ...directRequester,
                                  registration: e.target.value.toUpperCase(),
                                });
                                if (directFieldErrors.registration) {
                                  setDirectFieldErrors((p) => ({ ...p, registration: undefined }));
                                }
                              }}
                              placeholder="Matrícula"
                              className={`min-h-[38px] w-full rounded-lg border bg-white px-3 font-mono text-xs focus:outline-none ${
                                directFieldErrors.registration
                                  ? 'border-red-400'
                                  : 'border-slate-200 focus:border-[var(--brand-primary)]'
                              }`}
                            />
                            {directFieldErrors.registration && (
                              <p className="mt-0.5 text-[11px] font-medium text-[#DC2626]">
                                {directFieldErrors.registration}
                              </p>
                            )}
                          </div>
                          <div>
                            <input
                              type="text"
                              required
                              value={directRequester.department}
                              onChange={(e) => {
                                setDirectRequester({ ...directRequester, department: e.target.value });
                                if (directFieldErrors.department) {
                                  setDirectFieldErrors((p) => ({ ...p, department: undefined }));
                                }
                              }}
                              placeholder="Setor"
                              className={`min-h-[38px] w-full rounded-lg border bg-white px-3 text-xs focus:outline-none ${
                                directFieldErrors.department
                                  ? 'border-red-400'
                                  : 'border-slate-200 focus:border-[var(--brand-primary)]'
                              }`}
                            />
                            {directFieldErrors.department && (
                              <p className="mt-0.5 text-[11px] font-medium text-[#DC2626]">
                                {directFieldErrors.department}
                              </p>
                            )}
                          </div>
                          <div>
                            <input
                              type="email"
                              required
                              value={directRequester.email}
                              onChange={(e) => {
                                setDirectRequester({ ...directRequester, email: e.target.value });
                                if (directFieldErrors.email) {
                                  setDirectFieldErrors((p) => ({ ...p, email: undefined }));
                                }
                              }}
                              placeholder="E-mail corporativo"
                              className={`min-h-[38px] w-full rounded-lg border bg-white px-3 text-xs focus:outline-none ${
                                directFieldErrors.email
                                  ? 'border-red-400'
                                  : 'border-slate-200 focus:border-[var(--brand-primary)]'
                              }`}
                            />
                            {directFieldErrors.email && (
                              <p className="mt-0.5 text-[11px] font-medium text-[#DC2626]">
                                {directFieldErrors.email}
                              </p>
                            )}
                          </div>
                          <div>
                            <input
                              type="tel"
                              required
                              value={directRequester.phone}
                              onChange={(e) => {
                                setDirectRequester({
                                  ...directRequester,
                                  phone: formatBrazilianPhone(e.target.value),
                                });
                                if (directFieldErrors.phone) {
                                  setDirectFieldErrors((p) => ({ ...p, phone: undefined }));
                                }
                              }}
                              placeholder="Telefone / WhatsApp (DDD)"
                              className={`min-h-[38px] w-full rounded-lg border bg-white px-3 font-mono text-xs focus:outline-none ${
                                directFieldErrors.phone
                                  ? 'border-red-400'
                                  : 'border-slate-200 focus:border-[var(--brand-primary)]'
                              }`}
                            />
                            {directFieldErrors.phone && (
                              <p className="mt-0.5 text-[11px] font-medium text-[#DC2626]">
                                {directFieldErrors.phone}
                              </p>
                            )}
                          </div>
                          {key.isCritical && (
                            <div className="sm:col-span-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 space-y-1.5 dark:border-amber-800/60 dark:bg-amber-950/40">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                                <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                                Chave Crítica / Acesso Restrito — informe o Motivo / Ordem de Serviço
                              </span>
                              <input
                                type="text"
                                required
                                maxLength={140}
                                value={releaseJustification}
                                onChange={(e) => {
                                  setReleaseJustification(e.target.value);
                                  if (scanError) setScanError(null);
                                }}
                                placeholder="Motivo / Ordem de Serviço (obrigatório) *"
                                className="min-h-[36px] w-full rounded-lg border border-amber-300 bg-white px-3 text-xs font-medium text-[#0F172A] focus:border-[var(--brand-primary)] focus:outline-none"
                              />
                            </div>
                          )}
                          <div className="sm:col-span-2 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                            <div className="flex-1">
                              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                                Previsão de devolução
                              </label>
                              <input
                                type="datetime-local"
                                required
                                value={directDueAt}
                                onChange={(e) => setDirectDueAt(e.target.value)}
                                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs focus:border-[var(--brand-primary)] focus:outline-none"
                              />
                            </div>
                            <button
                              type="submit"
                              className="min-h-[38px] rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
                            >
                              Liberar Agora
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* MODE: LOST */}
                  {mode === 'lost' && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      Esta chave foi marcada como substituída ou extraviada.
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}
      </div>
    </div>
  );
};
