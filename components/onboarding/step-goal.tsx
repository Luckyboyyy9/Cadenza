import { Calendar, Flag, Timer } from "lucide-react";
import { ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import type { OnboardingPayload } from "@/lib/training/onboarding-schema";
import {
  DurationInputs,
  RangeSliderField,
  SelectableCard,
} from "./onboarding-fields";

interface StepGoalProps {
  data: OnboardingPayload;
  minRaceDateIso: string;
  onChange: (patch: Partial<OnboardingPayload>) => void;
}

const BLOCK_WEEK_OPTIONS = [8, 10, 12, 16] as const;

export function StepGoal({ data, minRaceDateIso, onChange }: StepGoalProps) {
  const copy = ONBOARDING_COPY.goal;

  return (
    <div className="space-y-5">
      <section aria-labelledby="goal-distance-heading" className="space-y-3">
        <h2
          id="goal-distance-heading"
          className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
        >
          {copy.distanceTitle}
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {copy.presets.map((preset) => {
            const isSelected = data.distancePreset === preset.id;
            return (
              <SelectableCard
                key={preset.id}
                selected={isSelected}
                title={preset.label}
                description={preset.hint}
                icon={<Flag className="h-4 w-4" />}
                onSelect={() => onChange({ distancePreset: preset.id })}
                className={
                  preset.id === "custom" ? "col-span-2 sm:col-span-1" : ""
                }
              />
            );
          })}
        </div>

        {data.distancePreset === "custom" ? (
          <RangeSliderField
            id="custom-distance-km"
            label={copy.customKmLabel}
            value={data.customDistanceKm}
            min={3}
            max={60}
            step={1}
            unitLabel="km"
            valueText={`${data.customDistanceKm} kilometer`}
            onChange={(val) => onChange({ customDistanceKm: val })}
          />
        ) : null}
      </section>

      <section aria-labelledby="goal-date-heading" className="space-y-3">
        <h2
          id="goal-date-heading"
          className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
        >
          {copy.dateSectionTitle}
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SelectableCard
            selected={data.hasRaceDate}
            title={copy.dateModes.dated}
            icon={<Calendar className="h-4 w-4" />}
            onSelect={() =>
              onChange({
                hasRaceDate: true,
                raceDate: data.raceDate || minRaceDateIso,
              })
            }
          />
          <SelectableCard
            selected={!data.hasRaceDate}
            title={copy.dateModes.block}
            icon={<Timer className="h-4 w-4" />}
            onSelect={() => onChange({ hasRaceDate: false })}
          />
        </div>

        {data.hasRaceDate ? (
          <div className="rounded-2xl border border-border bg-surface p-4">
            <label
              htmlFor="race-date-input"
              className="block font-sans text-sm font-semibold text-foreground"
            >
              {copy.raceDateLabel}
            </label>
            <p id="race-date-hint" className="mt-1 text-xs text-muted">
              {copy.raceDateHint}
            </p>
            <input
              id="race-date-input"
              type="date"
              min={minRaceDateIso}
              value={data.raceDate ?? minRaceDateIso}
              aria-describedby="race-date-hint"
              onChange={(e) => onChange({ raceDate: e.target.value })}
              className="mt-3 min-h-[48px] w-full rounded-xl border border-border bg-surface-2 px-3.5 py-2.5 font-mono text-base font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-surface p-4">
            <span className="block font-sans text-sm font-semibold text-foreground">
              {copy.blockWeeksLabel}
            </span>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {BLOCK_WEEK_OPTIONS.map((weeks) => {
                const active = data.blockWeeks === weeks;
                return (
                  <button
                    key={weeks}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange({ blockWeeks: weeks })}
                    className={`min-h-[48px] cursor-pointer rounded-xl border font-mono text-sm font-bold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                      active
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                    }`}
                  >
                    {weeks} mg
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <label
              htmlFor="has-target-time"
              className="font-sans text-sm font-semibold text-foreground"
            >
              {copy.targetTimeToggle}
            </label>
            <p className="mt-1 text-xs text-muted">{copy.targetTimeHint}</p>
          </div>
          <input
            id="has-target-time"
            type="checkbox"
            checked={data.hasTargetTime}
            onChange={(e) =>
              onChange({
                hasTargetTime: e.target.checked,
                targetTimeS: e.target.checked
                  ? (data.targetTimeS ?? 3_600)
                  : undefined,
              })
            }
            className="mt-1 h-6 w-6 shrink-0 cursor-pointer accent-primary"
          />
        </div>

        {data.hasTargetTime ? (
          <div className="mt-4 border-t border-border pt-4">
            <DurationInputs
              idPrefix="target-time"
              totalSeconds={data.targetTimeS ?? 3_600}
              onChange={(secs) =>
                onChange({ targetTimeS: Math.max(180, secs) })
              }
              labels={{
                hours: copy.hoursLabel,
                minutes: copy.minutesLabel,
                seconds: copy.secondsLabel,
              }}
            />
          </div>
        ) : null}
      </section>
    </div>
  );
}
