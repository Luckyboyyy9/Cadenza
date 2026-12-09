import { FitBaseType, FitEncoder } from "fit-file-parser/encoder";
import type { SessionStep, SessionType } from "@/types/training";

export interface ExportableSessionWorkout {
  id: string;
  date: string;
  type: SessionType;
  title: string;
  purpose: string;
  plannedDistanceM: number | null;
  plannedDurationS: number | null;
  targetPaceLowS: number | null;
  targetPaceHighS: number | null;
  targetRpe: number | null;
  structure: SessionStep[];
}

interface FlatFitStep {
  name: string;
  durationType: number; // 0=time(ms), 1=distance(cm), 5=open, 6=repeat_until_steps_cmplt
  durationValue: number;
  targetType: number; // 0=speed(mm/s), 2=open
  targetValue: number;
  customLow: number;
  customHigh: number;
  intensity: number; // 0=active, 1=rest, 2=warmup, 3=cooldown, 4=recovery
}

function toFixedAsciiStringBytes(text: string, width: number): Uint8Array {
  const bytes = new Uint8Array(width);
  const encoded = new TextEncoder().encode(
    text
      .normalize("NFKD")
      .replace(/[^\x20-\x7E]/g, "")
      .trim(),
  );
  const copyLen = Math.min(width - 1, encoded.length);
  bytes.set(encoded.subarray(0, copyLen), 0);
  bytes[copyLen] = 0;
  return bytes;
}

function speedMmPerSecFromPace(secPerKm: number): number {
  const clamped = Math.max(120, Math.min(900, secPerKm));
  return Math.round(1_000_000 / clamped);
}

function inferStepIntensity(
  step: SessionStep,
  index: number,
  total: number,
): number {
  const lower = step.label.toLowerCase();
  if (lower.includes("pemanasan") || lower.includes("warm")) return 2;
  if (lower.includes("pendinginan") || lower.includes("cool")) return 3;
  if (step.zone === "recovery" || lower.includes("pemulihan")) return 4;
  if (index === 0 && total > 2) return 2;
  if (index === total - 1 && total > 2) return 3;
  return 0;
}

function flattenSessionToFitSteps(
  session: ExportableSessionWorkout,
): FlatFitStep[] {
  const rawSteps: SessionStep[] =
    session.structure.length > 0
      ? session.structure
      : [
          {
            label: session.title,
            distanceM: session.plannedDistanceM ?? undefined,
            durationSec: session.plannedDurationS ?? 1800,
            zone: "easy",
            targetPaceLowS: session.targetPaceLowS ?? undefined,
            targetPaceHighS: session.targetPaceHighS ?? undefined,
          },
        ];

  const flat: FlatFitStep[] = [];

  rawSteps.forEach((step, idx) => {
    const startIdx = flat.length;
    const durationType =
      step.distanceM && step.distanceM > 0
        ? 1
        : step.durationSec && step.durationSec > 0
          ? 0
          : 5;
    const durationValue =
      durationType === 1
        ? Math.round((step.distanceM ?? 0) * 100)
        : durationType === 0
          ? Math.round((step.durationSec ?? 0) * 1000)
          : 0;

    const fastPace = step.targetPaceLowS ?? session.targetPaceLowS ?? null;
    const slowPace = step.targetPaceHighS ?? session.targetPaceHighS ?? null;
    const hasPaceTarget =
      step.zone !== "strength" &&
      step.zone !== "mobility" &&
      fastPace !== null &&
      slowPace !== null &&
      fastPace > 0 &&
      slowPace > 0;

    // Speed order in FIT: low is slower m/s (larger sec/km), high is faster m/s (smaller sec/km)
    const customLow = hasPaceTarget
      ? speedMmPerSecFromPace(Math.max(fastPace, slowPace))
      : 0;
    const customHigh = hasPaceTarget
      ? speedMmPerSecFromPace(Math.min(fastPace, slowPace))
      : 0;

    flat.push({
      name: step.label,
      durationType,
      durationValue,
      targetType: hasPaceTarget ? 0 : 2,
      targetValue: 0,
      customLow,
      customHigh,
      intensity: inferStepIntensity(step, idx, rawSteps.length),
    });

    if (step.repeats && step.repeats > 1) {
      if (step.recoverySec && step.recoverySec > 0) {
        flat.push({
          name: "Pemulihan",
          durationType: 0,
          durationValue: Math.round(step.recoverySec * 1000),
          targetType: 2,
          targetValue: 0,
          customLow: 0,
          customHigh: 0,
          intensity: 4,
        });
      }
      flat.push({
        name: `Ulang ${step.repeats}x`,
        durationType: 6, // repeat_until_steps_cmplt
        durationValue: startIdx,
        targetType: 2,
        targetValue: step.repeats,
        customLow: 0,
        customHigh: 0,
        intensity: 0,
      });
    }
  });

  return flat.slice(0, 50);
}

/**
 * Generates a compliant binary Garmin/COROS FIT workout file (`file_type = 5`).
 */
