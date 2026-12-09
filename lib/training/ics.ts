import { SESSION_TYPE_LABELS } from "@/lib/i18n/training-ui";
import type { DbSessionRow } from "@/lib/training/dashboard";
import { addDaysIso } from "@/lib/training/date";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function toCompactIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

/**
 * Generates an RFC 5545 compliant iCalendar (.ics) feed for all active Cadenza training sessions
 * so runners can import or view their schedule alongside Google Calendar / Apple Calendar.
 */
export function buildPlanIcsCalendar(options: {
  sessions: DbSessionRow[];
  calendarName?: string;
  generatedAtIso?: string;
}): string {
  const calendarName = options.calendarName ?? "Cadenza — Jadwal Lari";
  const dtStamp = (options.generatedAtIso ?? "2026-12-09T00:00:00Z")
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cadenza//Pelatih Lari Pribadi//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  const ordered = [...options.sessions]
    .filter((s) => s.type !== "rest" && s.status !== "skipped")
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const s of ordered) {
    const startCompact = toCompactIcsDate(s.date);
    const endCompact = toCompactIcsDate(addDaysIso(s.date, 1));
    const typeLabel = SESSION_TYPE_LABELS[s.type] ?? s.type;
    const distPart =
      s.plannedDistanceM && s.plannedDistanceM > 0
        ? ` · ${(s.plannedDistanceM / 1000).toFixed(1).replace(".", ",")} km`
        : s.plannedDurationS
          ? ` · ${Math.round(s.plannedDurationS / 60)} menit`
          : "";

    const summary = `[Cadenza] ${s.title}${distPart}`;
    const descParts = [
      `Tipe: ${typeLabel}`,
      s.purpose ? `Tujuan: ${s.purpose}` : null,
      s.targetRpe ? `Target Skala Usaha: ${s.targetRpe}/10` : null,
    ].filter((v): v is string => v !== null);

    lines.push(
      "BEGIN:VEVENT",
      `UID:cadenza-session-${s.id}@cadenza-run.vercel.app`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${startCompact}`,
      `DTEND;VALUE=DATE:${endCompact}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
      "STATUS:CONFIRMED",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
