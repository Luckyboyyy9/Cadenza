import { Flame, Gauge, Zap } from "lucide-react";
import { ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import type { OnboardingPayload } from "@/lib/training/onboarding-schema";
import {
  DurationInputs,
  RangeSliderField,
  SelectableCard,
} from "./onboarding-fields";

interface StepFitnessProps {
  data: OnboardingPayload;
  onChange: (patch: Partial<OnboardingPayload>) => void;
}

export function StepFitness({ data, onChange }: StepFitnessProps) {
  const copy = ONBOARDING_COPY.fitness;
  const goalCopy = ONBOARDING_COPY.goal;

  const getPresetIcon = (id: "beginner" | "intermediate" | "advanced") => {
    if (id === "beginner") return <Gauge className="h-4 w-4" />;
    if (id === "intermediate") return <Zap className="h-4 w-4" />;
    return <Flame className="h-4 w-4" />;
  };

  return (
    <div className="space-y-5">
      <section aria-labelledby="fitness-preset-heading" className="space-y-2.5">
        <h2
          id="fitness-preset-heading"
          className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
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

      <section aria-labelledby="benchmark-heading" className="space-y-3">
        <h2
          id="benchmark-heading"
          className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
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
              <span className="block font-sans text-xs font-semibold tracking-wider text-muted uppercase">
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
                      className={`min-h-[44px] cursor-pointer rounded-xl border font-mono text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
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
              <span className="mb-2 block font-sans text-xs font-semibold tracking-wider text-muted uppercase">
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
