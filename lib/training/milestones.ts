import type { DbSessionRow } from "@/lib/training/dashboard";
import { formatTimestampDateInTimezone } from "@/lib/training/date";
import { formatTimeHmsId } from "@/lib/training/progress";
import type {
  PersonalRecordItem,
  RaceActivityWithRaw,
  RaceReportSummary,
} from "@/lib/training/progress-v5";

export type MilestoneCategory =
  | "first_run"
  | "first_5k"
  | "first_10k"
  | "first_21k"
  | "first_42k"
  | "first_trail"
  | "longest_run"
  | "pb_5k"
  | "pb_10k"
  | "pb_21k"
  | "consistency"
  | "custom";

export interface PersonalMilestoneDbOverride {
  id: string;
  milestoneKey: string;
  category: MilestoneCategory;
  title: string;
  description: string | null;
  achievedDate: string;
  sourceActivityId: string | null;
  sourceType: "watch" | "manual";
  isHidden: boolean;
}

export interface MilestoneTimelineItem {
  milestoneKey: string;
  category: MilestoneCategory;
  title: string;
  description: string | null;
  achievedDate: string;
  metricSummary: string | null;
  sourceActivityId: string | null;
  sourceType: "watch" | "manual";
  sourceLabel: string;
  isManual: boolean;
  isCorrected: boolean;
  isHidden: boolean;
}

const MIN_VALID_PACE_SEC_KM = 150; // Reject impossible < 2:30/km GPS spikes

function resolveSourceType(provider: string): "watch" | "manual" {
  return provider === "manual" ? "manual" : "watch";
}

function resolveSourceLabel(sourceType: "watch" | "manual"): string {
  return sourceType === "watch" ? "Dari Jam Tangan" : "Catat Manual";
}

/**
 * Deduplicates synced watch vs manual activities recorded on the same local date
 * with similar distance, preferring watch provenance to prevent duplicate milestones.
 */
function deduplicateMilestoneActivities(
  activities: RaceActivityWithRaw[],
  timezone: string,
): RaceActivityWithRaw[] {
  const sorted = [...activities].sort((a, b) => {
    const cmp = a.startedAt.localeCompare(b.startedAt);
    if (cmp !== 0) return cmp;
    if (a.provider !== "manual" && b.provider === "manual") return -1;
    if (a.provider === "manual" && b.provider !== "manual") return 1;
    return 0;
  });

  const kept: RaceActivityWithRaw[] = [];
  for (const act of sorted) {
    if (act.distanceM < 300 || act.movingTimeS < 60) continue;
    if (act.telemetrySummary?.hasImpossiblePaceSpike) continue;
    const pace = act.movingTimeS / (act.distanceM / 1000);
    if (pace < MIN_VALID_PACE_SEC_KM) continue;

    const actDate = formatTimestampDateInTimezone(act.startedAt, timezone);
    const duplicateIdx = kept.findIndex((prev) => {
      const prevDate = formatTimestampDateInTimezone(prev.startedAt, timezone);
      if (prevDate !== actDate) return false;
      const maxD = Math.max(prev.distanceM, act.distanceM);
      return (
        maxD > 0 && Math.abs(prev.distanceM - act.distanceM) / maxD <= 0.08
      );
    });

    if (duplicateIdx >= 0) {
      const prev = kept[duplicateIdx]!;
      if (prev.provider === "manual" && act.provider !== "manual") {
        kept[duplicateIdx] = act;
      }
      continue;
    }

    kept.push(act);
  }

  return kept;
}

/**
 * FR-65: Builds the chronological personal running milestones timeline from verified
 * activity records, FR-44 Personal Records, and user overrides/manual entries.
 * Never introduces XP, levels, leaderboards, or pressure-based daily streaks.
 */
