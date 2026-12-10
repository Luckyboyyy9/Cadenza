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
        return (
          <li
            key={`${step.label}-${idx}`}
            className="relative rounded-xl border border-border bg-surface-2 p-3"
          >
            <span
              aria-hidden="true"
              className={`absolute top-4 -left-[18px] h-3 w-3 rounded-full ring-2 ring-background ${NODE_DOT_CLASS[variant]}`}
            />
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-sans text-sm font-bold text-foreground">
                {step.label}
              </p>
              <span className="font-mono text-xs font-semibold text-muted tabular-nums">
                {step.repeats && step.repeats > 1 ? `${step.repeats}× ` : ""}
                {step.distanceM && step.distanceM > 0
                  ? formatMetersAsKmId(step.distanceM)
                  : step.durationSec && step.durationSec > 0
                    ? formatDurationMinutesId(step.durationSec)
                    : ""}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted tabular-nums">
              {step.targetPaceLowS ? (
                <span>
                  Pace{" "}
                  {formatPaceWindowId(
                    step.targetPaceLowS,
                    step.targetPaceHighS,
                  )}
                </span>
              ) : null}
              {step.targetRpe ? <span>Usaha {step.targetRpe}/10</span> : null}
              {step.recoverySec && step.recoverySec > 0 ? (
                <span>Pemulihan {step.recoverySec} detik</span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
