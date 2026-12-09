import { ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import type { OnboardingPayload } from "@/lib/training/onboarding-schema";
import { RangeSliderField } from "./onboarding-fields";

interface StepScheduleProps {
  data: OnboardingPayload;
  onChange: (patch: Partial<OnboardingPayload>) => void;
}

export function StepSchedule({ data, onChange }: StepScheduleProps) {
  const copy = ONBOARDING_COPY.schedule;

  const toggleDay = (dow: number) => {
    const exists = data.daysAvailable.includes(dow);
    let nextDays: number[];
    if (exists) {
      if (data.daysAvailable.length <= 2) return;
      nextDays = data.daysAvailable.filter((d) => d !== dow);
    } else {
      if (data.daysAvailable.length >= 6) return;
      nextDays = [...data.daysAvailable, dow].sort((a, b) => a - b);
    }

    const nextLongRunDay = nextDays.includes(data.longRunDay)
      ? data.longRunDay
      : nextDays[nextDays.length - 1];
    const nextRunsPerWeek = Math.min(data.runsPerWeek, nextDays.length);

    onChange({
      daysAvailable: nextDays,
      longRunDay: nextLongRunDay,
      runsPerWeek: Math.max(2, nextRunsPerWeek),
    });
  };

  return (
    <div className="space-y-5">
      <section aria-labelledby="days-available-heading" className="space-y-3">
        <div>
          <h2
            id="days-available-heading"
            className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
          >
            {copy.daysTitle}
          </h2>
          <p className="mt-1 text-xs text-muted">{copy.daysHint}</p>
        </div>

        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {copy.daysOrder.map((day) => {
            const active = data.daysAvailable.includes(day.dow);
            return (
              <button
                key={day.dow}
                type="button"
                aria-pressed={active}
                aria-label={day.full}
                onClick={() => toggleDay(day.dow)}
                className={`flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-2xl border px-2 py-2 transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                  active
                    ? "border-primary bg-primary text-on-primary shadow-sm"
                    : "border-border bg-surface text-muted hover:bg-surface-2"
                }`}
              >
                <span className="font-mono text-xs font-bold uppercase">
                  {day.short}
                </span>
                <span className="mt-1 font-sans text-[11px] font-medium">
                  {active ? "Bisa" : "Libur"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="long-run-day-heading" className="space-y-3">
        <div>
          <h2
            id="long-run-day-heading"
            className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
          >
            {copy.longRunTitle}
          </h2>
          <p className="mt-1 text-xs text-muted">{copy.longRunHint}</p>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {copy.daysOrder
            .filter((day) => data.daysAvailable.includes(day.dow))
            .map((day) => {
              const isLongRun = data.longRunDay === day.dow;
              return (
                <button
                  key={day.dow}
                  type="button"
                  aria-pressed={isLongRun}
                  onClick={() => onChange({ longRunDay: day.dow })}
                  className={`min-h-[48px] cursor-pointer rounded-xl border px-3 py-2 font-sans text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                    isLongRun
                      ? "border-secondary bg-secondary text-on-secondary shadow-sm"
                      : "border-border bg-surface text-foreground hover:bg-surface-2"
                  }`}
                >
                  {day.full}
                </button>
              );
            })}
        </div>
      </section>

      <section aria-labelledby="max-duration-heading" className="space-y-3">
        <h2
          id="max-duration-heading"
          className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
        >
          {copy.maxDurationTitle}
        </h2>
        <RangeSliderField
          id="weekday-max-minutes"
          label={copy.maxDurationLabel}
          value={data.weekdayMaxMinutes}
          min={30}
          max={120}
          step={5}
          unitLabel="menit"
          valueText={`${data.weekdayMaxMinutes} menit`}
          hint={copy.longRunDurationNote}
          onChange={(val) => onChange({ weekdayMaxMinutes: val })}
        />
      </section>
    </div>
  );
}
