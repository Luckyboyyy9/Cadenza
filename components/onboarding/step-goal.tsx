"use client";

import * as React from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  Flag,
  Mountain,
  Pencil,
  Plus,
  Route,
  Timer,
  Trash2,
  Trophy,
} from "lucide-react";
import { ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import { computeTrainingBlockEndDate } from "@/lib/training/date";
import {
  findIndonesianEventById,
  findIndonesianEventByName,
  getIndonesianEventsBySurface,
  resolveIndonesianEventRaceDate,
} from "@/lib/training/indonesia-events";
import { promoteRaceToMainGoal } from "@/lib/training/plan-edit";
import {
  resolveGoalDistanceM,
  validateSecondaryRaceSchedule,
  type OnboardingPayload,
} from "@/lib/training/onboarding-schema";
import type { RaceSurface, SecondaryRacePriority } from "@/types/training";
import { Button } from "@/components/ui/button";
import {
  CustomDropdown,
  type DropdownOption,
} from "@/components/ui/custom-dropdown";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DurationInputs,
  RangeSliderField,
  SelectableCard,
} from "./onboarding-fields";

interface StepGoalProps {
  data: OnboardingPayload;
  todayIso: string;
  minRaceDateIso: string;
  onChange: (patch: Partial<OnboardingPayload>) => void;
}

const BLOCK_WEEK_OPTIONS = [8, 10, 12, 16] as const;

function mapDistanceKmToGoalPatch(
  km: number,
): Pick<OnboardingPayload, "distancePreset" | "customDistanceKm"> {
  if (Math.abs(km - 5) < 0.05) {
    return { distancePreset: "5k", customDistanceKm: 5 };
  }
  if (Math.abs(km - 10) < 0.05) {
    return { distancePreset: "10k", customDistanceKm: 10 };
  }
  if (Math.abs(km - 21.1) < 0.25) {
    return { distancePreset: "21k", customDistanceKm: 21.1 };
  }
  if (Math.abs(km - 42.2) < 0.35) {
    return { distancePreset: "42k", customDistanceKm: 42.2 };
  }
  return {
    distancePreset: "custom",
    customDistanceKm: Math.min(170, Math.max(1, Math.round(km * 10) / 10)),
  };
}

