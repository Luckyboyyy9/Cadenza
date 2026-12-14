"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useSheetPortalContainer } from "@/components/ui/sheet";

export interface DatePickerProps {
  id?: string;
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (date: string) => void;
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  ariaDescribedBy?: string;
  className?: string;
}

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DAY_NAMES_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

const DAY_NAMES_FULL_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function parseIsoParts(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDisplayDateId(iso: string): string {
  const dt = parseIsoParts(iso);
  if (!dt) return iso;
  return `${DAY_NAMES_FULL_ID[dt.getDay()]}, ${dt.getDate()} ${MONTH_NAMES_ID[dt.getMonth()]} ${dt.getFullYear()}`;
}

/**
 * KORA-inspired accessible calendar popover DatePicker (Indonesian locale).
 */
export function DatePicker({
  id,
  label,
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = "Pilih tanggal...",
  ariaDescribedBy,
  className = "",
}: DatePickerProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const initialDate =
    parseIsoParts(value) ?? parseIsoParts(minDate ?? "") ?? new Date();
  const [viewYear, setViewYear] = React.useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = React.useState(initialDate.getMonth());
  const [popoverCoords, setPopoverCoords] = React.useState<{
    top: number;
    left: number;
    width: number;
    isAbsolute: boolean;
  } | null>(null);

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const sheetPortalHost = useSheetPortalContainer();

  const updatePosition = React.useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 288), window.innerWidth - 24);
    const viewportLeft = Math.max(
      12,
      Math.min(rect.left, window.innerWidth - width - 12),
    );
    const openUp = rect.bottom + 360 > window.innerHeight && rect.top > 360;
    const viewportTop = openUp
      ? Math.max(12, rect.top - 352)
      : Math.min(rect.bottom + 6, window.innerHeight - 350);

    if (sheetPortalHost) {
      const hostRect = sheetPortalHost.getBoundingClientRect();
      setPopoverCoords({
        top: viewportTop - hostRect.top,
        left: viewportLeft - hostRect.left,
        width,
        isAbsolute: true,
      });
    } else {
      setPopoverCoords({
        top: viewportTop,
        left: viewportLeft,
        width,
        isAbsolute: false,
      });
    }
  }, [sheetPortalHost]);

  React.useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const onResize = () => updatePosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [isOpen, updatePosition]);

  function openCalendar() {
    const dt =
      parseIsoParts(value) ?? parseIsoParts(minDate ?? "") ?? new Date();
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
    updatePosition();
    setIsOpen(true);
  }

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  const firstDayDow = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: Array<{ day: number; iso: string; disabled: boolean } | null> =
    [];

  for (let i = 0; i < firstDayDow; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const iso = toIsoDate(new Date(viewYear, viewMonth, d));
    const disabled =
      (minDate !== undefined && iso < minDate) ||
      (maxDate !== undefined && iso > maxDate);
    cells.push({ day: d, iso, disabled });
  }

  const portalTarget =
    sheetPortalHost ?? (typeof document !== "undefined" ? document.body : null);

  const popoverNode =
    isOpen && popoverCoords && portalTarget
      ? createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Pilih tanggal"
            data-vaul-no-drag=""
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: popoverCoords.isAbsolute ? "absolute" : "fixed",
              top: popoverCoords.top,
              left: popoverCoords.left,
              width: popoverCoords.width,
              zIndex: 1200,
            }}
            className="pointer-events-auto rounded-2xl border border-border-strong/30 bg-surface p-3.5 shadow-[var(--shadow-elevated)] backdrop-blur-xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => shiftMonth(-1)}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <span className="font-sans text-sm font-bold text-foreground">
                {MONTH_NAMES_ID[viewMonth]} {viewYear}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Bulan berikutnya"
                  onClick={() => shiftMonth(1)}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface-2 text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Tutup kalender"
                  onClick={() => setIsOpen(false)}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-1 text-center font-mono text-[10px] font-bold text-muted uppercase">
              {DAY_NAMES_ID.map((dName) => (
                <span key={dName}>{dName}</span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell, idx) =>
                cell ? (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={cell.disabled}
                    onClick={() => {
                      onChange(cell.iso);
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`flex h-9 cursor-pointer items-center justify-center rounded-xl font-mono text-xs font-semibold tabular-nums transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 ${
                      value === cell.iso
                        ? "bg-primary font-bold text-on-primary"
                        : "text-foreground hover:bg-surface-2"
                    }`}
                  >
                    {cell.day}
                  </button>
                ) : (
                  <span key={`empty-${idx}`} />
                ),
              )}
            </div>
          </div>,
          portalTarget,
        )
      : null;

  return (
    <div className={className}>
      {label ? (
        <label
          htmlFor={id}
          className="mb-1.5 block font-sans text-sm font-semibold text-foreground"
        >
          {label}
        </label>
      ) : null}

      <button
        id={id}
        ref={triggerRef}
        type="button"
        aria-describedby={ariaDescribedBy}
        aria-expanded={isOpen}
        onClick={() => (isOpen ? setIsOpen(false) : openCalendar())}
        className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-strong/25 bg-surface-2 px-3.5 py-2.5 text-left font-mono text-sm font-semibold text-foreground shadow-xs hover:border-border-strong/50 hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Calendar
            className="h-4 w-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span className="truncate">
            {value ? formatDisplayDateId(value) : placeholder}
          </span>
        </span>
      </button>

      {popoverNode}
    </div>
  );
}
