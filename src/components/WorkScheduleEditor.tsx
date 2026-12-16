import React, { useMemo } from 'react';
import { Calendar, Clock, Copy, Lock, Moon, ShieldCheck } from 'lucide-react';
import {
  addDaysToDateKey,
  computeShiftDurationMinutes,
  formatDurationCompact,
  formatScheduleSummary,
  getDayScheduleForDateKey,
  getTodayLocalDateKey,
  SCHEDULE_PRESET_TEMPLATES,
  SCHEDULE_TYPE_CATALOG,
  WEEKDAY_OPTIONS,
} from '../services/workSchedule';
import type {
  DailyScheduleOverride,
  OperatorWorkSchedule,
  WeekdayIndex,
  WorkScheduleType,
} from '../types/keyVault';

interface WorkScheduleEditorProps {
  value: OperatorWorkSchedule;
  onChange: (next: OperatorWorkSchedule) => void;
  isAdminUser?: boolean;
  compact?: boolean;
}

const DEFAULT_DAILY_ENTRY: DailyScheduleOverride = {
  enabled: false,
  startTime: '08:00',
  endTime: '17:24',
  breakStartTime: '12:00',
  breakEndTime: '13:00',
};

export const WorkScheduleEditor: React.FC<WorkScheduleEditorProps> = ({
  value,
  onChange,
  isAdminUser = false,
  compact = false,
}) => {
  const activeMeta = useMemo(
    () => SCHEDULE_TYPE_CATALOG.find((c) => c.type === value.type) ?? SCHEDULE_TYPE_CATALOG[0],
    [value.type],
  );

  const todayKey = useMemo(() => getTodayLocalDateKey(), []);
  const tomorrowKey = useMemo(() => addDaysToDateKey(todayKey, 1), [todayKey]);

  const durationInfo = useMemo(
    () =>
      computeShiftDurationMinutes(
        value.startTime,
        value.endTime,
        value.type,
        value.breakStartTime,
        value.breakEndTime,
      ),
    [value.startTime, value.endTime, value.type, value.breakStartTime, value.breakEndTime],
  );

  const previewDays = useMemo(() => {
    const baseKey = todayKey;
    return Array.from({ length: 14 }, (_, idx) => {
      const dateKey = addDaysToDateKey(baseKey, idx);
      const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
      const dt = new Date(y, m - 1, d);
      const weekdayShort = dt
        .toLocaleDateString('pt-BR', { weekday: 'short' })
        .replace('.', '');
      const dayLabel = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
      const plan = getDayScheduleForDateKey(value, dateKey);
      return {
        dateKey,
        weekdayShort,
        dayLabel,
        isToday: idx === 0,
        plan,
      };
    });
  }, [value, todayKey]);

  const summaryText = useMemo(() => formatScheduleSummary(value), [value]);

  const handleSelectType = (nextType: WorkScheduleType) => {
    const meta = SCHEDULE_TYPE_CATALOG.find((c) => c.type === nextType);
    const next: OperatorWorkSchedule = {
      ...value,
      type: nextType,
      presetLabel: undefined,
    };

    if (nextType === '5x2') {
      next.weeklyDays =
        value.weeklyDays && value.weeklyDays.length === 5 ? value.weeklyDays : [1, 2, 3, 4, 5];
    } else if (nextType === '6x1') {
      next.weeklyDays =
        value.weeklyDays && value.weeklyDays.length === 6
          ? value.weeklyDays
          : [1, 2, 3, 4, 5, 6];
    } else if (nextType === '12x36') {
      next.workDaysCount = 1;
      next.offDaysCount = 1;
      next.anchorDate = value.anchorDate || todayKey;
      if (value.startTime === '08:00' && (value.endTime === '17:00' || value.endTime === '17:24')) {
        next.startTime = '07:00';
        next.endTime = '19:00';
      }
    } else if (nextType === '24x48') {
      next.workDaysCount = 1;
      next.offDaysCount = 2;
      next.anchorDate = value.anchorDate || todayKey;
      next.startTime = value.startTime || '07:00';
      next.endTime = value.startTime || '07:00';
    } else if (nextType === '4x2' || nextType === '5x1' || nextType === '6x2') {
      next.workDaysCount = meta?.defaultWorkDays ?? 4;
      next.offDaysCount = meta?.defaultOffDays ?? 2;
      next.anchorDate = value.anchorDate || todayKey;
    } else if (nextType === 'personalizada_ciclo') {
      next.workDaysCount = value.workDaysCount ?? 2;
      next.offDaysCount = value.offDaysCount ?? 2;
      next.anchorDate = value.anchorDate || todayKey;
    } else if (nextType === 'personalizada_semanal') {
      const baseDays = value.weeklyDays ?? [1, 2, 3, 4, 5];
      const existingOverrides = value.dailyOverrides ?? {};
      const nextOverrides: Partial<Record<WeekdayIndex, DailyScheduleOverride>> = {};
      for (const wd of WEEKDAY_OPTIONS) {
        nextOverrides[wd.index] = existingOverrides[wd.index] ?? {
          enabled: baseDays.includes(wd.index),
          startTime: value.startTime || '08:00',
          endTime: value.endTime === value.startTime ? '17:24' : value.endTime || '17:24',
          breakStartTime: value.breakStartTime,
          breakEndTime: value.breakEndTime,
        };
      }
      next.dailyOverrides = nextOverrides;
    }

    onChange(next);
  };

  const handleToggleWeeklyDay = (day: WeekdayIndex) => {
    const current = value.weeklyDays ?? [];
    const exists = current.includes(day);
    const nextDays = exists ? current.filter((d) => d !== day) : [...current, day];
    onChange({
      ...value,
      weeklyDays: nextDays,
      presetLabel: undefined,
    });
  };

  const handleDailyOverrideChange = (
    day: WeekdayIndex,
    patch: Partial<DailyScheduleOverride>,
  ) => {
    const currentOverrides = value.dailyOverrides ?? {};
    const prev = currentOverrides[day] ?? {
      ...DEFAULT_DAILY_ENTRY,
      enabled: (value.weeklyDays ?? [1, 2, 3, 4, 5]).includes(day),
      startTime: value.startTime,
      endTime: value.endTime === value.startTime ? '17:00' : value.endTime,
      breakStartTime: value.breakStartTime,
      breakEndTime: value.breakEndTime,
    };
    onChange({
      ...value,
      dailyOverrides: {
        ...currentOverrides,
        [day]: { ...prev, ...patch },
      },
      presetLabel: undefined,
    });
  };

  const handleCopyBaseTimesToActiveDays = () => {
    const currentOverrides = value.dailyOverrides ?? {};
    const nextOverrides: Partial<Record<WeekdayIndex, DailyScheduleOverride>> = {};
    for (const wd of WEEKDAY_OPTIONS) {
      const prev = currentOverrides[wd.index] ?? {
        ...DEFAULT_DAILY_ENTRY,
        enabled: (value.weeklyDays ?? [1, 2, 3, 4, 5]).includes(wd.index),
      };
      nextOverrides[wd.index] = {
        ...prev,
        startTime: value.startTime,
        endTime: value.endTime === value.startTime ? '17:00' : value.endTime,
        breakStartTime: value.breakStartTime,
        breakEndTime: value.breakEndTime,
      };
    }
    onChange({ ...value, dailyOverrides: nextOverrides });
  };

  const selectedWeeklyCount = value.weeklyDays?.length ?? 0;

  return (
    <div className="space-y-4">
      {/* Quick Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Modelos Prontos (1 clique)
          </span>
          <span className="font-mono text-[11px] font-semibold text-[var(--primary-color)] truncate">
            {summaryText}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
          {SCHEDULE_PRESET_TEMPLATES.map((tpl) => {
            const isActivePreset =
              value.presetLabel === tpl.label.split(' (')[0] ||
              (value.type === tpl.build(value.anchorDate).type &&
                value.startTime === tpl.build(value.anchorDate).startTime &&
                value.endTime === tpl.build(value.anchorDate).endTime);
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  const built = tpl.build(value.anchorDate || todayKey);
                  onChange({
                    ...built,
                    toleranceBeforeMinutes: value.toleranceBeforeMinutes ?? 15,
                    toleranceAfterMinutes: value.toleranceAfterMinutes ?? 15,
                    restrictAccessOutsideSchedule: value.restrictAccessOutsideSchedule ?? false,
                  });
                }}
                className={`rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isActivePreset
                    ? 'border-[var(--primary-color)] bg-[var(--brand-soft-tint)] text-[var(--text-primary)] ring-1 ring-[var(--primary-color)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-slate-300 hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="block truncate text-[11px] font-bold text-[var(--text-primary)]">
                  {tpl.label.split(' (')[0]}
                </span>
                <span className="block truncate font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                  {tpl.label.includes('(')
                    ? tpl.label.slice(tpl.label.indexOf('(') + 1, -1)
                    : tpl.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Schedule Type Selector */}
      <div className="space-y-1.5">
        <label
          htmlFor="work-schedule-type"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          Tipo de Escala / Jornada *
        </label>
        <select
          id="work-schedule-type"
          value={value.type}
          onChange={(e) => handleSelectType(e.target.value as WorkScheduleType)}
          className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
        >
          <optgroup label="Escalas Semanais">
            {SCHEDULE_TYPE_CATALOG.filter((c) => c.category === 'Semanal').map((item) => (
              <option key={item.type} value={item.type}>
                {item.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Plantões e Revezamentos">
            {SCHEDULE_TYPE_CATALOG.filter((c) => c.category === 'Plantão / Revezamento').map(
              (item) => (
                <option key={item.type} value={item.type}>
                  {item.label}
                </option>
              ),
            )}
          </optgroup>
          <optgroup label="Escalas Personalizadas">
            {SCHEDULE_TYPE_CATALOG.filter((c) => c.category === 'Personalizada').map((item) => (
              <option key={item.type} value={item.type}>
                {item.label}
              </option>
            ))}
          </optgroup>
        </select>
        <p className="text-[11px] text-[var(--text-secondary)]">{activeMeta.description}</p>
      </div>

      {/* Base Entry / Exit / Break Times (when not pure per-day override, or as default template for per-day) */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
            <Clock className="h-3.5 w-3.5 text-[var(--primary-color)]" />
            {value.type === 'personalizada_semanal'
              ? 'Horário Base (usado como padrão nos dias ativos)'
              : 'Horário de Trabalho e Intervalo'}
          </span>

          <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
            {durationInfo.isOvernight && (
              <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                <Moon className="h-3 w-3" />
                Noturno (cruza meia-noite)
              </span>
            )}
            <span className="font-semibold text-[var(--text-secondary)]">
              Carga líquida:{' '}
              <strong className="text-[var(--text-primary)]">
                {formatDurationCompact(durationInfo.netMinutes)}
              </strong>
              {durationInfo.breakMinutes > 0
                ? ` (${formatDurationCompact(durationInfo.breakMinutes)} intervalo)`
                : ''}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div>
            <label
              htmlFor="ws-start"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Entrada *
            </label>
            <input
              id="ws-start"
              type="time"
              required
              value={value.startTime}
              onChange={(e) => {
                const nextStart = e.target.value;
                onChange({
                  ...value,
                  startTime: nextStart,
                  endTime: value.type === '24x48' ? nextStart : value.endTime,
                  presetLabel: undefined,
                });
              }}
              className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="ws-end"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              {value.type === '24x48' ? 'Saída (+24h) *' : 'Saída *'}
            </label>
            <input
              id="ws-end"
              type="time"
              required
              disabled={value.type === '24x48'}
              value={value.type === '24x48' ? value.startTime : value.endTime}
              onChange={(e) =>
                onChange({ ...value, endTime: e.target.value, presetLabel: undefined })
              }
              className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none disabled:opacity-60 tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="ws-break-start"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Intervalo Início
            </label>
            <input
              id="ws-break-start"
              type="time"
              value={value.breakStartTime ?? ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  breakStartTime: e.target.value || undefined,
                  presetLabel: undefined,
                })
              }
              className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="ws-break-end"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Intervalo Fim
            </label>
            <input
              id="ws-break-end"
              type="time"
              value={value.breakEndTime ?? ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  breakEndTime: e.target.value || undefined,
                  presetLabel: undefined,
                })
              }
              className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
            />
          </div>
        </div>

        {value.type === 'personalizada_semanal' && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCopyBaseTimesToActiveDays}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--primary-color)] hover:underline cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              Aplicar horário base a todos os dias abaixo
            </button>
          </div>
        )}
      </div>

      {/* Mode 1: Weekly Days Picker (5x2 or 6x1) */}
      {(value.type === '5x2' || value.type === '6x1') && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">
              Dias de Trabalho na Semana
            </span>
            <span
              className={`font-mono text-[11px] font-semibold tabular-nums ${
                (value.type === '5x2' && selectedWeeklyCount !== 5) ||
                (value.type === '6x1' && selectedWeeklyCount !== 6)
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {selectedWeeklyCount} trabalhado(s) · {7 - selectedWeeklyCount} folga(s)
              {value.type === '5x2' ? ' (esperado: 5×2)' : ' (esperado: 6×1)'}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_OPTIONS.map((wd) => {
              const active = (value.weeklyDays ?? []).includes(wd.index);
              return (
                <button
                  key={wd.index}
                  type="button"
                  onClick={() => handleToggleWeeklyDay(wd.index)}
                  aria-pressed={active}
                  title={`${wd.label}: ${active ? 'Dia de trabalho' : 'Folga'}`}
                  className={`flex flex-col items-center justify-center rounded-lg border py-2 px-1 text-center transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-white shadow-2xs'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="text-xs font-bold">{wd.short}</span>
                  <span className="mt-0.5 text-[9px] font-medium opacity-85">
                    {active ? 'Trab.' : 'Folga'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mode 2: Cyclic Schedules (12x36, 24x48, 4x2, 5x1, 6x2, N×M) */}
      {activeMeta.mode === 'cycle' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--primary-color)]" />
              Referência do Ciclo ({activeMeta.shortLabel})
            </span>

            {value.type === '12x36' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChange({ ...value, anchorDate: todayKey })}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    (value.anchorDate || todayKey) === todayKey
                      ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Turma A (Inicia Hoje)
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...value, anchorDate: tomorrowKey })}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    value.anchorDate === tomorrowKey
                      ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Turma B (Inicia Amanhã)
                </button>
              </div>
            )}
          </div>

          <div
            className={`grid gap-3 ${
              value.type === 'personalizada_ciclo' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1'
            }`}
          >
            <div>
              <label
                htmlFor="ws-anchor-date"
                className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
              >
                Data Base (1º dia de trabalho do ciclo) *
              </label>
              <input
                id="ws-anchor-date"
                type="date"
                required
                value={value.anchorDate || todayKey}
                onChange={(e) => onChange({ ...value, anchorDate: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
              />
            </div>

            {value.type === 'personalizada_ciclo' && (
              <>
                <div>
                  <label
                    htmlFor="ws-cycle-work"
                    className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                  >
                    Dias Trabalhados (N) *
                  </label>
                  <input
                    id="ws-cycle-work"
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={value.workDaysCount ?? 2}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        workDaysCount: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                      })
                    }
                    className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-center font-mono text-sm font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ws-cycle-off"
                    className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                  >
                    Dias de Folga (M) *
                  </label>
                  <input
                    id="ws-cycle-off"
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={value.offDaysCount ?? 2}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        offDaysCount: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                      })
                    }
                    className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-center font-mono text-sm font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Mode 3: Per-Weekday Custom Times */}
      {value.type === 'personalizada_semanal' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 space-y-2">
          <span className="block text-xs font-bold text-[var(--text-primary)]">
            Horário Individual por Dia da Semana
          </span>

          <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {WEEKDAY_OPTIONS.map((wd) => {
              const ov = value.dailyOverrides?.[wd.index] ?? {
                ...DEFAULT_DAILY_ENTRY,
                enabled: (value.weeklyDays ?? [1, 2, 3, 4, 5]).includes(wd.index),
                startTime: value.startTime,
                endTime: value.endTime === value.startTime ? '17:00' : value.endTime,
              };
              return (
                <div
                  key={wd.index}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <label className="inline-flex min-w-[96px] items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ov.enabled}
                      onChange={(e) =>
                        handleDailyOverrideChange(wd.index, { enabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-[var(--primary-color)]"
                    />
                    <span>{wd.label}</span>
                  </label>

                  {ov.enabled ? (
                    <div className="flex items-center gap-1.5 font-mono tabular-nums">
                      <input
                        type="time"
                        aria-label={`Entrada ${wd.label}`}
                        value={ov.startTime}
                        onChange={(e) =>
                          handleDailyOverrideChange(wd.index, { startTime: e.target.value })
                        }
                        className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                      <span className="text-[var(--text-secondary)]">às</span>
                      <input
                        type="time"
                        aria-label={`Saída ${wd.label}`}
                        value={ov.endTime}
                        onChange={(e) =>
                          handleDailyOverrideChange(wd.index, { endTime: e.target.value })
                        }
                        className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                    </div>
                  ) : (
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Folga semanal
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tolerance & Login Access Restriction */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="ws-tol-before"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Tolerância antes da entrada (min)
            </label>
            <input
              id="ws-tol-before"
              type="number"
              min={0}
              max={180}
              value={value.toleranceBeforeMinutes ?? 15}
              onChange={(e) =>
                onChange({
                  ...value,
                  toleranceBeforeMinutes: Math.max(0, Math.min(180, Number(e.target.value) || 0)),
                })
              }
              className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="ws-tol-after"
              className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Tolerância após a saída (min)
            </label>
            <input
              id="ws-tol-after"
              type="number"
              min={0}
              max={180}
              value={value.toleranceAfterMinutes ?? 15}
              onChange={(e) =>
                onChange({
                  ...value,
                  toleranceAfterMinutes: Math.max(0, Math.min(180, Number(e.target.value) || 0)),
                })
              }
              className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(value.restrictAccessOutsideSchedule)}
            onChange={(e) =>
              onChange({ ...value, restrictAccessOutsideSchedule: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 accent-[var(--primary-color)]"
          />
          <span className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Lock className="h-3.5 w-3.5 text-[var(--primary-color)]" />
              Bloquear login fora da escala e tolerância configuradas
            </span>
            <span className="block text-[11px] text-[var(--text-secondary)] leading-snug">
              {isAdminUser
                ? 'Contas Administrador sempre mantêm acesso administrativo de contingência, registrando a escala para referência operacional.'
                : 'Quando ativado, o operador só consegue acessar o sistema durante o turno programado (com as tolerâncias acima).'}
            </span>
          </span>
        </label>
      </div>

      {/* Live 14-Day Schedule Preview */}
      {!compact && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Prévia Automática — Próximos 14 Dias
            </span>
            <span className="text-[var(--text-secondary)] font-mono tabular-nums">
              {previewDays.filter((d) => d.plan.isWorkDay).length} dias trabalho ·{' '}
              {previewDays.filter((d) => !d.plan.isWorkDay).length} folgas
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {previewDays.map((day) => (
              <div
                key={day.dateKey}
                title={`${day.weekdayShort} ${day.dayLabel}: ${
                  day.plan.isWorkDay ? `${day.plan.startTime}–${day.plan.endTime}` : 'Folga'
                }`}
                className={`rounded-lg border px-1.5 py-1.5 text-center transition-colors ${
                  day.plan.isWorkDay
                    ? 'border-emerald-300/80 bg-emerald-50/80 text-emerald-950 dark:border-emerald-700/70 dark:bg-emerald-950/40 dark:text-emerald-100'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)]'
                } ${day.isToday ? 'ring-1 ring-[var(--primary-color)]' : ''}`}
              >
                <span className="block text-[9px] font-bold uppercase tracking-wide opacity-80">
                  {day.weekdayShort}
                </span>
                <span className="block font-mono text-[10px] font-bold tabular-nums">
                  {day.dayLabel}
                </span>
                <span className="mt-0.5 block font-mono text-[9px] font-semibold tabular-nums truncate">
                  {day.plan.isWorkDay ? day.plan.startTime : 'Folga'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
