import React, { useEffect, useState } from 'react';
import { AlertTriangle, KeyRound, Lock, Plus, ShieldAlert, X } from 'lucide-react';
import {
  validateDepartment,
  validateKeyCode,
  validateKeyForm,
  validateRfidTag,
  validateRoomName,
  type KeyFieldErrors,
} from '../services/fieldValidation';
import {
  keyVaultEngine,
  normalizeBundleKeys,
  parseBundleKeysInput,
} from '../services/keyVaultEngine';
import { soundAlert } from '../services/soundAlert';
import type { CabinetId, FloorName } from '../types/keyVault';

interface AllocateSlotModalProps {
  isOpen: boolean;
  cabinet: CabinetId;
  slot: number;
  slotFormatted: string;
  floors: FloorName[];
  adminName: string;
  onClose: () => void;
  onSuccess: (createdSlot: number, code: string) => void;
}

export const AllocateSlotModal: React.FC<AllocateSlotModalProps> = ({
  isOpen,
  cabinet,
  slot,
  slotFormatted,
  floors,
  adminName,
  onClose,
  onSuccess,
}) => {
  const [code, setCode] = useState(`CH-${slotFormatted}`);
  const [rfidTag, setRfidTag] = useState(
    `RF-${(0x884000 + slot * 37).toString(16).toUpperCase()}`,
  );
  const [name, setName] = useState('');
  const [floor, setFloor] = useState<FloorName>(floors[Math.min(1, floors.length - 1)] ?? 'Térreo');
  const [sector, setSector] = useState('');
  const [isCritical, setIsCritical] = useState(false);
  const [hasSpareKey, setHasSpareKey] = useState(false);
  const [spareVaultLocation, setSpareVaultLocation] = useState('Cofre');
  const [bundleKeys, setBundleKeys] = useState<string[]>([]);
  const [bundleDraft, setBundleDraft] = useState('');
  const [fieldErrors, setFieldErrors] = useState<KeyFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCode(`CH-${slotFormatted}`);
    setRfidTag(`RF-${(0x884000 + slot * 37).toString(16).toUpperCase()}`);
    setName('');
    setFloor(floors[Math.min(1, floors.length - 1)] ?? 'Térreo');
    setSector('');
    setIsCritical(false);
    setHasSpareKey(false);
    setSpareVaultLocation('Cofre');
    setBundleKeys([]);
    setBundleDraft('');
    setFieldErrors({});
    setFormError(null);
  }, [isOpen, slot, slotFormatted, floors]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const validateSingle = (field: 'code' | 'rfidTag' | 'name' | 'sector', value: string) => {
    if (!value.trim()) return;
    const check =
      field === 'code'
        ? validateKeyCode(value)
        : field === 'rfidTag'
          ? validateRfidTag(value)
          : field === 'name'
            ? validateRoomName(value)
            : validateDepartment(value);

    setFieldErrors((prev) => {
      const next = { ...prev };
      if (check.valid) delete next[field];
      else next[field] = check.message;
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateKeyForm({
      code,
      rfidTag,
      slot,
      name,
      sector,
      requireSlot: true,
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setFormError(validation.firstError ?? 'Corrija os campos inválidos antes de alocar.');
      return;
    }

    setFieldErrors({});
    const pendingBundle = parseBundleKeysInput(bundleDraft) ?? [];
    const finalBundleKeys = normalizeBundleKeys([...bundleKeys, ...pendingBundle]) ?? [];

    const res = keyVaultEngine.addKey(
      {
        code,
        rfidTag,
        cabinet,
        slot,
        name,
        floor,
        sector,
        isCritical,
        hasSpareKey,
        spareVaultLocation,
        bundleKeys: finalBundleKeys,
      },
      adminName,
    );

    if (res.ok) {
      soundAlert.playSuccessChime();
      onSuccess(slot, code.trim().toUpperCase());
    } else {
      setFormError(res.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="allocate-slot-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-300/70 bg-cyan-50 text-cyan-700 dark:border-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-300">
              <KeyRound className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-cyan-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300">
                  Gabinete {cabinet} · Slot {slotFormatted}
                </span>
              </div>
              <h2
                id="allocate-slot-title"
                className="mt-1 font-display text-base font-bold text-[var(--text-primary)]"
              >
                Alocar Nova Chave no Slot {slotFormatted}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="alloc-code"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Código da Chave *
              </label>
              <input
                id="alloc-code"
                type="text"
                required
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase());
                  if (fieldErrors.code) setFieldErrors((p) => ({ ...p, code: undefined }));
                }}
                onBlur={() => validateSingle('code', code)}
                className={`min-h-[42px] w-full rounded-xl border bg-[var(--bg-app)] px-3 font-mono text-sm font-semibold text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:outline-none ${
                  fieldErrors.code
                    ? 'border-red-400 focus:border-[#DC2626]'
                    : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                }`}
              />
              {fieldErrors.code && (
                <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{fieldErrors.code}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="alloc-rfid"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Tag RFID *
              </label>
              <input
                id="alloc-rfid"
                type="text"
                required
                value={rfidTag}
                onChange={(e) => {
                  setRfidTag(e.target.value.toUpperCase());
                  if (fieldErrors.rfidTag) setFieldErrors((p) => ({ ...p, rfidTag: undefined }));
                }}
                onBlur={() => validateSingle('rfidTag', rfidTag)}
                className={`min-h-[42px] w-full rounded-xl border bg-[var(--bg-app)] px-3 font-mono text-sm font-semibold text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:outline-none ${
                  fieldErrors.rfidTag
                    ? 'border-red-400 focus:border-[#DC2626]'
                    : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                }`}
              />
              {fieldErrors.rfidTag && (
                <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{fieldErrors.rfidTag}</p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="alloc-name"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Nome / Descrição da Sala *
            </label>
            <input
              id="alloc-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              onBlur={() => validateSingle('name', name)}
              placeholder="Ex: Sala de Reunião Executiva 03"
              className={`min-h-[42px] w-full rounded-xl border bg-[var(--bg-app)] px-3 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:outline-none ${
                fieldErrors.name
                  ? 'border-red-400 focus:border-[#DC2626]'
                  : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
              }`}
            />
            {fieldErrors.name && (
              <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{fieldErrors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="alloc-floor"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Andar / Pavimento *
              </label>
              <select
                id="alloc-floor"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
              >
                {floors.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="alloc-sector"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Setor Responsável *
              </label>
              <input
                id="alloc-sector"
                type="text"
                required
                value={sector}
                onChange={(e) => {
                  setSector(e.target.value);
                  if (fieldErrors.sector) setFieldErrors((p) => ({ ...p, sector: undefined }));
                }}
                onBlur={() => validateSingle('sector', sector)}
                placeholder="Ex: Facilities, TI"
                className={`min-h-[42px] w-full rounded-xl border bg-[var(--bg-app)] px-3 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:outline-none ${
                  fieldErrors.sector
                    ? 'border-red-400 focus:border-[#DC2626]'
                    : 'border-[var(--border-subtle)] focus:border-[var(--primary-color)]'
                }`}
              />
              {fieldErrors.sector && (
                <p className="mt-1 text-[11px] font-medium text-[#DC2626]">{fieldErrors.sector}</p>
              )}
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2.5 text-xs text-[var(--text-primary)] dark:border-amber-800/70 dark:bg-amber-950/30 cursor-pointer">
            <input
              type="checkbox"
              checked={isCritical}
              onChange={(e) => setIsCritical(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            <span className="leading-snug">
              <strong className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                Chave Crítica / Acesso Restrito
              </strong>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                Exige justificativa detalhada do operador no momento da liberação.
              </span>
            </span>
          </label>

          <div className="space-y-2 rounded-xl border border-teal-200/80 bg-teal-50/65 px-3 py-2.5 text-xs text-[var(--text-primary)] dark:border-teal-800/70 dark:bg-teal-950/25">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hasSpareKey}
                onChange={(e) => setHasSpareKey(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-teal-600"
              />
              <span className="leading-snug">
                <strong className="inline-flex items-center gap-1 font-semibold text-teal-800 dark:text-teal-300">
                  <Lock className="h-3.5 w-3.5" />
                  Possui Chave Reserva no Cofre (+R)
                </strong>
                <span className="block text-[11px] text-[var(--text-secondary)]">
                  Registra cópia reserva guardada no Cofre sem ocupar outro gancho.
                </span>
              </span>
            </label>
            {hasSpareKey && (
              <input
                type="text"
                value={spareVaultLocation}
                onChange={(e) => setSpareVaultLocation(e.target.value)}
                placeholder="Localização no Cofre (ex.: Cofre · Gaveta 01)"
                className="min-h-[36px] w-full rounded-lg border border-teal-300 bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-teal-600 focus:outline-none"
              />
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3 py-2.5 text-xs text-[var(--text-primary)] dark:border-indigo-800/70 dark:bg-indigo-950/25">
            <div>
              <strong className="inline-flex items-center gap-1 font-semibold text-indigo-800 dark:text-indigo-300">
                <KeyRound className="h-3.5 w-3.5" />
                Molho / Várias Chaves no Gancho (Opcional)
              </strong>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                Liste os quadros ou portas presos nesta mesma argola (separe por ";").
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={bundleDraft}
                onChange={(e) => setBundleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const parsed = parseBundleKeysInput(bundleDraft);
                    if (parsed && parsed.length > 0) {
                      setBundleKeys((prev) => normalizeBundleKeys([...prev, ...parsed]) ?? []);
                      setBundleDraft('');
                    }
                  }
                }}
                placeholder="Ex: QGBT Principal; QDC Iluminação..."
                className="min-h-[34px] flex-1 rounded-lg border border-indigo-200 bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const parsed = parseBundleKeysInput(bundleDraft);
                  if (parsed && parsed.length > 0) {
                    setBundleKeys((prev) => normalizeBundleKeys([...prev, ...parsed]) ?? []);
                    setBundleDraft('');
                  }
                }}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Add
              </button>
            </div>
            {bundleKeys.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {bundleKeys.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 dark:border-indigo-800 dark:text-indigo-200"
                  >
                    {item}
                    <button
                      type="button"
                      onClick={() => setBundleKeys((prev) => prev.filter((b) => b !== item))}
                      aria-label={`Remover ${item}`}
                      className="text-indigo-500 hover:text-red-600 cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {formError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/35">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-4 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              style={{ backgroundColor: 'var(--primary-color)' }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Alocar Chave
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
