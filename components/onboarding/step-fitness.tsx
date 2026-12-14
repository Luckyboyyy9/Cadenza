import * as React from "react";
import {
  CheckCircle2,
  Flame,
  Gauge,
  HeartPulse,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Zap,
} from "lucide-react";
import { formatPaceSecPerKm, ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import type { OnboardingPayload } from "@/lib/training/onboarding-schema";
import { computeHeartRateZones } from "@/lib/training/zones";
import type { DetectedPersonalRecord } from "./onboarding-wizard";
import {
  DurationInputs,
  RangeSliderField,
  SelectableCard,
} from "./onboarding-fields";

interface StepFitnessProps {
  data: OnboardingPayload;
  onChange: (patch: Partial<OnboardingPayload>) => void;
  syncedRunCount?: number;
  detectedPersonalRecords?: DetectedPersonalRecord[];
}

const ZONE_EDIT_FIELDS = [
  { key: "easy", zoneNumber: 2 as const, label: "Zona 2 · Lari Santai" },
  { key: "marathon", zoneNumber: 3 as const, label: "Zona 3 · Lari Stabil" },
  { key: "threshold", zoneNumber: 4 as const, label: "Zona 4 · Lari Tempo" },
  { key: "interval", zoneNumber: 5 as const, label: "Zona 5 · Lari Cepat" },
] as const;

interface BpmNumberInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (nextVal: number) => void;
}

function BpmNumberInput({
  label,
  value,
  min,
  max,
  onCommit,
}: BpmNumberInputProps) {
  const [draft, setDraft] = React.useState<string | null>(null);

  return (
    <label className="flex-1 text-[11px] text-muted">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={draft ?? String(value)}
        onFocus={() => setDraft(String(value))}
        onChange={(e) => {
          const nextRaw = e.target.value;
          setDraft(nextRaw);
          const parsed = Number(nextRaw);
          if (
            nextRaw.trim() !== "" &&
            Number.isFinite(parsed) &&
            parsed >= min &&
            parsed <= max
          ) {
            onCommit(Math.round(parsed));
          }
        }}
        onBlur={() => {
          if (draft !== null) {
            const parsed = Number(draft);
            const clamped = Number.isFinite(parsed)
              ? Math.max(min, Math.min(max, Math.round(parsed)))
              : value;
            onCommit(clamped);
            setDraft(null);
          }
        }}
        className="mt-1 min-h-[38px] w-full rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-semibold text-foreground tabular-nums focus:border-primary focus:outline-none"
      />
    </label>
  );
}

