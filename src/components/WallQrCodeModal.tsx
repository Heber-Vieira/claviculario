import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Printer, X } from 'lucide-react';
import { QrCodeMatrix } from './QrCodeMatrix';

interface WallQrCodeModalProps {
  isOpen: boolean;
  companyLogo?: string | null;
  companyName?: string;
  showCompanyName?: boolean;
  onClose: () => void;
  onPreviewExclusiveMode: () => void;
}

export function getExclusiveRequesterUrl(): string {
  if (typeof window === 'undefined') return '?portal=solicitante';
  const url = new URL(window.location.href);
  url.search = '?portal=solicitante';
  url.hash = '';
  return url.toString();
}

export const WallQrCodeModal: React.FC<WallQrCodeModalProps> = ({
  isOpen,
  companyLogo,
  companyName,
  showCompanyName = false,
  onClose,
  onPreviewExclusiveMode,
}) => {
  const [copied, setCopied] = useState(false);

  const exclusiveUrl = useMemo(() => getExclusiveRequesterUrl(), []);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exclusiveUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wall-qr-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl my-auto space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="wall-qr-title"
              className="font-display text-xl font-bold text-[#0F172A]"
            >
              Acesso do Solicitante
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Imprima o cartaz para fixar na parede ou compartilhe o link direto.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Direct Link */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            readOnly
            value={exclusiveUrl}
            onClick={(e) => (e.target as HTMLInputElement).select()}
            aria-label="Link exclusivo do solicitante"
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 font-mono text-xs text-slate-700 focus:border-[var(--brand-primary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 shrink-0" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0" />
                Copiar Link
              </>
            )}
          </button>
        </div>

        {/* Ultra-Compact Printable Wall Card */}
        <div
          id="wall-qr-poster"
          className="relative mx-auto w-full max-w-[280px] overflow-hidden rounded-xl border border-slate-200 bg-white text-center shadow-xs"
        >
          {/* Top Brand Accent Bar */}
          <div
            className="h-1.5 w-full"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          />

          <div className="flex flex-col items-center gap-2.5 p-3.5">
            {companyLogo ? (
              <div className="flex flex-col items-center gap-0.5">
                <img
                  src={companyLogo}
                  alt="Logotipo da empresa"
                  className="h-6 max-w-[140px] object-contain"
                />
                {showCompanyName && companyName?.trim() && (
                  <p className="font-display text-[9px] font-bold tracking-wide text-slate-600 uppercase">
                    {companyName.trim()}
                  </p>
                )}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5">
                <span
                  className="flex h-5 w-5 items-center justify-center rounded text-white font-display text-[10px] font-extrabold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  CT
                </span>
                <span className="font-display text-xs font-extrabold tracking-tight text-[#0F172A]">
                  Clavi<span style={{ color: 'var(--brand-primary)' }}>Tech</span>
                  {showCompanyName && companyName?.trim() ? ` · ${companyName.trim()}` : ''}
                </span>
              </div>
            )}

            <div className="space-y-0.5">
              <h3 className="font-display text-base font-extrabold tracking-tight text-[#0F172A]">
                Solicitar Chave
              </h3>
              <p className="text-[10px] text-slate-500 leading-tight">
                Escaneie para reservar e gerar seu PIN
              </p>
            </div>

            <div className="relative inline-flex items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC] p-2.5">
              <span
                aria-hidden="true"
                className="absolute left-1.5 top-1.5 h-2.5 w-2.5 rounded-tl border-l-2 border-t-2"
                style={{ borderColor: 'var(--brand-primary)' }}
              />
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-tr border-r-2 border-t-2"
                style={{ borderColor: 'var(--brand-primary)' }}
              />
              <span
                aria-hidden="true"
                className="absolute bottom-1.5 left-1.5 h-2.5 w-2.5 rounded-bl border-b-2 border-l-2"
                style={{ borderColor: 'var(--brand-primary)' }}
              />
              <span
                aria-hidden="true"
                className="absolute bottom-1.5 right-1.5 h-2.5 w-2.5 rounded-br border-b-2 border-r-2"
                style={{ borderColor: 'var(--brand-primary)' }}
              />
              <div className="rounded-lg bg-white p-1.5">
                <QrCodeMatrix value={exclusiveUrl} size={132} />
              </div>
            </div>

            <div className="w-full space-y-1 border-t border-slate-100 pt-2 text-left text-[9.5px] text-slate-600 leading-tight">
              <p>
                <strong className="text-[#0F172A]">1.</strong> Escaneie, escolha a chave e confirme.
              </p>
              <p>
                <strong className="text-[#0F172A]">2.</strong> Chame pelo interfone e informe o PIN.
              </p>
            </div>

            <div className="w-full border-t border-slate-100 pt-1.5 text-[9px] text-slate-400 flex items-center justify-between">
              <span>Tolerância: 1h</span>
              <span>Sala de Operação</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => {
              onClose();
              onPreviewExclusiveMode();
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            Visualizar Tela
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="h-4 w-4 shrink-0" />
            Imprimir Cartaz
          </button>
        </div>
      </div>
    </div>
  );
};
