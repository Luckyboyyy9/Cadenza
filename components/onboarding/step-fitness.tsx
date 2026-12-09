import {
  CheckCircle2,
  Flame,
  Gauge,
  HeartPulse,
  Timer,
  Zap,
} from "lucide-react";
import { formatPaceSecPerKm, ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import type { OnboardingPayload } from "@/lib/training/onboarding-schema";
import { computeHeartRateZones } from "@/lib/training/zones";
import {
  DurationInputs,
  RangeSliderField,
  SelectableCard,
} from "./onboarding-fields";

interface StepFitnessProps {
  data: OnboardingPayload;
  onChange: (patch: Partial<OnboardingPayload>) => void;
  syncedRunCount?: number;
}

export function StepFitness({
  data,
  onChange,
  syncedRunCount = 0,
}: StepFitnessProps) {
  const copy = ONBOARDING_COPY.fitness;
  const goalCopy = ONBOARDING_COPY.goal;

  const guidanceMode = data.trainingGuidanceMode ?? "heart_rate";
  const hrMax = data.hrMax ?? 190;
  const hrRest = data.hrRest ?? 58;
  const easyPaceSecPerKm = data.easyPaceSecPerKm ?? 480;
  const hrPreview = computeHeartRateZones({ hrMax, hrRest });
  const easyPacePct = Math.max(
    0,
    Math.min(100, ((easyPaceSecPerKm - 300) / (660 - 300)) * 100),
  );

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
            Jarak mingguan, kecepatan lari santai, dan estimasi detak jantung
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
          onChange={(val) =>
            onChange({
              weeklyKm4w: val,
              longestRunKm: Math.min(data.longestRunKm, Math.max(3, val)),
            })
          }
        />

        <RangeSliderField
          id="longest-run-km"
          label={copy.longestRunLabel}
          value={data.longestRunKm}
          min={0}
          max={42}
          step={1}
          unitLabel="km"
          valueText={`${data.longestRunKm} kilometer`}
          onChange={(val) => onChange({ longestRunKm: val })}
        />
      </div>

      {/* Heart Rate vs Pace Training Guidance + Personal Easy Pace */}
      <section aria-labelledby="guidance-mode-heading" className="space-y-3">
        <div>
          <h2
            id="guidance-mode-heading"
            className="text-xs font-semibold tracking-wide text-muted uppercase"
          >
            Patokan latihan utama
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Pilih panduan yang paling relevan dengan kondisi tubuh dan cuaca
            larimu saat ini.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SelectableCard
            selected={guidanceMode === "heart_rate"}
            title="Detak Jantung (Disarankan)"
            description="Lari santai mengikuti Zona 2 detak jantung. Kecepatan boleh melambat (misal 8:30–9:30/km) asal napas tenang."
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

        <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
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

          <div className="border-t border-border pt-3">
            <RangeSliderField
              id="hr-max-slider"
              label="Detak jantung maksimal"
              value={hrMax}
              min={155}
              max={215}
              step={1}
              unitLabel="denyut/menit"
              valueText={`${hrMax} denyut per menit`}
              onChange={(val) => onChange({ hrMax: val })}
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zone-easy-strong/25 bg-zone-easy/10 px-3 py-2 text-xs">
              <span className="font-medium text-foreground">
                Target Lari Santai (Zona 2)
              </span>
              <span className="font-bold text-foreground tabular-nums">
                {hrPreview.zones.easy.minBpm}–{hrPreview.zones.easy.maxBpm}{" "}
                denyut/menit
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Patokan cepat: 220 dikurangi usiamu, atau cek angka detak jantung
              tertinggi yang pernah tercatat di jam tangan.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="benchmark-heading" className="space-y-3">
        <h2
          id="benchmark-heading"
          className="text-xs font-semibold tracking-wide text-muted uppercase"
        >
          {copy.benchmarkTitle}
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SelectableCard
            selected={data.hasRecentRace}
            title={copy.hasBenchmark}
            onSelect={() =>
              onChange({
                hasRecentRace: true,
                recentRaceTimeS: data.recentRaceTimeS ?? 1_800,
              })
            }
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
            <div>
              <span className="block text-xs font-semibold tracking-wide text-muted uppercase">
                {copy.benchmarkDistanceLabel}
              </span>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {copy.benchmarkDistances.map((item) => {
                  const active = data.recentRacePreset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChange({ recentRacePreset: item.id })}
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