export function StepFitness({
  data,
  onChange,
  syncedRunCount = 0,
  detectedPersonalRecords = [],
}: StepFitnessProps) {
  const copy = ONBOARDING_COPY.fitness;
  const goalCopy = ONBOARDING_COPY.goal;
  const [showCustomZones, setShowCustomZones] = React.useState(false);

  const guidanceMode = data.trainingGuidanceMode ?? "heart_rate";
  const hrMax = data.hrMax ?? 190;
  const hrRest = data.hrRest ?? 58;
  const easyPaceSecPerKm = data.easyPaceSecPerKm ?? 480;
  const estimatedZones = computeHeartRateZones({ hrMax, hrRest }).zones;
  const activeZones = data.customHrZones ?? {
    easy: {
      zoneNumber: 2 as const,
      minBpm: estimatedZones.easy.minBpm,
      maxBpm: estimatedZones.easy.maxBpm,
    },
    marathon: {
      zoneNumber: 3 as const,
      minBpm: estimatedZones.marathon.minBpm,
      maxBpm: estimatedZones.marathon.maxBpm,
    },
    threshold: {
      zoneNumber: 4 as const,
      minBpm: estimatedZones.threshold.minBpm,
      maxBpm: estimatedZones.threshold.maxBpm,
    },
    interval: {
      zoneNumber: 5 as const,
      minBpm: estimatedZones.interval.minBpm,
      maxBpm: estimatedZones.interval.maxBpm,
    },
  };
  const hrZonesSource = data.hrZonesSource ?? "estimated";
  const easyPacePct = Math.max(
    0,
    Math.min(100, ((easyPaceSecPerKm - 300) / (660 - 300)) * 100),
  );

  const updateZoneBound = (
    key: "easy" | "marathon" | "threshold" | "interval",
    bound: "minBpm" | "maxBpm",
    rawValue: number,
  ) => {
    const safeVal = Math.max(70, Math.min(225, Math.round(rawValue || 0)));
    const nextZones = {
      ...activeZones,
      [key]: {
        ...activeZones[key],
        [bound]: safeVal,
      },
    };
    if (bound === "minBpm" && nextZones[key].maxBpm <= safeVal) {
      nextZones[key].maxBpm = Math.min(230, safeVal + 5);
    }
    if (bound === "maxBpm" && nextZones[key].minBpm >= safeVal) {
      nextZones[key].minBpm = Math.max(65, safeVal - 5);
    }
    onChange({
      customHrZones: nextZones,
      hrZonesSource: "custom",
    });
  };

  const resetToEstimatedZones = () => {
    onChange({
      customHrZones: undefined,
      hrZonesSource: "estimated",
    });
  };

  const getPresetIcon = (id: "beginner" | "intermediate" | "advanced") => {
    if (id === "beginner") return <Gauge className="h-4 w-4" />;
    if (id === "intermediate") return <Zap className="h-4 w-4" />;
    return <Flame className="h-4 w-4" />;
  };

  return (
    <div className="space-y-6">
      {syncedRunCount > 0 ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-zone-easy-strong/30 bg-zone-easy/10 px-3.5 py-2.5 text-xs text-foreground"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
            aria-hidden="true"
          />
          <span>
            Jarak mingguan, kecepatan lari santai, dan{" "}
            {hrZonesSource === "smartwatch_intervals"
              ? "zona detak jantung smartwatch"
              : "estimasi detak jantung"}{" "}
            sudah diisi otomatis dari {syncedRunCount} catatan jam tanganmu.
            Kamu tetap bisa menyesuaikannya kapan saja.
          </span>
        </div>
      ) : null}

      <section aria-labelledby="fitness-preset-heading" className="space-y-2.5">
        <h2
          id="fitness-preset-heading"
          className="text-xs font-semibold tracking-wide text-muted uppercase"
        >
          {copy.presetTitle}
        </h2>
        <div className="grid grid-cols-1 gap-2.5">
          {copy.presets.map((preset) => (
            <SelectableCard
              key={preset.id}
              selected={data.fitnessPreset === preset.id}
              title={preset.title}
              description={preset.desc}
              badge={`~${preset.weeklyKm} km/minggu`}
              icon={getPresetIcon(preset.id)}
              onSelect={() =>
                onChange({
                  fitnessPreset: preset.id,
                  weeklyKm4w: preset.weeklyKm,
                  longestRunKm: preset.longestKm,
                })
              }
            />
          ))}
        </div>
      </section>

      <div className="space-y-3">
        <RangeSliderField
          id="weekly-km-4w"
          label={copy.weeklyKmLabel}
          value={data.weeklyKm4w}
          min={0}
          max={100}
          step={1}
          unitLabel="km/minggu"
          valueText={`${data.weeklyKm4w} kilometer per minggu`}
          onChange={(val) => {
            const nextMaxLongest = val === 0 ? 3 : Math.max(3, val);
            onChange({
              weeklyKm4w: val,
              longestRunKm: Math.min(data.longestRunKm, nextMaxLongest),
            });
          }}
        />

        <RangeSliderField
          id="longest-run-km"
          label={copy.longestRunLabel}
          value={Math.min(
            data.longestRunKm,
            Math.min(42, Math.max(5, data.weeklyKm4w)),
          )}
          min={0}
          max={Math.min(42, Math.max(5, data.weeklyKm4w))}
          step={1}
          unitLabel="km"
          valueText={`${Math.min(data.longestRunKm, Math.min(42, Math.max(5, data.weeklyKm4w)))} kilometer`}
          onChange={(val) => onChange({ longestRunKm: val })}
        />

        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-semibold text-foreground">
            Pengalaman lari rutin (opsional)
          </p>
          <p className="text-[11px] leading-relaxed text-muted">
            Membantu membedakan pemula total dari pelari berpengalaman yang baru
            kembali berlatih dari volume rendah.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              { months: 3, label: "Baru mulai (< 6 bln)" },
              { months: 18, label: "Rutin 6–24 bulan" },
              { months: 36, label: "Berpengalaman (> 2 thn)" },
            ].map((opt) => {
              const current = data.runningExperienceMonths ?? 3;
              const selected =
                opt.months === 3
                  ? current < 12
                  : opt.months === 18
                    ? current >= 12 && current < 30
                    : current >= 30;
              return (
                <button
                  key={opt.months}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    onChange({ runningExperienceMonths: opt.months })
                  }
                  className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    selected
                      ? "border-primary bg-primary text-on-primary"
                      : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Heart Rate vs Pace Training Guidance + Personal Smartwatch HR Zones */}
      <section aria-labelledby="guidance-mode-heading" className="space-y-3">
        <div>
          <h2
            id="guidance-mode-heading"
            className="text-xs font-semibold tracking-wide text-muted uppercase"
          >
            Patokan latihan utama
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Pilih panduan yang paling relevan dengan kondisi tubuh dan zona
            detak jantung di smartwatch kamu.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SelectableCard
            selected={guidanceMode === "heart_rate"}
            title="Detak Jantung (Disarankan)"
            description="Lari santai mengikuti Zona 2 di jam tanganmu. Kecepatan boleh melambat (misal 8:30–9:30/km) asal detak jantung tenang."
            icon={<HeartPulse className="h-4 w-4" />}
            onSelect={() => onChange({ trainingGuidanceMode: "heart_rate" })}
          />
          <SelectableCard
            selected={guidanceMode === "pace"}
            title="Kecepatan (Menit/km)"
            description="Mengikuti target kecepatan per kilometer dari catatan lomba atau tes terakhir."
            icon={<Timer className="h-4 w-4" />}
            onSelect={() => onChange({ trainingGuidanceMode: "pace" })}
          />
        </div>

        <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="easy-pace-comfort"
                className="text-sm font-semibold text-foreground"
              >
                Kecepatan lari santai nyaman saat ini
              </label>
              <span className="text-base font-bold text-primary tabular-nums">
                {formatPaceSecPerKm(easyPaceSecPerKm)}
              </span>
            </div>
            <input
              id="easy-pace-comfort"
              type="range"
              min={300}
              max={660}
              step={15}
              value={easyPaceSecPerKm}
              aria-valuetext={formatPaceSecPerKm(easyPaceSecPerKm)}
              onChange={(e) =>
                onChange({ easyPaceSecPerKm: Number(e.target.value) })
              }
              style={
                {
                  "--slider-progress": `${easyPacePct}%`,
                } as React.CSSProperties
              }
              className="cadenza-range"
            />
            <div className="flex items-center justify-between text-[11px] text-muted tabular-nums">
              <span>5:00/km</span>
              <span>Geser sesuai kecepatan ngobrol santaimu</span>
              <span>11:00/km</span>
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-3">
            <RangeSliderField
              id="hr-max-slider"
              label="Detak jantung maksimal"
              value={hrMax}
              min={155}
              max={225}
              step={1}
              unitLabel="denyut/menit"
              valueText={`${hrMax} denyut per menit`}
              onChange={(val) => onChange({ hrMax: val })}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zone-easy-strong/25 bg-zone-easy/10 px-3 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">
                  Target Lari Santai (Zona 2):{" "}
                  <span className="tabular-nums">
                    {activeZones.easy.minBpm}–{activeZones.easy.maxBpm}{" "}
                    denyut/menit
                  </span>
                </span>
                <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                  {hrZonesSource === "smartwatch_intervals"
                    ? "Sesuai Smartwatch"
                    : hrZonesSource === "custom"
                      ? "Zona Disesuaikan"
                      : "Estimasi Otomatis"}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowCustomZones((prev) => !prev)}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showCustomZones
                    ? "Tutup Pengaturan Zona"
                    : "Sesuaikan dengan Jam Tangan"}
                </span>
              </button>
            </div>

            {showCustomZones ? (
              <div className="space-y-3 rounded-xl border border-border bg-surface-2 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs leading-relaxed text-muted">
                    Samakan angka batas bawah dan atas dengan zona detak jantung
                    di Garmin Connect, COROS, Apple Watch, atau jam tanganmu.
                  </p>
                  {hrZonesSource === "custom" ? (
                    <button
                      type="button"
                      onClick={resetToEstimatedZones}
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-muted hover:text-foreground"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset ke Estimasi</span>
                    </button>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {ZONE_EDIT_FIELDS.map((field) => {
                    const z = activeZones[field.key];
                    return (
                      <div
                        key={field.key}
                        className="rounded-xl border border-border bg-surface p-2.5"
                      >
                        <p className="text-xs font-semibold text-foreground">
                          {field.label}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <BpmNumberInput
                            label="Minimal"
                            value={z.minBpm}
                            min={70}
                            max={220}
                            onCommit={(nextVal) =>
                              updateZoneBound(field.key, "minBpm", nextVal)
                            }
                          />
                          <span className="pt-5 text-xs text-muted">–</span>
                          <BpmNumberInput
                            label="Maksimal"
                            value={z.maxBpm}
                            min={75}
                            max={230}
                            onCommit={(nextVal) =>
                              updateZoneBound(field.key, "maxBpm", nextVal)
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-[11px] leading-relaxed text-muted">
                {hrZonesSource === "smartwatch_intervals"
                  ? "Zona ini diambil langsung dari pengaturan lari smartwatch kamu di Intervals.icu (ubah lewat menu Sesuaikan dengan Jam Tangan bila ingin menggantinya)."
                  : hrZonesSource === "custom"
                    ? "Target Zona 2 sedang memakai batas kustom. Buka menu di atas dan klik Reset ke Estimasi bila ingin menghitung otomatis dari detak maksimal."
                    : "Jika zona di Garmin, COROS, atau Apple Watch kamu berbeda, klik tombol di atas untuk menyamakannya."}
              </p>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="benchmark-heading" className="space-y-3">
        <div>
          <h2
            id="benchmark-heading"
            className="text-xs font-semibold tracking-wide text-muted uppercase"
          >
            {copy.benchmarkTitle}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Dipakai untuk mengukur tingkat kebugaran saat ini agar pace sesi
            Tempo dan Interval tepat sasaran. Lari Santai tetap mengutamakan
            zona detak jantungmu.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SelectableCard
            selected={data.hasRecentRace}
            title={copy.hasBenchmark}
            onSelect={() => {
              const fallbackPr = detectedPersonalRecords[0];
              onChange({
                hasRecentRace: true,
                recentRacePreset:
                  data.recentRaceTimeS !== undefined
                    ? data.recentRacePreset
                    : (fallbackPr?.preset ?? data.recentRacePreset),
                recentRaceTimeS:
                  data.recentRaceTimeS ?? fallbackPr?.timeS ?? 1_800,
              });
            }}
          />
          <SelectableCard
            selected={!data.hasRecentRace}
            title={copy.noBenchmark}
            onSelect={() =>
              onChange({
                hasRecentRace: false,
                recentRaceTimeS: undefined,
              })
            }
          />
        </div>

        {data.hasRecentRace ? (
          <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
            {detectedPersonalRecords.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-primary/25 bg-surface-2 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>Terdeteksi dari Rekor Pribadi jam tanganmu</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {detectedPersonalRecords.map((pr) => {
                    const active =
                      data.recentRacePreset === pr.preset &&
                      data.recentRaceTimeS === pr.timeS;
                    return (
                      <button
                        key={pr.preset}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onChange({
                            recentRacePreset: pr.preset,
                            recentRaceTimeS: pr.timeS,
                          })
                        }
                        className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-1.5 font-mono text-xs font-bold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                          active
                            ? "border-primary bg-primary text-on-primary"
                            : "border-border bg-surface text-foreground hover:bg-surface-3"
                        }`}
                      >
                        {pr.label} · {pr.timeLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div>
              <span className="block text-xs font-semibold tracking-wide text-muted uppercase">
                {copy.benchmarkDistanceLabel}
              </span>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {copy.benchmarkDistances.map((item) => {
                  const active = data.recentRacePreset === item.id;
                  const matchedPr = detectedPersonalRecords.find(
                    (pr) => pr.preset === item.id,
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChange({
                          recentRacePreset: item.id,
                          ...(matchedPr
                            ? { recentRaceTimeS: matchedPr.timeS }
                            : {}),
                        })
                      }
                      className={`min-h-[44px] cursor-pointer rounded-xl border text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                        active
                          ? "border-primary bg-primary text-on-primary"
                          : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-semibold tracking-wide text-muted uppercase">
                {copy.benchmarkTimeLabel}
              </span>
              <DurationInputs
                idPrefix="benchmark-time"
                totalSeconds={data.recentRaceTimeS ?? 1_800}
                onChange={(secs) =>
                  onChange({ recentRaceTimeS: Math.max(180, secs) })
                }
                labels={{
                  hours: goalCopy.hoursLabel,
                  minutes: goalCopy.minutesLabel,
                  seconds: goalCopy.secondsLabel,
                }}
              />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-surface-2 p-4 text-xs leading-relaxed text-muted">
            {copy.noBenchmarkNote}
          </div>
        )}
      </section>
    </div>
  );
}
