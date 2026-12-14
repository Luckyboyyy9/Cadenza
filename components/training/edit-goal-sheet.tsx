"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Flag,
  Loader2,
  Mountain,
  Pencil,
  Route,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import {
  DurationInputs,
  RangeSliderField,
  SelectableCard,
} from "@/components/onboarding/onboarding-fields";
import { Button } from "@/components/ui/button";
import {
  CustomDropdown,
  type DropdownOption,
} from "@/components/ui/custom-dropdown";
import { DatePicker } from "@/components/ui/date-picker";
import { Sheet } from "@/components/ui/sheet";
import { addDaysIso, computeTrainingBlockEndDate } from "@/lib/training/date";
import {
  findIndonesianEventById,
  findIndonesianEventByName,
  getIndonesianEventsBySurface,
  resolveIndonesianEventRaceDate,
} from "@/lib/training/indonesia-events";
import type { RaceSurface } from "@/types/training";

export interface EditGoalSheetMeta {
  distanceM: number;
  raceDate: string | null;
  targetTimeS: number | null;
  surface: RaceSurface;
  eventName: string | null;
  elevationGainM: number | null;
  maxAltitudeM: number | null;
  planStartDate?: string | null;
  totalWeeks: number;
  secondaryRaceCount: number;
}

interface EditGoalSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  todayIso: string;
  goalMeta: EditGoalSheetMeta;
  initialRaceMode?: boolean;
}

const DISTANCE_PRESETS = [
  { key: "5k", label: "5K", subtitle: "Cepat & seru", distanceM: 5_000 },
  { key: "10k", label: "10K", subtitle: "Fondasi solid", distanceM: 10_000 },
  {
    key: "21k",
    label: "21K",
    subtitle: "Half Marathon",
    distanceM: 21_097,
  },
  {
    key: "42k",
    label: "42K",
    subtitle: "Full Marathon",
    distanceM: 42_195,
  },
  {
    key: "custom",
    label: "Custom",
    subtitle: "3–170 km / Ultra",
    distanceM: null,
  },
] as const;

const BLOCK_WEEK_OPTIONS = [8, 10, 12, 16] as const;

function detectPresetKey(
  distanceM: number,
): (typeof DISTANCE_PRESETS)[number]["key"] {
  const km = distanceM / 1000;
  if (Math.abs(km - 5) < 0.05) return "5k";
  if (Math.abs(km - 10) < 0.05) return "10k";
  if (Math.abs(km - 21.1) < 0.25) return "21k";
  if (Math.abs(km - 42.2) < 0.35) return "42k";
  return "custom";
}