function formatOfficialRaceDateId(dateIso: string): string {
  const parsed = Date.parse(`${dateIso}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return dateIso;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(parsed));
}

function getCurrentDistanceMeters(data: OnboardingPayload): number {
  if (data.distancePreset === "5k") return 5_000;
  if (data.distancePreset === "10k") return 10_000;
  if (data.distancePreset === "21k") return 21_097;
  if (data.distancePreset === "42k") return 42_195;
  return Math.round(data.customDistanceKm * 1000);
}

export function StepGoal({
  data,
  todayIso,
  minRaceDateIso,
  onChange,
}: StepGoalProps) {
  const copy = ONBOARDING_COPY.goal;
  const activeSurface: RaceSurface = data.surface ?? "road";
  const eventsForSurface = React.useMemo(
    () => getIndonesianEventsBySurface(activeSurface),
    [activeSurface],
  );
  const selectedEvent = React.useMemo(
    () => (data.eventId ? findIndonesianEventById(data.eventId) : undefined),
    [data.eventId],
  );

  const eventOptions: DropdownOption[] = React.useMemo(
    () => [
      {
        value: "__custom__",
        label: copy.eventCatalogCustomOption,
        subtitle:
          "Untuk race yang belum terdaftar — atur nama, jarak & tanggal sendiri",
      },
      ...eventsForSurface.map((ev) => {
        const kmLabels = ev.distances.map(
          (d) => Math.round((d.distanceM / 1000) * 10) / 10,
        );
        const maxElev = ev.distances.reduce(
          (max, d) => Math.max(max, d.elevationGainM ?? 0),
          0,
        );
        const dateTag =
          ev.nextRaceDate && ev.nextRaceDate >= minRaceDateIso
            ? ev.nextRaceDate
            : `${ev.typicalMonth} (Jadwal resmi menyusul)`;
        return {
          value: ev.id,
          label: ev.name,
          subtitle: `${ev.location} · ${dateTag} · ${kmLabels.join("/")} km${maxElev > 0 ? ` · hingga +${maxElev}m` : ""}`,
        };
      }),
    ],
    [copy.eventCatalogCustomOption, eventsForSurface, minRaceDateIso],
  );

  const [allowManualDateOverride, setAllowManualDateOverride] =
    React.useState(false);
  const [showAddSecondary, setShowAddSecondary] = React.useState(false);
  const [secEventPick, setSecEventPick] = React.useState("__custom__");
  const [secName, setSecName] = React.useState("");
  const [secDate, setSecDate] = React.useState(todayIso);
  const [secDistanceKm, setSecDistanceKm] = React.useState(10);
  const [secSurface, setSecSurface] =
    React.useState<RaceSurface>(activeSurface);
  const [secRole, setSecRole] = React.useState<
    SecondaryRacePriority | "promote_main"
  >("tune_up");
  const [secDemotePrevious, setSecDemotePrevious] = React.useState(true);
  const [secError, setSecError] = React.useState("");
  const [secNotice, setSecNotice] = React.useState("");

  const allEventOptions: DropdownOption[] = React.useMemo(
    () => [
      {
        value: "__custom__",
        label: "Input nama lomba custom sendiri",
        subtitle: "Road atau Trail bebas · atur jarak & tanggal sendiri",
      },
      ...getIndonesianEventsBySurface("road")
        .concat(getIndonesianEventsBySurface("trail"))
        .map((ev) => ({
          value: ev.id,
          label: `${ev.name} (${ev.surface === "trail" ? "Trail" : "Road"})`,
          subtitle: `${ev.location} · ${ev.nextRaceDate ?? ev.typicalMonth} · ${ev.distances.map((d) => Math.round((d.distanceM / 1000) * 10) / 10).join("/")} km`,
        })),
    ],
    [],
  );

  const secondaryRaces = data.secondaryRaces ?? [];

  const isCustomEvent = !selectedEvent;
  const currentDistanceM = getCurrentDistanceMeters(data);
  const supportsTargetTime =
    activeSurface === "road" && currentDistanceM <= 42_200;

  const resolvedEventDate = React.useMemo(() => {
    if (!selectedEvent) return null;
    return resolveIndonesianEventRaceDate(
      selectedEvent,
      currentDistanceM,
      minRaceDateIso,
    );
  }, [selectedEvent, currentDistanceM, minRaceDateIso]);

  const needsManualDateControls =
    isCustomEvent || !resolvedEventDate?.raceDate || allowManualDateOverride;

  const isAutoFilledCatalogDate =
    Boolean(selectedEvent) &&
    Boolean(resolvedEventDate?.raceDate) &&
    data.hasRaceDate &&
    data.raceDate === resolvedEventDate?.raceDate &&
    !allowManualDateOverride;

  const handleSelectSurface = (nextSurface: RaceSurface) => {
    if (nextSurface === activeSurface) return;
    setAllowManualDateOverride(false);
    onChange({
      surface: nextSurface,
      eventId: undefined,
      eventName: undefined,
      elevationGainM: nextSurface === "trail" ? 1200 : undefined,
      maxAltitudeM: nextSurface === "trail" ? 1800 : undefined,
      ...(nextSurface === "trail"
        ? { hasTargetTime: false, targetTimeS: undefined }
        : {}),
    });
  };

  const handleSelectEvent = (val: string) => {
    if (val === "__custom__") {
      setAllowManualDateOverride(true);
      onChange({
        eventId: undefined,
        eventName: "",
      });
      return;
    }
    const ev = findIndonesianEventById(val);
    if (!ev) return;
    const defaultOpt =
      ev.distances.find(
        (d) => d.distanceM >= 10_000 && d.distanceM <= 42_200,
      ) ?? ev.distances[0];
    const defaultKm = defaultOpt ? defaultOpt.distanceM / 1000 : 10;
    const distPatch = mapDistanceKmToGoalPatch(defaultKm);
    const resolved = resolveIndonesianEventRaceDate(
      ev,
      defaultOpt?.distanceM,
      minRaceDateIso,
    );
    const nextDistM = resolveGoalDistanceM(distPatch);
    const disableTargetTime = ev.surface === "trail" || nextDistM > 42_200;
    setAllowManualDateOverride(false);
    onChange({
      surface: ev.surface,
      eventId: ev.id,
      eventName: ev.name,
      elevationGainM: defaultOpt?.elevationGainM,
      maxAltitudeM: ev.maxAltitudeM,
      ...(resolved.raceDate
        ? { hasRaceDate: true, raceDate: resolved.raceDate }
        : {}),
      ...(disableTargetTime
        ? { hasTargetTime: false, targetTimeS: undefined }
        : {}),
      ...distPatch,
    });
  };

  const applyPromotedGoalToStep = (params: {
    candidate: {
      name: string;
      date: string;
      distanceM: number;
      surface: RaceSurface;
      elevationGainM?: number;
      maxAltitudeM?: number;
    };
    existingSecondaryRaceId?: string;
    demotePreviousTo: "tune_up" | "fun_run" | "drop";
  }): string | null => {
    const res = promoteRaceToMainGoal({
      currentGoal: {
        distanceM: currentDistanceM,
        raceDate: data.hasRaceDate ? (data.raceDate ?? null) : null,
        targetTimeS: data.hasTargetTime ? (data.targetTimeS ?? null) : null,
        surface: activeSurface,
        eventName: data.eventName ?? null,
        elevationGainM: data.elevationGainM ?? null,
        maxAltitudeM: data.maxAltitudeM ?? null,
        secondaryRaces,
      },
      todayIso,
      candidate: params.candidate,
      existingSecondaryRaceId: params.existingSecondaryRaceId,
      demotePreviousTo: params.demotePreviousTo,
      makeNewId: () =>
        `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    });

    if (!res.ok) {
      return res.error;
    }

    const nextGoal = res.nextGoal;
    const distPatch = mapDistanceKmToGoalPatch(nextGoal.distanceM / 1000);
    const matchedEvent = findIndonesianEventByName(nextGoal.eventName);
    setAllowManualDateOverride(false);
    onChange({
      surface: nextGoal.surface,
      eventId: matchedEvent?.id,
      eventName: nextGoal.eventName,
      hasRaceDate: true,
      raceDate: nextGoal.raceDate,
      elevationGainM: nextGoal.elevationGainM,
      maxAltitudeM: nextGoal.maxAltitudeM,
      ...(nextGoal.surface === "trail" || nextGoal.distanceM > 42_200
        ? { hasTargetTime: false, targetTimeS: undefined }
        : {}),
      secondaryRaces: nextGoal.secondaryRaces,
      ...distPatch,
    });

    const extra = res.demotedPreviousRace
      ? ` Lomba sebelumnya (${res.demotedPreviousRace.name}) disimpan sebagai Lomba Uji Coba.`
      : res.demotionSkippedReason
        ? ` ${res.demotionSkippedReason}`
        : "";
    setSecNotice(`${nextGoal.eventName} kini menjadi Lomba Utama.${extra}`);
    return null;
  };

  const handlePromoteListedSecondary = (raceId: string) => {
    setSecError("");
    setSecNotice("");
    const target = secondaryRaces.find((r) => r.id === raceId);
    if (!target) return;
    const err = applyPromotedGoalToStep({
      candidate: {
        name: target.name,
        date: target.date,
        distanceM: target.distanceM,
        surface: target.surface,
        elevationGainM: target.elevationGainM,
        maxAltitudeM: target.maxAltitudeM,
      },
      existingSecondaryRaceId: raceId,
      demotePreviousTo: "tune_up",
    });
    if (err) {
      setSecError(err);
    }
  };

  const handleAddSecondaryRace = () => {
    setSecError("");
    setSecNotice("");
    const trimmed = secName.trim();
    if (trimmed.length < 2) {
      setSecError("Masukkan nama lomba minimal 2 karakter.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(secDate)) {
      setSecError("Pilih tanggal lomba.");
      return;
    }
    const pickedEvent =
      secEventPick !== "__custom__"
        ? findIndonesianEventById(secEventPick)
        : undefined;
    const distM = Math.round(Math.min(170, Math.max(3, secDistanceKm)) * 1000);

    if (secRole === "promote_main" || secondaryRaces.length >= 3) {
      const err = applyPromotedGoalToStep({
        candidate: {
          name: trimmed,
          date: secDate,
          distanceM: distM,
          surface: pickedEvent?.surface ?? secSurface,
          elevationGainM: pickedEvent?.distances[0]?.elevationGainM,
          maxAltitudeM: pickedEvent?.maxAltitudeM,
        },
        demotePreviousTo: secDemotePrevious ? "tune_up" : "drop",
      });
      if (err) {
        setSecError(err);
        return;
      }
      setSecName("");
      setSecEventPick("__custom__");
      setShowAddSecondary(false);
      return;
    }

    const newItem = {
      id: `sec-${secDate}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      date: secDate,
      distanceM: distM,
      priority: secRole,
      surface: pickedEvent?.surface ?? activeSurface,
      elevationGainM: pickedEvent?.distances[0]?.elevationGainM,
      maxAltitudeM: pickedEvent?.maxAltitudeM,
    };

    const blockMaxDateIso = data.hasRaceDate
      ? undefined
      : (() => {
          const d = new Date(`${todayIso}T00:00:00Z`);
          d.setUTCDate(d.getUTCDate() + data.blockWeeks * 7 - 1);
          return d.toISOString().slice(0, 10);
        })();

    const scheduleErr = validateSecondaryRaceSchedule({
      candidate: newItem,
      mainDistanceM: currentDistanceM,
      mainRaceDate:
        data.hasRaceDate && data.raceDate ? data.raceDate : undefined,
      blockMaxDateIso,
      todayIso,
      otherRaces: secondaryRaces,
    });
    if (scheduleErr) {
      setSecError(scheduleErr);
      return;
    }

    onChange({
      secondaryRaces: [...secondaryRaces, newItem].sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
    });
    setSecName("");
    setSecEventPick("__custom__");
    setShowAddSecondary(false);
  };

  return (
    <div className="space-y-5">
      {/* 1. Medan Lomba (Road vs Trail) */}
      <section aria-labelledby="goal-surface-heading" className="space-y-3">
        <h2
          id="goal-surface-heading"
          className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
        >
          {copy.surfaceTitle}
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SelectableCard
            selected={activeSurface === "road"}
            title={copy.surfaceModes.road.label}
            description={copy.surfaceModes.road.desc}
            icon={<Route className="h-4 w-4" />}
            onSelect={() => handleSelectSurface("road")}
          />
          <SelectableCard
            selected={activeSurface === "trail"}
            title={copy.surfaceModes.trail.label}
            description={copy.surfaceModes.trail.desc}
            icon={<Mountain className="h-4 w-4" />}
            onSelect={() => handleSelectSurface("trail")}
          />
        </div>

        {/* Indonesian Running Event Catalog */}
        <div className="space-y-2 rounded-2xl border border-border bg-surface p-4">
          <label
            htmlFor="indonesian-event-dropdown"
            className="block font-sans text-xs font-semibold text-foreground"
          >
            {copy.eventCatalogLabel}
          </label>
          <CustomDropdown
            id="indonesian-event-dropdown"
            searchable
            searchPlaceholder="Cari Borobudur, Maybank, Rinjani, BTS..."
            placeholder={copy.eventCatalogPlaceholder}
            value={data.eventId ?? "__custom__"}
            options={eventOptions}
            onChange={handleSelectEvent}
            ariaLabel={copy.eventCatalogLabel}
          />
          {selectedEvent ? (
            <div className="mt-2 space-y-2.5 rounded-xl border border-border bg-surface-2 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  {selectedEvent.name}
                </span>
                <span className="text-muted">
                  {selectedEvent.location} · {selectedEvent.typicalMonth}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {resolvedEventDate?.raceDate ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-zone-easy-strong/30 bg-zone-easy/15 px-2.5 py-0.5 text-[11px] font-semibold text-zone-easy-strong dark:text-zone-easy">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    {resolvedEventDate.status === "confirmed"
                      ? `Tanggal Resmi: ${formatOfficialRaceDateId(resolvedEventDate.raceDate)}`
                      : `Perkiraan Kalender: ${formatOfficialRaceDateId(resolvedEventDate.raceDate)}`}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning-strong/30 bg-warning/15 px-2.5 py-0.5 text-[11px] font-semibold text-warning-strong dark:text-warning">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    Tanggal resmi edisi berikutnya belum diumumkan
                  </span>
                )}
                <a
                  href={selectedEvent.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  <span>Situs Resmi</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>

              <p className="text-muted">{selectedEvent.terrainNote}</p>
              <p className="text-[11px] text-muted">
                {selectedEvent.nextEditionNote} Data event dicek per{" "}
                {selectedEvent.lastVerified}.
              </p>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {selectedEvent.distances.map((opt) => {
                  const dKm = Math.round((opt.distanceM / 1000) * 10) / 10;
                  const currentM = getCurrentDistanceMeters(data);
                  const active = Math.abs(currentM - opt.distanceM) < 400;
                  const optDate = resolveIndonesianEventRaceDate(
                    selectedEvent,
                    opt.distanceM,
                    minRaceDateIso,
                  );
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        setAllowManualDateOverride(false);
                        const distPatch = mapDistanceKmToGoalPatch(dKm);
                        const nextDistM = resolveGoalDistanceM(distPatch);
                        const disableTargetTime =
                          selectedEvent.surface === "trail" ||
                          nextDistM > 42_200;
                        onChange({
                          ...distPatch,
                          ...(typeof opt.elevationGainM === "number"
                            ? { elevationGainM: opt.elevationGainM }
                            : {}),
                          ...(optDate.raceDate
                            ? { hasRaceDate: true, raceDate: optDate.raceDate }
                            : {}),
                          ...(disableTargetTime
                            ? { hasTargetTime: false, targetTimeS: undefined }
                            : {}),
                        });
                      }}
                      className={`min-h-[38px] cursor-pointer rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition-colors ${
                        active
                          ? "border-primary bg-primary text-on-primary"
                          : "border-border bg-surface text-foreground hover:bg-surface-3"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mt-2 space-y-1.5 rounded-xl border border-border bg-surface-2 p-3">
              <label
                htmlFor="custom-event-name"
                className="block font-sans text-xs font-semibold text-foreground"
              >
                {copy.customEventNameLabel}
              </label>
              <input
                id="custom-event-name"
                type="text"
                maxLength={120}
                value={data.eventName ?? ""}
                onChange={(e) => onChange({ eventName: e.target.value })}
                placeholder={copy.customEventNamePlaceholder}
                className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              />
              <p className="text-[11px] leading-relaxed text-muted">
                {copy.customEventHint}
              </p>
            </div>
          )}

          {activeSurface === "trail" ? (
            <div className="space-y-4 pt-2">
              <RangeSliderField
                id="trail-elevation-gain"
                label={copy.elevationGainLabel}
                value={data.elevationGainM ?? 1200}
                min={200}
                max={16000}
                step={100}
                unitLabel="m Total Tanjakan"
                valueText={`+${data.elevationGainM ?? 1200} meter`}
                onChange={(val) => onChange({ elevationGainM: val })}
              />
              <RangeSliderField
                id="trail-max-altitude"
                label={copy.maxAltitudeLabel}
                value={data.maxAltitudeM ?? 1800}
                min={100}
                max={4500}
                step={50}
                unitLabel="m mdpl"
                valueText={`${(data.maxAltitudeM ?? 1800).toLocaleString("id-ID")} mdpl`}
                onChange={(val) => onChange({ maxAltitudeM: val })}
              />
            </div>
          ) : null}
        </div>
      </section>

      {/* 2. Jarak Target (hanya tampil jika Event Custom / Target Pribadi dipilih) */}
      {isCustomEvent ? (
        <section aria-labelledby="goal-distance-heading" className="space-y-3">
          <h2
            id="goal-distance-heading"
            className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
          >
            {copy.distanceTitle}
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {copy.presets.map((preset) => {
              const isSelected = data.distancePreset === preset.id;
              return (
                <SelectableCard
                  key={preset.id}
                  selected={isSelected}
                  title={preset.label}
                  description={preset.hint}
                  icon={<Flag className="h-4 w-4" />}
                  onSelect={() => {
                    const nextDistM = resolveGoalDistanceM({
                      distancePreset: preset.id,
                      customDistanceKm: data.customDistanceKm,
                    });
                    onChange({
                      distancePreset: preset.id,
                      ...(activeSurface === "trail" || nextDistM > 42_200
                        ? { hasTargetTime: false, targetTimeS: undefined }
                        : {}),
                    });
                  }}
                  className={
                    preset.id === "custom" ? "col-span-2 sm:col-span-1" : ""
                  }
                />
              );
            })}
          </div>

          {data.distancePreset === "custom" ? (
            <RangeSliderField
              id="custom-distance-km"
              label={copy.customKmLabel}
              value={data.customDistanceKm}
              min={3}
              max={170}
              step={0.1}
              unitLabel="km"
              valueText={`${data.customDistanceKm.toLocaleString("id-ID")} kilometer`}
              onChange={(val) =>
                onChange({
                  customDistanceKm: val,
                  ...(activeSurface === "trail" || val > 42.2
                    ? { hasTargetTime: false, targetTimeS: undefined }
                    : {}),
                })
              }
            />
          ) : null}
        </section>
      ) : null}

      {/* 3. Tanggal Lomba Utama (disembunyikan otomatis bila jadwal resmi event sudah terisi) */}
      {!needsManualDateControls && isAutoFilledCatalogDate && data.raceDate ? (
        <section aria-labelledby="goal-date-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zone-easy-strong/30 bg-zone-easy/10 p-4 text-xs">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p
                  id="goal-date-heading"
                  className="font-sans text-sm font-semibold text-foreground"
                >
                  Jadwal Resmi: {formatOfficialRaceDateId(data.raceDate)}
                </p>
                <p className="text-muted">
                  Kategori dan tanggal {selectedEvent?.name} otomatis dikunci
                  dari jadwal resmi sehingga Anda tidak perlu mengisinya lagi.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAllowManualDateOverride(true)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ubah tanggal manual</span>
            </button>
          </div>
        </section>
      ) : (
        <section aria-labelledby="goal-date-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="goal-date-heading"
              className="font-mono text-xs font-bold tracking-wider text-muted uppercase"
            >
              {copy.dateSectionTitle}
            </h2>
            {selectedEvent &&
            resolvedEventDate?.raceDate &&
            allowManualDateOverride ? (
              <button
                type="button"
                onClick={() => {
                  setAllowManualDateOverride(false);
                  onChange({
                    hasRaceDate: true,
                    raceDate: resolvedEventDate.raceDate!,
                  });
                }}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-semibold text-foreground hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>Pakai tanggal resmi</span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <SelectableCard
              selected={data.hasRaceDate}
              title={copy.dateModes.dated}
              icon={<Calendar className="h-4 w-4" />}
              onSelect={() =>
                onChange({
                  hasRaceDate: true,
                  raceDate: data.raceDate || minRaceDateIso,
                })
              }
            />
            <SelectableCard
              selected={!data.hasRaceDate}
              title={copy.dateModes.block}
              icon={<Timer className="h-4 w-4" />}
              onSelect={() => onChange({ hasRaceDate: false })}
            />
          </div>

          {data.hasRaceDate ? (
            <div className="rounded-2xl border border-border bg-surface p-4">
              <label
                htmlFor="race-date-input"
                className="block font-sans text-sm font-semibold text-foreground"
              >
                {copy.raceDateLabel}
              </label>
              <p id="race-date-hint" className="mt-1 mb-3 text-xs text-muted">
                {selectedEvent && !resolvedEventDate?.raceDate
                  ? `${selectedEvent.nextEditionNote} Anda dapat mengisi perkiraan tanggal sendiri di bawah.`
                  : copy.raceDateHint}
              </p>
              <DatePicker
                id="race-date-input"
                minDate={minRaceDateIso}
                value={data.raceDate ?? minRaceDateIso}
                ariaDescribedBy="race-date-hint"
                onChange={(dateIso) => onChange({ raceDate: dateIso })}
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-surface p-4">
              <span className="block font-sans text-sm font-semibold text-foreground">
                {copy.blockWeeksLabel}
              </span>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {BLOCK_WEEK_OPTIONS.map((weeks) => {
                  const active = data.blockWeeks === weeks;
                  const blockEndIso = computeTrainingBlockEndDate(
                    todayIso,
                    weeks,
                  );
                  const blockEndShort = new Intl.DateTimeFormat("id-ID", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC",
                  }).format(new Date(`${blockEndIso}T00:00:00Z`));
                  return (
                    <button
                      key={weeks}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChange({ blockWeeks: weeks })}
                      className={`flex min-h-[58px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border px-3 py-2 font-sans transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                        active
                          ? "border-primary bg-primary text-on-primary"
                          : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                      }`}
                    >
                      <span className="text-xs font-bold tabular-nums sm:text-sm">
                        {weeks} minggu
                      </span>
                      <span
                        className={`text-[11px] font-medium tabular-nums ${
                          active ? "text-on-primary/85" : "text-muted"
                        }`}
                      >
                        s.d. {blockEndShort}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs text-muted tabular-nums">
                Latihan berjalan sampai{" "}
                <strong className="text-foreground">
                  {formatOfficialRaceDateId(
                    computeTrainingBlockEndDate(todayIso, data.blockWeeks),
                  )}
                </strong>{" "}
                ({data.blockWeeks} minggu Senin–Minggu). Jika nanti punya event
                di tengah jalan, kamu bisa langsung menyesuaikan di halaman
                Jadwal.
              </p>
            </div>
          )}
        </section>
      )}

      {/* 4. Multi-Race / Lomba Sisipan (B-Race & C-Race) */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 font-sans text-sm font-semibold text-foreground">
              <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{copy.secondaryRacesTitle}</span>
            </h2>
            <p className="mt-1 text-xs text-muted">
              {copy.secondaryRacesHint} Jika kamu membeli tiket lomba lain yang
              lebih besar nanti, klik &ldquo;Jadikan Utama&rdquo; kapan saja.
            </p>
          </div>
          {!showAddSecondary ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowAddSecondary(true);
                if (secondaryRaces.length >= 3) {
                  setSecRole("promote_main");
                  if (secDate < minRaceDateIso) {
                    setSecDate(minRaceDateIso);
                  }
                }
              }}
              className="min-h-[44px] px-3 text-xs"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah Lomba</span>
            </Button>
          ) : null}
        </div>

        {secNotice ? (
          <p className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-foreground">
            {secNotice}
          </p>
        ) : null}

        {secondaryRaces.length > 0 ? (
          <ul className="space-y-2">
            {secondaryRaces.map((race) => (
              <li
                key={race.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {race.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                    {race.date} ·{" "}
                    {Math.round((race.distanceM / 1000) * 10) / 10} km ·{" "}
                    {race.priority === "tune_up"
                      ? "Uji Coba (Pengurangan Beban Singkat)"
                      : "Lomba Santai"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePromoteListedSecondary(race.id)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-border bg-surface px-2.5 text-[11px] font-semibold text-foreground hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    <Crown
                      className="h-3.5 w-3.5 text-primary"
                      aria-hidden="true"
                    />
                    <span>Jadikan Utama</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus ${race.name}`}
                    onClick={() =>
                      onChange({
                        secondaryRaces: secondaryRaces.filter(
                          (r) => r.id !== race.id,
                        ),
                      })
                    }
                    className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-muted hover:text-danger focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {showAddSecondary ? (
          <div className="space-y-3 rounded-xl border border-border bg-surface-2 p-3.5">
            <CustomDropdown
              searchable
              searchPlaceholder="Cari event atau pilih input sendiri..."
              placeholder="Pilih dari event Indonesia atau input sendiri"
              value={secEventPick}
              options={allEventOptions}
              onChange={(val) => {
                setSecEventPick(val);
                if (val !== "__custom__") {
                  const ev = findIndonesianEventById(val);
                  if (ev) {
                    const firstDist = ev.distances[0];
                    setSecName(ev.name);
                    setSecSurface(ev.surface);
                    setSecDistanceKm(
                      firstDist
                        ? Math.round((firstDist.distanceM / 1000) * 10) / 10
                        : 10,
                    );
                    const secResolved = resolveIndonesianEventRaceDate(
                      ev,
                      firstDist?.distanceM,
                      secRole === "promote_main" ? minRaceDateIso : todayIso,
                    );
                    if (secResolved.raceDate) {
                      setSecDate(secResolved.raceDate);
                    }
                  }
                }
              }}
              ariaLabel="Pilih lomba dari daftar event"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sec-race-name"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  Nama Lomba
                </label>
                <input
                  id="sec-race-name"
                  type="text"
                  value={secName}
                  onChange={(e) => setSecName(e.target.value)}
                  placeholder="Mis. Semarang 10K"
                  className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="sec-race-km"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  Jarak (km)
                </label>
                <input
                  id="sec-race-km"
                  type="number"
                  min={3}
                  max={170}
                  step={0.5}
                  value={secDistanceKm}
                  onChange={(e) => setSecDistanceKm(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="sec-race-date"
                className="mb-1 block text-xs font-semibold text-foreground"
              >
                {secRole === "promote_main"
                  ? "Tanggal Lomba Utama Baru"
                  : "Tanggal Lomba Sisipan"}
              </label>
              <DatePicker
                id="sec-race-date"
                minDate={secRole === "promote_main" ? minRaceDateIso : todayIso}
                value={secDate}
                onChange={setSecDate}
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {secondaryRaces.length < 3 ? (
                <>
                  <button
                    type="button"
                    aria-pressed={secRole === "tune_up"}
                    onClick={() => setSecRole("tune_up")}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      secRole === "tune_up"
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface text-foreground hover:bg-surface-3"
                    }`}
                  >
                    Uji Coba (Pengurangan Beban Singkat)
                  </button>
                  <button
                    type="button"
                    aria-pressed={secRole === "fun_run"}
                    onClick={() => setSecRole("fun_run")}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      secRole === "fun_run"
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface text-foreground hover:bg-surface-3"
                    }`}
                  >
                    Lomba Santai
                  </button>
                </>
              ) : null}
              <button
                type="button"
                aria-pressed={
                  secRole === "promote_main" || secondaryRaces.length >= 3
                }
                onClick={() => {
                  setSecRole("promote_main");
                  if (secDate < minRaceDateIso) {
                    setSecDate(minRaceDateIso);
                  }
                }}
                className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  secRole === "promote_main" || secondaryRaces.length >= 3
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border bg-surface text-foreground hover:bg-surface-3"
                }`}
              >
                Jadikan Lomba Utama
              </button>
            </div>

            {secRole === "promote_main" || secondaryRaces.length >= 3 ? (
              <div className="space-y-2 rounded-xl border border-border bg-surface p-3">
                {secEventPick === "__custom__" ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSecSurface("road")}
                      className={`min-h-[40px] cursor-pointer rounded-lg border px-2.5 text-xs font-semibold ${
                        secSurface === "road"
                          ? "border-primary bg-primary text-on-primary"
                          : "border-border bg-surface-2 text-foreground"
                      }`}
                    >
                      Road (Jalan Raya)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSecSurface("trail")}
                      className={`min-h-[40px] cursor-pointer rounded-lg border px-2.5 text-xs font-semibold ${
                        secSurface === "trail"
                          ? "border-primary bg-primary text-on-primary"
                          : "border-border bg-surface-2 text-foreground"
                      }`}
                    >
                      Trail (Lintas Alam)
                    </button>
                  </div>
                ) : null}
                <label className="flex cursor-pointer items-start gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={secDemotePrevious}
                    onChange={(e) => setSecDemotePrevious(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                  />
                  <span>
                    Simpan target lomba pertama sebagai Lomba Uji Coba (jika
                    jaraknya lebih pendek &amp; berjarak aman)
                  </span>
                </label>
              </div>
            ) : null}

            {secError ? (
              <p className="text-xs font-medium text-danger">{secError}</p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowAddSecondary(false);
                  setSecError("");
                }}
                className="min-h-[44px]"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={handleAddSecondaryRace}
                className="min-h-[44px]"
              >
                {secRole === "promote_main" || secondaryRaces.length >= 3
                  ? "Tetapkan Lomba Utama"
                  : "Simpan Lomba"}
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {/* 5. Target Waktu Finis (hanya untuk Road <= 42,2 km sesuai FR-49b) */}
      {supportsTargetTime ? (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <label
                htmlFor="has-target-time"
                className="font-sans text-sm font-semibold text-foreground"
              >
                {copy.targetTimeToggle}
              </label>
              <p className="mt-1 text-xs text-muted">{copy.targetTimeHint}</p>
            </div>
            <input
              id="has-target-time"
              type="checkbox"
              checked={data.hasTargetTime}
              onChange={(e) =>
                onChange({
                  hasTargetTime: e.target.checked,
                  targetTimeS: e.target.checked
                    ? (data.targetTimeS ?? 3_600)
                    : undefined,
                })
              }
              className="mt-1 h-6 w-6 shrink-0 cursor-pointer accent-primary"
            />
          </div>

          {data.hasTargetTime ? (
            <div className="mt-4 border-t border-border pt-4">
              <DurationInputs
                idPrefix="target-time"
                totalSeconds={data.targetTimeS ?? 3_600}
                onChange={(secs) =>
                  onChange({ targetTimeS: Math.max(180, secs) })
                }
                labels={{
                  hours: copy.hoursLabel,
                  minutes: copy.minutesLabel,
                  seconds: copy.secondsLabel,
                }}
              />
            </div>
          ) : null}
        </section>
      ) : (
        <div className="rounded-2xl border border-border bg-surface-2 p-3.5 text-xs leading-relaxed text-muted">
          Untuk medan Trail atau jarak Ultra (&gt; 42,2 km), Cadenza memakai
          panduan Detak Jantung, Skala Usaha, dan Lari Berbasis Waktu — bukan
          target pace lomba jalan raya.
        </div>
      )}
    </div>
  );
}