export function encodeWorkoutFitBuffer(
  session: ExportableSessionWorkout,
  createdAt: Date = new Date(),
): Uint8Array {
  const encoder = new FitEncoder();
  const steps = flattenSessionToFitSteps(session);

  // Message 0: file_id (type=5 => workout)
  encoder.writeMessage(
    0,
    [
      { number: 0, size: 1, baseType: FitBaseType.Enum, value: 5 },
      { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 },
      { number: 2, size: 2, baseType: FitBaseType.Uint16, value: 1 },
      { number: 3, size: 4, baseType: FitBaseType.Uint32z, value: 20261209 },
      {
        number: 4,
        size: 4,
        baseType: FitBaseType.Uint32,
        value: FitEncoder.toFitTimestamp(createdAt),
      },
    ],
    0,
  );

  // Message 26: workout header (sport=1 => running)
  const nameBytes = toFixedAsciiStringBytes(`Cadenza ${session.title}`, 32);
  encoder.writeMessage(
    26,
    [
      { number: 4, size: 1, baseType: FitBaseType.Enum, value: 1 },
      { number: 5, size: 4, baseType: FitBaseType.Uint32z, value: 32 },
      { number: 6, size: 2, baseType: FitBaseType.Uint16, value: steps.length },
      {
        number: 8,
        size: nameBytes.byteLength,
        baseType: FitBaseType.String,
        value: nameBytes,
      },
    ],
    1,
  );

  // Message 27: workout_step (fixed 24-byte name width so all steps share local def 2)
  steps.forEach((step, idx) => {
    const stepNameBytes = toFixedAsciiStringBytes(step.name, 24);
    encoder.writeMessage(
      27,
      [
        { number: 254, size: 2, baseType: FitBaseType.Uint16, value: idx },
        {
          number: 0,
          size: 24,
          baseType: FitBaseType.String,
          value: stepNameBytes,
        },
        {
          number: 1,
          size: 1,
          baseType: FitBaseType.Enum,
          value: step.durationType,
        },
        {
          number: 2,
          size: 4,
          baseType: FitBaseType.Uint32,
          value: step.durationValue,
        },
        {
          number: 3,
          size: 1,
          baseType: FitBaseType.Enum,
          value: step.targetType,
        },
        {
          number: 4,
          size: 4,
          baseType: FitBaseType.Uint32,
          value: step.targetValue,
        },
        {
          number: 5,
          size: 4,
          baseType: FitBaseType.Uint32,
          value: step.customLow,
        },
        {
          number: 6,
          size: 4,
          baseType: FitBaseType.Uint32,
          value: step.customHigh,
        },
        {
          number: 7,
          size: 1,
          baseType: FitBaseType.Enum,
          value: step.intensity,
        },
      ],
      2,
    );
  });

  return encoder.close();
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function inferStepDurationSeconds(
  step: SessionStep,
  fallbackPaceSecPerKm: number,
): number {
  if (step.durationSec && step.durationSec > 0) {
    return Math.round(step.durationSec);
  }
  if (step.distanceM && step.distanceM > 0) {
    const pace =
      step.targetPaceLowS && step.targetPaceHighS
        ? (step.targetPaceLowS + step.targetPaceHighS) / 2
        : fallbackPaceSecPerKm;
    return Math.max(30, Math.round((step.distanceM / 1000) * pace));
  }
  return 600;
}

function paceRatioPower(
  step: SessionStep,
  fallbackLow?: number | null,
  fallbackHigh?: number | null,
): number {
  const low = step.targetPaceLowS ?? fallbackLow;
  const high = step.targetPaceHighS ?? fallbackHigh;
  if (!low || !high) return 0.72;
  const midPace = (low + high) / 2;
  // Normalize roughly around threshold pace (~285 s/km) into [0.55..1.15]
  return Math.max(
    0.55,
    Math.min(1.15, Math.round((285 / midPace) * 100) / 100),
  );
}

/**
 * Generates a structured `.zwo` workout XML compatible with Zwift, Intervals.icu,
 * and several GPS watch import bridges.
 */
export function buildZwoXml(session: ExportableSessionWorkout): string {
  const fallbackPace =
    session.targetPaceLowS && session.targetPaceHighS
      ? (session.targetPaceLowS + session.targetPaceHighS) / 2
      : 340;
  const steps =
    session.structure.length > 0
      ? session.structure
      : [
          {
            label: session.title,
            distanceM: session.plannedDistanceM ?? undefined,
            durationSec: session.plannedDurationS ?? 1800,
            zone: "easy" as const,
            targetPaceLowS: session.targetPaceLowS ?? undefined,
            targetPaceHighS: session.targetPaceHighS ?? undefined,
          },
        ];

  const blocks = steps.map((step, idx) => {
    const durS = inferStepDurationSeconds(step, fallbackPace);
    const power = paceRatioPower(
      step,
      session.targetPaceLowS,
      session.targetPaceHighS,
    );
    const lower = step.label.toLowerCase();

    if (step.repeats && step.repeats > 1) {
      const recS = Math.max(30, Math.round(step.recoverySec ?? 60));
      return `    <IntervalsT Repeat="${step.repeats}" OnDuration="${durS}" OffDuration="${recS}" OnPower="${power}" OffPower="0.62" />`;
    }
    if (lower.includes("pemanasan") || (idx === 0 && steps.length > 2)) {
      return `    <Warmup Duration="${durS}" PowerLow="0.58" PowerHigh="0.72" />`;
    }
    if (
      lower.includes("pendinginan") ||
      (idx === steps.length - 1 && steps.length > 2)
    ) {
      return `    <Cooldown Duration="${durS}" PowerLow="0.70" PowerHigh="0.55" />`;
    }
    return `    <SteadyState Duration="${durS}" Power="${power}" />`;
  });

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<workout_file>`,
    `  <author>Cadenza</author>`,
    `  <name>${escapeXml(session.title)}</name>`,
    `  <description>${escapeXml(session.purpose)}</description>`,
    `  <sportType>run</sportType>`,
    `  <workout>`,
    ...blocks,
    `  </workout>`,
    `</workout_file>`,
    "",
  ].join("\n");
}