function formatDateId(dateIso: string): string {
  const parsed = Date.parse(`${dateIso}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return dateIso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(parsed));
}

export function EditGoalSheet({
  open,
  onOpenChange,
  todayIso,
  goalMeta,
  initialRaceMode = false,
}: EditGoalSheetProps) {
  const [saving, setSaving] = React.useState(false);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next);
      }}
      title="Edit Target & Versi Lomba"
    >
      {open ? (
        <EditGoalSheetForm
          key={`${goalMeta.distanceM}-${goalMeta.raceDate ?? "block"}-${goalMeta.surface}-${goalMeta.eventName ?? ""}-${initialRaceMode ? "race" : "keep"}`}
          onClose={() => onOpenChange(false)}
          todayIso={todayIso}
          goalMeta={goalMeta}
          initialRaceMode={initialRaceMode}
          saving={saving}
          setSaving={setSaving}
        />
      ) : null}
    </Sheet>
  );
}

function EditGoalSheetForm({
  onClose,
  todayIso,
  goalMeta,
  initialRaceMode,
  saving,
  setSaving,
}: {
  onClose: () => void;
  todayIso: string;
  goalMeta: EditGoalSheetMeta;
  initialRaceMode: boolean;
  saving: boolean;
  setSaving: (v: boolean) => void;
}) {
  const router = useRouter();
  const minRaceDateIso = React.useMemo(
    () => addDaysIso(todayIso, 14),
    [todayIso],
  );

  const initialMatchedEvent = React.useMemo(
    () => findIndonesianEventByName(goalMeta.eventName),
    [goalMeta.eventName],
  );

  const [surface, setSurface] = React.useState<RaceSurface>(goalMeta.surface);
  const [selectedEventId, setSelectedEventId] = React.useState<string>(
    initialMatchedEvent?.id ?? "__custom__",
  );
  const [eventName, setEventName] = React.useState<string>(
    goalMeta.eventName ?? "",
  );
  const [distancePreset, setDistancePreset] = React.useState(
    detectPresetKey(goalMeta.distanceM),
  );
  const [customKm, setCustomKm] = React.useState<number>(
    Math.round((goalMeta.distanceM / 1000) * 10) / 10,
  );
  const [hasRaceDate, setHasRaceDate] = React.useState<boolean>(
    initialRaceMode || Boolean(goalMeta.raceDate),
  );
  const [raceDate, setRaceDate] = React.useState<string>(
    goalMeta.raceDate && goalMeta.raceDate >= minRaceDateIso
      ? goalMeta.raceDate
      : addDaysIso(todayIso, 56),
  );
  const [blockWeeks, setBlockWeeks] = React.useState<number>(
    Math.max(8, Math.min(16, goalMeta.totalWeeks || 12)),
  );
  const [elevationGainM, setElevationGainM] = React.useState<number>(
    goalMeta.elevationGainM ?? 1_200,
  );
  const [maxAltitudeM, setMaxAltitudeM] = React.useState<number>(
    goalMeta.maxAltitudeM ?? 1_500,
  );
  const [hasTargetTime, setHasTargetTime] = React.useState<boolean>(
    Boolean(goalMeta.targetTimeS),
  );
  const [targetTimeS, setTargetTimeS] = React.useState<number>(
    goalMeta.targetTimeS ?? 3_600,
  );
  const [errorMsg, setErrorMsg] = React.useState("");

  const eventsForSurface = React.useMemo(
    () => getIndonesianEventsBySurface(surface),
    [surface],
  );

  const eventOptions = React.useMemo<DropdownOption[]>(() => {
    const customOpt: DropdownOption = {
      value: "__custom__",
      label: "Target Pribadi / Event Lainnya",
      subtitle: "Atur jarak, tanggal, dan nama target sendiri",
    };
    return [
      customOpt,
      ...eventsForSurface.map((ev) => ({
        value: ev.id,
        label: ev.name,
        subtitle: `${ev.location} · ${ev.typicalMonth} · ${ev.distances.map((d) => d.label).join("/")}`,
      })),
    ];
  }, [eventsForSurface]);

  const selectedEvent = React.useMemo(
    () =>
      selectedEventId === "__custom__"
        ? undefined
        : findIndonesianEventById(selectedEventId),
    [selectedEventId],
  );

  const effectiveDistanceM = React.useMemo(() => {
    if (distancePreset === "5k") return 5_000;
    if (distancePreset === "10k") return 10_000;
    if (distancePreset === "21k") return 21_097;
    if (distancePreset === "42k") return 42_195;
    return Math.round(Math.min(170, Math.max(3, customKm)) * 1000);
  }, [distancePreset, customKm]);

  const supportsTargetTime = surface === "road" && effectiveDistanceM <= 42_200;

  const resolvedEventDate = React.useMemo(
    () =>
      selectedEvent
        ? resolveIndonesianEventRaceDate(
            selectedEvent,
            effectiveDistanceM,
            minRaceDateIso,
          )
        : null,
    [selectedEvent, effectiveDistanceM, minRaceDateIso],
  );

  const applyDistanceM = (distM: number) => {
    const km = Math.round((distM / 1000) * 10) / 10;
    setCustomKm(km);
    setDistancePreset(detectPresetKey(distM));
  };

  const handleSurfaceSwitch = (nextSurface: RaceSurface) => {
    setSurface(nextSurface);
    setSelectedEventId("__custom__");
    if (nextSurface === "trail") {
      setHasTargetTime(false);
    }
  };

  const handleSelectEvent = (val: string) => {
    setSelectedEventId(val);
    if (val === "__custom__") return;
    const ev = findIndonesianEventById(val);
    if (!ev) return;

    setEventName(ev.name);
    const matchingDist =
      ev.distances.find(
        (d) => Math.abs(d.distanceM - effectiveDistanceM) <= 600,
      ) ?? ev.distances[0];
    if (matchingDist) {
      applyDistanceM(matchingDist.distanceM);
      if (matchingDist.elevationGainM !== undefined) {
        setElevationGainM(matchingDist.elevationGainM);
      }
      if (matchingDist.distanceM > 42_200) {
        setHasTargetTime(false);
      }
    }
    if (ev.maxAltitudeM !== undefined) {
      setMaxAltitudeM(ev.maxAltitudeM);
    }
    const resolved = resolveIndonesianEventRaceDate(
      ev,
      matchingDist?.distanceM,
      minRaceDateIso,
    );
    setHasRaceDate(true);
    if (resolved.raceDate) {
      setRaceDate(resolved.raceDate);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (hasRaceDate && raceDate < minRaceDateIso) {
      setErrorMsg(
        `Tanggal lomba minimal 14 hari dari hari ini (${minRaceDateIso}).`,
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/plan/edit-goal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "update_goal",
          distanceM: effectiveDistanceM,
          hasRaceDate,
          raceDate: hasRaceDate ? raceDate : null,
          blockWeeks: hasRaceDate ? undefined : blockWeeks,
          hasTargetTime: supportsTargetTime ? hasTargetTime : false,
          targetTimeS: supportsTargetTime && hasTargetTime ? targetTimeS : null,
          surface,
          eventName: eventName.trim() || null,
          elevationGainM: surface === "trail" ? elevationGainM : null,
          maxAltitudeM: surface === "trail" ? maxAltitudeM : null,
          autoCleanIncompatibleSecondary: true,
        }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        adjustedWeeks?: number;
        droppedIncompatibleSecondaryCount?: number;
      };

      if (!res.ok) {
        const msg = json.error ?? "Gagal memperbarui target latihan.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      const cleanNote =
        json.droppedIncompatibleSecondaryCount &&
        json.droppedIncompatibleSecondaryCount > 0
          ? ` (${json.droppedIncompatibleSecondaryCount} lomba sisipan non-kompatibel disesuaikan)`
          : "";
      toast.success(
        `Target diperbarui (${hasRaceDate ? "Versi Lomba" : "Blok Latihan"}) · ${json.adjustedWeeks ?? 1} minggu mendatang disesuaikan tanpa menghapus log selesai${cleanNote}.`,
      );
      onClose();
      router.refresh();
    } catch {
      const msg = "Koneksi bermasalah saat menyimpan perubahan target.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl border border-border bg-surface-2 p-3 text-xs leading-relaxed text-muted">
        <div className="flex items-start gap-2">
          <Pencil
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <p>
            Ubah target ke{" "}
            <strong className="text-foreground">Versi Lomba</strong> (meski
            jarak tetap sama, mis. 10K blok menjadi 10K lomba) atau sesuaikan
            jarak, tanggal, dan nama event tanpa menghapus riwayat sesi yang
            sudah kamu selesaikan.
          </p>
        </div>
      </div>

      {/* 1. Surface */}
      <div className="space-y-2">
        <p className="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
          Medan Lomba Utama
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <SelectableCard
            selected={surface === "road"}
            title="Road (Jalan Raya)"
            icon={<Route className="h-4 w-4" />}
            onSelect={() => handleSurfaceSwitch("road")}
          />
          <SelectableCard
            selected={surface === "trail"}
            title="Trail (Lintas Alam)"
            icon={<Mountain className="h-4 w-4" />}
            onSelect={() => handleSurfaceSwitch("trail")}
          />
        </div>
      </div>

      {/* 2. Event Catalog or Custom */}
      <div className="space-y-2.5 rounded-xl border border-border bg-surface-2 p-3.5">
        <div>
          <p className="mb-1.5 text-xs font-semibold text-foreground">
            Pilih event populer Indonesia (opsional)
          </p>
          <CustomDropdown
            searchable
            searchPlaceholder="Cari Borobudur, Maybank, Rinjani, CTC..."
            value={selectedEventId}
            options={eventOptions}
            onChange={handleSelectEvent}
            ariaLabel="Pilih event populer Indonesia"
          />
        </div>

        {selectedEvent ? (
          <div className="space-y-2 rounded-xl border border-border bg-surface p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                {selectedEvent.name}
              </p>
              {selectedEvent.officialUrl ? (
                <a
                  href={selectedEvent.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  <span>Situs resmi</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectedEvent.distances.map((opt) => {
                const active =
                  Math.abs(effectiveDistanceM - opt.distanceM) <= 600;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      applyDistanceM(opt.distanceM);
                      if (opt.elevationGainM !== undefined) {
                        setElevationGainM(opt.elevationGainM);
                      }
                      if (opt.distanceM > 42_200) setHasTargetTime(false);
                      const dRes = resolveIndonesianEventRaceDate(
                        selectedEvent,
                        opt.distanceM,
                        minRaceDateIso,
                      );
                      if (dRes.raceDate) {
                        setHasRaceDate(true);
                        setRaceDate(dRes.raceDate);
                      }
                    }}
                    className={`min-h-[36px] cursor-pointer rounded-lg border px-2.5 text-xs font-bold tabular-nums transition-colors ${
                      active
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div>
            <label
              htmlFor="edit-goal-event-name"
              className="mb-1 block text-xs font-semibold text-foreground"
            >
              Nama event / target (opsional)
            </label>
            <input
              id="edit-goal-event-name"
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="Mis. Lomba 10K Kota atau Target Pribadi"
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            />
          </div>
        )}

        {surface === "trail" ? (
          <div className="space-y-2.5 pt-1">
            <RangeSliderField
              id="edit-goal-elevation"
              label="Perkiraan Total Tanjakan (meter)"
              min={100}
              max={9_500}
              step={100}
              value={elevationGainM}
              unitLabel="m Total Tanjakan"
              valueText={String(elevationGainM)}
              onChange={setElevationGainM}
            />
            <RangeSliderField
              id="edit-goal-altitude"
              label="Ketinggian Maksimum rute (meter dpl)"
              min={100}
              max={4_500}
              step={50}
              value={maxAltitudeM}
              unitLabel="m mdpl"
              valueText={String(maxAltitudeM)}
              onChange={setMaxAltitudeM}
            />
          </div>
        ) : null}
      </div>

      {/* 3. Distance Preset (shown when custom or user wants same distance with race mode) */}
      {!selectedEvent ? (
        <div className="space-y-2">
          <p className="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
            Jarak Target (Tetap atau Ubah)
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {DISTANCE_PRESETS.map((preset) => (
              <SelectableCard
                key={preset.key}
                selected={distancePreset === preset.key}
                title={preset.label}
                description={preset.subtitle}
                icon={<Flag className="h-3.5 w-3.5" />}
                onSelect={() => {
                  setDistancePreset(preset.key);
                  if (preset.distanceM !== null) {
                    setCustomKm(
                      Math.round((preset.distanceM / 1000) * 10) / 10,
                    );
                  }
                }}
              />
            ))}
          </div>
          {distancePreset === "custom" ? (
            <RangeSliderField
              id="edit-goal-custom-km"
              label="Jarak pilihan (km)"
              min={3}
              max={170}
              step={1}
              value={customKm}
              unitLabel="km"
              valueText={String(customKm)}
              onChange={(km) => {
                setCustomKm(km);
                if (km > 42.2) setHasTargetTime(false);
              }}
            />
          ) : null}
        </div>
      ) : null}

      {/* 4. Mode: Race Version vs Training Block */}
      <div className="space-y-2.5">
        <p className="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
          Mode Rencana
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <SelectableCard
            selected={hasRaceDate}
            title="Versi Lomba (Ada Tanggal)"
            description="Sertakan Pengurangan Beban & Hari Lomba"
            icon={<Calendar className="h-4 w-4" />}
            onSelect={() => setHasRaceDate(true)}
          />
          <SelectableCard
            selected={!hasRaceDate}
            title="Blok Latihan (Tanpa Lomba)"
            description="Fokus bangun kebugaran 8–16 minggu"
            icon={<Timer className="h-4 w-4" />}
            onSelect={() => setHasRaceDate(false)}
          />
        </div>

        {hasRaceDate ? (
          <div className="space-y-2 rounded-xl border border-border bg-surface-2 p-3">
            {resolvedEventDate?.raceDate ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  Tanggal resmi: {formatDateId(resolvedEventDate.raceDate)}
                </span>
                {raceDate !== resolvedEventDate.raceDate ? (
                  <button
                    type="button"
                    onClick={() => setRaceDate(resolvedEventDate.raceDate!)}
                    className="font-semibold text-primary hover:underline"
                  >
                    Pakai tanggal resmi
                  </button>
                ) : null}
              </div>
            ) : null}
            <label
              htmlFor="edit-goal-race-date"
              className="block text-xs font-semibold text-foreground"
            >
              Tanggal Lomba Utama
            </label>
            <DatePicker
              id="edit-goal-race-date"
              minDate={minRaceDateIso}
              value={raceDate}
              onChange={setRaceDate}
            />
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-surface-2 p-3">
            <span className="mb-2 block text-xs font-semibold text-foreground">
              Durasi blok latihan
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {BLOCK_WEEK_OPTIONS.map((w) => {
                const blockAnchor = goalMeta.planStartDate || todayIso;
                const endIso = computeTrainingBlockEndDate(blockAnchor, w);
                const active = blockWeeks === w;
                return (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBlockWeeks(w)}
                    className={`flex min-h-[54px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 transition-colors ${
                      active
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface text-foreground hover:bg-surface-3"
                    }`}
                  >
                    <span className="text-xs font-bold tabular-nums">
                      {w} minggu
                    </span>
                    <span
                      className={`text-[10px] font-medium tabular-nums ${
                        active ? "text-on-primary/85" : "text-muted"
                      }`}
                    >
                      s.d. {formatDateId(endIso)}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-muted tabular-nums">
              Program berjalan hingga Minggu,{" "}
              <strong className="text-foreground">
                {formatDateId(
                  computeTrainingBlockEndDate(
                    goalMeta.planStartDate || todayIso,
                    blockWeeks,
                  ),
                )}
              </strong>
              .
            </p>
            {goalMeta.secondaryRaceCount > 0 ? (
              <p className="mt-2 text-[11px] text-warning">
                Beralih ke mode Blok Latihan tanpa tanggal lomba akan menghapus{" "}
                {goalMeta.secondaryRaceCount} lomba sisipan dari siklus ini.
              </p>
            ) : null}
          </div>
        )}
      </div>

      {/* 5. Target Time (Road <= 42.2 km only) */}
      {supportsTargetTime ? (
        <div className="rounded-xl border border-border bg-surface-2 p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <label
                htmlFor="edit-goal-target-time-toggle"
                className="text-xs font-semibold text-foreground"
              >
                Punya target waktu finis? (opsional)
              </label>
              <p className="mt-0.5 text-[11px] text-muted">
                Membantu kalibrasi zona pace & Prediksi Lomba jalan raya.
              </p>
            </div>
            <input
              id="edit-goal-target-time-toggle"
              type="checkbox"
              checked={hasTargetTime}
              onChange={(e) => setHasTargetTime(e.target.checked)}
              className="h-5 w-5 shrink-0 cursor-pointer accent-primary"
            />
          </div>
          {hasTargetTime ? (
            <div className="mt-3 border-t border-border pt-3">
              <DurationInputs
                idPrefix="edit-goal-target"
                totalSeconds={targetTimeS}
                onChange={(secs) => setTargetTimeS(Math.max(180, secs))}
                labels={{
                  hours: "Jam",
                  minutes: "Menit",
                  seconds: "Detik",
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {errorMsg ? (
        <p className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-medium text-danger">
          {errorMsg}
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="secondary"
          disabled={saving}
          onClick={onClose}
          className="min-h-[44px]"
        >
          Batal
        </Button>
        <Button type="submit" disabled={saving} className="min-h-[44px]">
          {saving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span>Menyusun ulang...</span>
            </>
          ) : (
            <span>Simpan & Sesuaikan Jadwal</span>
          )}
        </Button>
      </div>
    </form>
  );
}
