import Link from "next/link";
import { Check, ArrowRightLeft, Minus } from "lucide-react";
import {
  formatIsoDateShortId,
  getShortDayLabelId,
  SESSION_STATUS_LABELS,
  SESSION_TYPE_LABELS,
} from "@/lib/i18n/training-ui";
import type { WeekStripDay } from "@/lib/training/dashboard";

interface WeekStripProps {
  days: WeekStripDay[];
}

export function WeekStrip({ days }: WeekStripProps) {
  return (
    <ul
      className="grid grid-cols-7 gap-0.5 sm:gap-1.5"
      aria-label="Ringkasan jadwal 7 hari"
    >
      {days.map((day) => {
        const dayName = getShortDayLabelId(day.dayOfWeek);
        const dateLabel = formatIsoDateShortId(day.date);
        const sessionLabel = day.sessionType
          ? SESSION_TYPE_LABELS[day.sessionType]
          : "Istirahat";
        const statusText =
          day.isToday && day.status !== "completed"
            ? "Hari ini"
            : day.status === "rest"
              ? "Istirahat"
              : day.status === "completed"
                ? SESSION_STATUS_LABELS.completed
                : day.status === "missed"
                  ? SESSION_STATUS_LABELS.skipped
                  : day.status === "moved"
                    ? SESSION_STATUS_LABELS.moved
                    : SESSION_STATUS_LABELS.scheduled;

        const ariaLabel = `${dayName} ${dateLabel}: ${sessionLabel} (${statusText})`;

        const circleClasses = day.isToday
          ? "border-accent bg-accent text-on-accent ring-2 ring-accent/25"
          : day.status === "completed"
            ? "border-zone-easy-strong/40 bg-zone-easy text-ink"
            : day.status === "missed"
              ? "border-border bg-surface-3 text-muted"
              : day.status === "rest"
                ? "border-border bg-surface-2 text-muted"
                : "border-border-strong/30 bg-surface-2 text-foreground";

        const content = (
          <div className="flex w-full flex-col items-center gap-1 py-1">
            <span
              className={`text-[10px] font-bold uppercase ${
                day.isToday ? "text-accent" : "text-muted"
              }`}
            >
              {dayName}
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold tabular-nums transition-transform sm:h-9 sm:w-9 ${circleClasses}`}
            >
              {day.status === "completed" ? (
                <Check
                  className="h-4 w-4"
                  strokeWidth={2.75}
                  aria-hidden="true"
                />
              ) : day.status === "moved" ? (
                <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
              ) : day.status === "rest" ? (
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                day.date.slice(8, 10).replace(/^0/, "")
              )}
            </span>
            <span
              className={`max-w-full text-center text-[8.5px] leading-tight font-semibold tracking-tighter sm:px-0.5 sm:text-[10px] sm:tracking-normal ${
                day.isToday
                  ? "text-accent"
                  : day.status === "completed"
                    ? "text-zone-easy-strong dark:text-zone-easy"
                    : "text-muted"
              }`}
            >
              {statusText}
            </span>
          </div>
        );

        return (
          <li key={day.date} className="min-w-0">
            {day.sessionId ? (
              <Link
                href={`/plan/${day.sessionId}`}
                aria-label={ariaLabel}
                aria-current={day.isToday ? "date" : undefined}
                className="flex min-h-[44px] flex-col items-center justify-center rounded-xl hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                {content}
              </Link>
            ) : (
              <div
                aria-label={ariaLabel}
                className="flex min-h-[44px] flex-col items-center justify-center rounded-xl"
              >
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
