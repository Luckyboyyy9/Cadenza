import type { RaceReportSummary } from "@/lib/training/progress-v5";

export type RaceCardThemeVariant =
  "fajar_gelap" | "fajar_terang" | "aksen_lintasan";

export interface RaceCardPrivacyOptions {
  themeVariant: RaceCardThemeVariant;
  showEventName: boolean;
  showDate: boolean;
  showPace: boolean;
  showPersonalBest: boolean;
  showElevation: boolean;
}

export const DEFAULT_RACE_CARD_PRIVACY: RaceCardPrivacyOptions = {
  themeVariant: "fajar_gelap",
  showEventName: true,
  showDate: true,
  showPace: true,
  showPersonalBest: true,
  showElevation: false,
};

export const RACE_CARD_WIDTH_PX = 1080;
export const RACE_CARD_HEIGHT_PX = 1920;

export interface ShareableRaceCardModel {
  aspectRatio: "9:16";
  widthPx: 1080;
  heightPx: 1920;
  themeVariant: RaceCardThemeVariant;
  surfaceLabel: "Road (Jalan Raya)" | "Trail (Lintas Alam)";
  categoryLabel: string;
  eventTitle: string;
  dateLabel: string | null;
  distanceKmLabel: string;
  finishTimeLabel: string;
  averagePaceLabel: string | null;
  elevationLabel: string | null;
  isPersonalBest: boolean;
  privacySummary: string;
  filename: string;
}

const MONTHS_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

function formatRaceDateLabel(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const monthLabel = MONTHS_SHORT_ID[(m ?? 1) - 1] ?? "";
  return `${d} ${monthLabel} ${y}`;
}

function sanitizeSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "lomba"
  );
}

/**
 * Pure privacy-safe race card view model builder (FR-67 / FR-33).
 * Structurally excludes GPS coordinates, route maps, heart-rate streams,
 * sleep/HRV metrics, account email, internal IDs, and personal notes.
 */
export function buildShareableRaceCardModel(
  race: RaceReportSummary,
  options: RaceCardPrivacyOptions = DEFAULT_RACE_CARD_PRIVACY,
): ShareableRaceCardModel {
  const distanceKm = Math.round((race.distanceM / 1000) * 10) / 10;
  const distanceKmLabel = `${distanceKm.toFixed(distanceKm % 1 === 0 ? 0 : 1).replace(".", ",")} km`;

  const eventTitle = options.showEventName
    ? race.raceName?.trim() || `Lomba ${race.distanceLabel}`
    : `Lomba ${race.distanceLabel}`;

  const dateLabel =
    options.showDate && race.dateIso ? formatRaceDateLabel(race.dateIso) : null;

  const averagePaceLabel =
    options.showPace &&
    race.paceLabel &&
    race.paceLabel.trim() !== "—" &&
    race.paceLabel.trim().length > 0
      ? race.paceLabel.trim()
      : null;

  const elevationLabel =
    options.showElevation &&
    race.elevationM !== null &&
    Number.isFinite(race.elevationM) &&
    race.elevationM > 0
      ? `+${Math.round(race.elevationM)} m`
      : null;

  const slugBase = sanitizeSlug(
    options.showEventName && race.raceName ? race.raceName : race.distanceLabel,
  );
  const filename = `cadenza-race-card-${slugBase}-9x16.png`;

  return {
    aspectRatio: "9:16",
    widthPx: RACE_CARD_WIDTH_PX,
    heightPx: RACE_CARD_HEIGHT_PX,
    themeVariant: options.themeVariant,
    surfaceLabel:
      race.surface === "trail" ? "Trail (Lintas Alam)" : "Road (Jalan Raya)",
    categoryLabel: race.distanceLabel,
    eventTitle,
    dateLabel,
    distanceKmLabel,
    finishTimeLabel: race.officialTimeLabel,
    averagePaceLabel,
    elevationLabel,
    isPersonalBest: options.showPersonalBest && race.isPersonalBest,
    privacySummary: "Tanpa GPS, peta rute, Heart Rate, maupun catatan pribadi",
    filename,
  };
}
