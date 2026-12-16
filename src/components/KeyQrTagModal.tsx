import React, { useState } from 'react';
import { Check, Copy, Printer, QrCode, X } from 'lucide-react';
import { getFloorIdentity } from '../services/floorIdentity';
import { buildKeyQrPayload } from '../services/keyVaultEngine';
import type { VaultKey } from '../types/keyVault';
import { QrCodeMatrix } from './QrCodeMatrix';

interface KeyQrTagModalProps {
  isOpen: boolean;
  keys: VaultKey[];
  companyLogo?: string | null;
  companyName?: string;
  showCompanyName?: boolean;
  onClose: () => void;
}

export const KeyQrTagModal: React.FC<KeyQrTagModalProps> = ({
  isOpen,
  keys,
  companyLogo,
  companyName,
  showCompanyName = false,
  onClose,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAllBatch, setShowAllBatch] = useState(false);

  if (!isOpen || keys.length === 0) return null;

  const isSingle = keys.length === 1;
  const visibleKeys = isSingle || showAllBatch ? keys : keys.slice(0, 48);

  const handleCopyPayload = async (key: VaultKey) => {
    const payload = buildKeyQrPayload(key);
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedId(key.id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="key-qr-modal-title"
    >
      <div
        className={`w-full ${
          isSingle ? 'max-w-md' : 'max-w-4xl'
        } rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-auto space-y-5`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-primary)]">
              <QrCode className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="key-qr-modal-title" className="font-display text-lg font-bold text-[#0F172A]">
                {isSingle ? 'Etiqueta QR Code da Chave' : `Etiquetas QR das Chaves (${keys.length})`}
              </h2>
              <p className="text-xs text-slate-500">
                {isSingle
                  ? 'Cada QR Code armazena todos os dados da chave (código, RFID, gabinete, slot, sala, andar e setor).'
                  : 'Imprima e recorte as etiquetas com todos os dados da chave para fixar nos chaveiros.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Sheet */}
        <div
          id="key-qr-print-sheet"
          className={isSingle ? '' : 'max-h-[58dvh] overflow-y-auto pr-1'}
        >
          {isSingle ? (
            (() => {
              const key = keys[0];
              const theme = getFloorIdentity(key.floor);
              const payload = buildKeyQrPayload(key);

              return (
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 text-center space-y-4">
                  <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${theme.barBg}`} />

                  {companyLogo ? (
                    <div className="flex flex-col items-center gap-1 pt-1">
                      <img
                        src={companyLogo}
                        alt="Logotipo da empresa"
                        className="h-7 max-w-[160px] object-contain"
                      />
                      {showCompanyName && companyName?.trim() && (
                        <p className="font-display text-[11px] font-bold text-slate-700">
                          {companyName.trim()}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="pt-1 font-display text-xs font-extrabold tracking-tight text-[var(--brand-primary)]">
                      ClaviTech
                      {showCompanyName && companyName?.trim() ? ` · ${companyName.trim()}` : ''}
                    </p>
                  )}

                  <div className="flex justify-center">
                    <QrCodeMatrix value={payload} size={176} />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-bold ${theme.plateBg} ${theme.plateText}`}
                      >
                        {theme.shortCode}
                      </span>
                      <span className="font-mono text-base font-extrabold text-[#0F172A] tabular-nums">
                        {key.code}
                      </span>
                    </div>

                    <h3 className="font-display text-sm font-bold text-[#0F172A]">{key.name}</h3>
                    <p className="text-xs text-slate-500">
                      {key.floor} · {key.sector}
                    </p>
                    <p className="text-xs font-medium text-slate-600">
                      Gabinete {key.cabinet} · Slot {key.slotFormatted}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      RFID {key.rfidTag}
                    </p>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {visibleKeys.map((key) => {
                const theme = getFloorIdentity(key.floor);
                const payload = buildKeyQrPayload(key);
                return (
                  <div
                    key={key.id}
                    className="relative overflow-hidden break-inside-avoid rounded-xl border border-slate-300 bg-white p-3 text-center space-y-2"
                  >
                    <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${theme.barBg}`} />
                    <div className="flex items-center justify-between gap-1 pt-0.5 font-mono text-[10px] font-bold text-slate-600 tabular-nums">
                      <span className={`rounded px-1.5 py-0.5 ${theme.badgeBg} ${theme.badgeText}`}>
                        {theme.shortCode}
                      </span>
                      <span>
                        {key.code} · {key.cabinet}-{key.slotFormatted}
                      </span>
                    </div>

                    <div className="flex justify-center">
                      <QrCodeMatrix value={payload} size={112} />
                    </div>

                    <div className="min-w-0">
                      <p className="truncate font-display text-xs font-bold text-[#0F172A]">
                        {key.name}
                      </p>
                      <p className="truncate font-mono text-[10px] text-slate-400 tabular-nums">
                        {key.rfidTag}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {!isSingle && keys.length > 48 && !showAllBatch && (
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-xs text-slate-600">
            <span>Exibindo 48 de {keys.length} etiquetas para visualização rápida.</span>
            <button
              type="button"
              onClick={() => setShowAllBatch(true)}
              className="font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
            >
              Carregar todas ({keys.length})
            </button>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          {isSingle ? (
            <button
              type="button"
              onClick={() => handleCopyPayload(keys[0])}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copiedId === keys[0].id ? (
                <>
                  <Check className="h-4 w-4 text-[var(--brand-primary)]" />
                  Código QR Copiado
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar Código QR
                </>
              )}
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              Use papel adesivo A4 ou etiqueta térmica para impressão.
            </span>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Printer className="h-4 w-4 shrink-0" />
              {isSingle ? 'Imprimir Etiqueta' : `Imprimir Etiquetas (${visibleKeys.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
