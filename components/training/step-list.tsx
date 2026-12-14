import {
  formatDurationMinutesId,
  formatMetersAsKmId,
  formatPaceWindowId,
  type ZoneStyleVariant,
} from "@/lib/i18n/training-ui";
import type { SessionStep } from "@/types/training";

interface StepListProps {
  steps: SessionStep[];
}

const NODE_DOT_CLASS: Record<ZoneStyleVariant, string> = {
  easy: "bg-zone-easy-strong dark:bg-zone-easy",
  steady: "bg-zone-steady-strong dark:bg-zone-steady",
  tempo: "bg-zone-tempo-strong dark:bg-zone-tempo",
  hard: "bg-zone-hard-strong dark:bg-zone-hard",
  strength: "bg-zone-strength-strong dark:bg-zone-strength",
  mobility: "bg-zone-mobility-strong dark:bg-zone-mobility",
  rest: "bg-zone-rest-strong dark:bg-zone-rest",
};

function mapZone(zone: SessionStep["zone"]): ZoneStyleVariant {
  if (zone === "easy" || zone === "recovery") return "easy";
  if (zone === "marathon") return "steady";
  if (zone === "threshold") return "tempo";
  if (zone === "interval" || zone === "repetition") return "hard";
  if (zone === "strength") return "strength";
  if (zone === "mobility") return "mobility";
  return "easy";
}

export function StepList({ steps }: StepListProps) {
  if (steps.length === 0) {
    return null;
  }

  return (
    <ol className="relative space-y-3 pl-5" aria-label="Tahapan sesi latihan">
      <span
        aria-hidden="true"
        className="absolute top-2 bottom-2 left-[7px] w-[2px] bg-border"
      />
      {steps.map((step, idx) => {
        const variant = mapZone(step.zone);
        const volumeBadge =
          step.distanceM && step.distanceM > 0
            ? `${step.repeats && step.repeats > 1 ? `${step.repeats}× ` : ""}${formatMetersAsKmId(step.distanceM)}`
            : step.durationSec && step.durationSec > 0
              ? `${step.repeats && step.repeats > 1 ? `${step.repeats}× ` : ""}${formatDurationMinutesId(step.durationSec)}`
              : "";
        return (
          <li
            key={`${step.label}-${idx}`}
            className="relative rounded-xl border border-border bg-surface-2 p-3.5"
          >
            <span
              aria-hidden="true"
              className={`absolute top-4 -left-[18px] h-3 w-3 rounded-full ring-2 ring-background ${NODE_DOT_CLASS[variant]}`}
            />
            <div className="flex items-start justify-between gap-2.5">
              <p className="font-sans text-sm font-bold text-foreground">
                {step.label}
              </p>
              {volumeBadge ? (
                <span className="shrink-0 rounded-lg border border-border bg-surface px-2.5 py-0.5 font-mono text-xs font-bold text-foreground tabular-nums">
                  {volumeBadge}
                </span>
              ) : null}
            </div>

            {step.targetPaceLowS ||
            step.targetRpe ||
            (step.recoverySec && step.recoverySec > 0) ? (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-semibold text-muted tabular-nums">
                {step.targetPaceLowS ? (
                  <span className="rounded-md border border-border bg-surface px-2 py-0.5 text-foreground">
                    Pace{" "}
                    {formatPaceWindowId(
                      step.targetPaceLowS,
                      step.targetPaceHighS,
                    )}
                  </span>
                ) : null}
                {step.targetRpe ? (
                  <span className="rounded-md border border-border bg-surface px-2 py-0.5">
                    Skala Usaha {step.targetRpe}/10
                  </span>
                ) : null}
                {step.recoverySec && step.recoverySec > 0 ? (
                  <span className="rounded-md border border-border bg-surface px-2 py-0.5">
                    Pemulihan {step.recoverySec} detik
                  </span>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