export function buildPersonalMilestonesTimeline(options: {
  activities: RaceActivityWithRaw[];
  sessions: DbSessionRow[];
  raceReports: RaceReportSummary[];
  personalRecords: PersonalRecordItem[];
  overrides: PersonalMilestoneDbOverride[];
  timezone?: string;
}): {
  visible: MilestoneTimelineItem[];
  hidden: MilestoneTimelineItem[];
} {
  const tz = options.timezone ?? "Asia/Jakarta";
  const deduped = deduplicateMilestoneActivities(options.activities, tz);
  const overrideMap = new Map(
    options.overrides.map((ov) => [ov.milestoneKey, ov]),
  );

  const inferred: MilestoneTimelineItem[] = [];

  const registerInferred = (item: {
    milestoneKey: string;
    category: MilestoneCategory;
    defaultTitle: string;
    defaultDescription: string | null;
    defaultDate: string;
    metricSummary: string | null;
    defaultActivityId: string | null;
    defaultSourceType: "watch" | "manual";
  }) => {
    const ov = overrideMap.get(item.milestoneKey);
    const sourceType = ov?.sourceType ?? item.defaultSourceType;
    const isCorrected = Boolean(
      ov &&
      (ov.title !== item.defaultTitle ||
        ov.achievedDate !== item.defaultDate ||
        (ov.description ?? null) !== item.defaultDescription),
    );
    inferred.push({
      milestoneKey: item.milestoneKey,
      category: item.category,
      title: ov?.title ?? item.defaultTitle,
      description: ov ? ov.description : item.defaultDescription,
      achievedDate: ov?.achievedDate ?? item.defaultDate,
      metricSummary: item.metricSummary,
      sourceActivityId: ov?.sourceActivityId ?? item.defaultActivityId,
      sourceType,
      sourceLabel: resolveSourceLabel(sourceType),
      isManual: false,
      isCorrected,
      isHidden: ov?.isHidden ?? false,
    });
  };

  if (deduped.length > 0) {
    const first = deduped[0]!;
    const firstKm = (first.distanceM / 1000).toFixed(1).replace(".", ",");
    registerInferred({
      milestoneKey: "auto:first_run",
      category: "first_run",
      defaultTitle: "Lari Pertama Tercatat",
      defaultDescription: `Aktivitas lari pertama yang tercatat di Cadenza (${firstKm} km).`,
      defaultDate: formatTimestampDateInTimezone(first.startedAt, tz),
      metricSummary: `${firstKm} km · ${formatTimeHmsId(first.movingTimeS)}`,
      defaultActivityId: first.id,
      defaultSourceType: resolveSourceType(first.provider),
    });
  }

  const distanceMilestones: Array<{
    key: string;
    category: MilestoneCategory;
    minMeters: number;
    title: string;
  }> = [
    {
      key: "auto:first_5k",
      category: "first_5k",
      minMeters: 4_900,
      title: "Pertama Kali Menyelesaikan 5K",
    },
    {
      key: "auto:first_10k",
      category: "first_10k",
      minMeters: 9_800,
      title: "Pertama Kali Menyelesaikan 10K",
    },
    {
      key: "auto:first_21k",
      category: "first_21k",
      minMeters: 20_800,
      title: "Half Marathon Pertama",
    },
    {
      key: "auto:first_42k",
      category: "first_42k",
      minMeters: 41_800,
      title: "Marathon Pertama",
    },
  ];

  for (const dm of distanceMilestones) {
    const match = deduped.find((act) => act.distanceM >= dm.minMeters);
    if (!match) continue;
    const kmStr = (match.distanceM / 1000).toFixed(1).replace(".", ",");
    registerInferred({
      milestoneKey: dm.key,
      category: dm.category,
      defaultTitle: dm.title,
      defaultDescription: `Menempuh jarak ${kmStr} km dalam ${formatTimeHmsId(match.movingTimeS)}.`,
      defaultDate: formatTimestampDateInTimezone(match.startedAt, tz),
      metricSummary: `${kmStr} km · ${formatTimeHmsId(match.movingTimeS)}`,
      defaultActivityId: match.id,
      defaultSourceType: resolveSourceType(match.provider),
    });
  }

  // First Trail milestone (when terrain is explicitly tagged "trail")
  const trailReports = [...options.raceReports]
    .filter((r) => r.surface === "trail")
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const firstTrailAct = deduped.find((act) => act.surface === "trail");
  if (trailReports.length > 0 || firstTrailAct) {
    const trailDate =
      trailReports[0]?.dateIso ??
      formatTimestampDateInTimezone(firstTrailAct!.startedAt, tz);
    const trailKm = trailReports[0]
      ? trailReports[0].distanceLabel
      : `${(firstTrailAct!.distanceM / 1000).toFixed(1).replace(".", ",")} km`;
    const trailTime = trailReports[0]
      ? trailReports[0].officialTimeLabel
      : formatTimeHmsId(firstTrailAct!.movingTimeS);
    const trailActivityId =
      trailReports[0]?.activityId &&
      trailReports[0].activityId !== "snapshot-race-latest"
        ? trailReports[0].activityId
        : (firstTrailAct?.id ?? null);
    const trailProvider =
      trailReports[0]?.provider ?? firstTrailAct?.provider ?? "manual";

    registerInferred({
      milestoneKey: "auto:first_trail",
      category: "first_trail",
      defaultTitle: "Lari Trail Pertama",
      defaultDescription:
        trailReports[0]?.raceName ??
        "Aktivitas lintas alam pertama yang tercatat.",
      defaultDate: trailDate,
      metricSummary: `${trailKm} · ${trailTime}`,
      defaultActivityId: trailActivityId,
      defaultSourceType: resolveSourceType(trailProvider),
    });
  }

  // Longest verified distance
  if (deduped.length > 0) {
    const longest = deduped.reduce((best, act) =>
      act.distanceM > best.distanceM ? act : best,
    );
    const kmStr = (longest.distanceM / 1000).toFixed(2).replace(".", ",");
    registerInferred({
      milestoneKey: "auto:longest_run",
      category: "longest_run",
      defaultTitle: "Rekor Jarak Terjauh",
      defaultDescription: `Lari terjauh yang terverifikasi hingga saat ini (${kmStr} km).`,
      defaultDate: formatTimestampDateInTimezone(longest.startedAt, tz),
      metricSummary: `${kmStr} km · ${formatTimeHmsId(longest.movingTimeS)}`,
      defaultActivityId: longest.id,
      defaultSourceType: resolveSourceType(longest.provider),
    });
  }

  // Personal Records 5K / 10K / 21K derived from FR-44 computePersonalRecords()
  for (const pr of options.personalRecords) {
    if (pr.bestTimeS === null || !pr.achievedDateIso) continue;
    const keyMap: Record<PersonalRecordItem["distanceKey"], string> = {
      "5K": "auto:pb_5k",
      "10K": "auto:pb_10k",
      "21K": "auto:pb_21k",
    };
    const catMap: Record<PersonalRecordItem["distanceKey"], MilestoneCategory> =
      {
        "5K": "pb_5k",
        "10K": "pb_10k",
        "21K": "pb_21k",
      };
    // Find matching source activity near achievedDateIso
    const matchedAct =
      deduped.find(
        (act) =>
          formatTimestampDateInTimezone(act.startedAt, tz) ===
            pr.achievedDateIso && act.distanceM >= pr.targetMeters * 0.98,
      ) ?? null;

    registerInferred({
      milestoneKey: keyMap[pr.distanceKey],
      category: catMap[pr.distanceKey],
      defaultTitle: `Rekor Pribadi ${pr.distanceKey}`,
      defaultDescription: `${pr.sourceLabel ?? "Catatan waktu terbaik"} (${pr.paceLabel}).`,
      defaultDate: pr.achievedDateIso,
      metricSummary: `${pr.bestTimeLabel} · ${pr.paceLabel}`,
      defaultActivityId: matchedAct?.id ?? null,
      defaultSourceType: resolveSourceType(pr.provider ?? "manual"),
    });
  }

  // Append user-created custom milestones (not colliding with inferred auto keys)
  const inferredKeys = new Set(inferred.map((m) => m.milestoneKey));
  const manualItems: MilestoneTimelineItem[] = options.overrides
    .filter((ov) => !inferredKeys.has(ov.milestoneKey))
    .map((ov) => ({
      milestoneKey: ov.milestoneKey,
      category: ov.category,
      title: ov.title,
      description: ov.description,
      achievedDate: ov.achievedDate,
      metricSummary: null,
      sourceActivityId: ov.sourceActivityId,
      sourceType: ov.sourceType,
      sourceLabel: "Catat Manual",
      isManual: true,
      isCorrected: false,
      isHidden: ov.isHidden,
    }));

  const all = [...inferred, ...manualItems].sort((a, b) =>
    b.achievedDate.localeCompare(a.achievedDate),
  );

  return {
    visible: all.filter((m) => !m.isHidden),
    hidden: all.filter((m) => m.isHidden),
  };
}
