import type { SessionStep, SessionType } from "@/types/training";
import {
  SESSION_TYPE_ZONE_VARIANT,
  type ZoneStyleVariant,
} from "@/lib/i18n/training-ui";

interface IntensityBarProps {
  sessionType: SessionType;
  structure: SessionStep[];
  className?: string;
  showLabels?: boolean;
}

const ZONE_BAR_CLASS: Record<ZoneStyleVariant, string> = {
  easy: "bg-zone-easy-strong dark:bg-zone-easy",
  steady: "bg-zone-steady-strong dark:bg-zone-steady",
  tempo: "bg-zone-tempo-strong dark:bg-zone-tempo",
  hard: "bg-zone-hard-strong dark:bg-zone-hard",
  strength: "bg-zone-strength-strong dark:bg-zone-strength",
  mobility: "bg-zone-mobility-strong dark:bg-zone-mobility",
  rest: "bg-zone-rest-strong dark:bg-zone-rest",
};

function mapStepZoneToVariant(zone: SessionStep["zone"]): ZoneStyleVariant {
  if (zone === "easy" || zone === "recovery") return "easy";
  if (zone === "marathon") return "steady";
  if (zone === "threshold") return "tempo";
  if (zone === "interval" || zone === "repetition") return "hard";
  if (zone === "strength") return "strength";
  if (zone === "mobility") return "mobility";
  return "easy";
}

export function IntensityBar({
  sessionType,
  structure,
  className = "",
  showLabels = false,
}: IntensityBarProps) {
  const segments: Array<{
    key: string;
    weight: number;
    variant: ZoneStyleVariant;
    label: string;
  }> =
    structure.length > 0
      ? structure.map((step, index) => {
          const repeats = step.repeats && step.repeats > 1 ? step.repeats : 1;
          const weight =
            (step.distanceM ??
              (step.durationSec ? step.durationSec * 3 : 1000)) * repeats;
          return {
            key: `${step.label}-${index}`,
            weight: Math.max(100, weight),
            variant: mapStepZoneToVariant(step.zone),
            label: step.label,
          };
        })
      : [
          {
            key: "single-zone",
            weight: 100,
            variant: SESSION_TYPE_ZONE_VARIANT[sessionType],
            label: sessionType,
          },
        ];

  const totalWeight = segments.reduce((sum, seg) => sum + seg.weight, 0);

  return (
    <div className={`space-y-2 ${className}`}>
      <div
        role="img"
        aria-label={`Profil intensitas sesi: ${segments.map((s) => s.label).join(", ")}`}
        className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-surface-3 p-[1px]"
      >
        {segments.map((seg) => {
          const pct = Math.max(8, Math.round((seg.weight / totalWeight) * 100));
          return (
            <div
              key={seg.key}
              style={{ width: `${pct}%` }}
              className={`h-full rounded-full ${ZONE_BAR_CLASS[seg.variant]}`}
            />
          );
        })}
      </div>
      {showLabels && segments.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
          {segments.slice(0, 4).map((seg) => (
            <span
              key={`lbl-${seg.key}`}
              className="inline-flex items-center gap-1.5"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${ZONE_BAR_CLASS[seg.variant]}`}
              />
              <span>{seg.label}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
