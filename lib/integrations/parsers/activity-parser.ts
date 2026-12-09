import FitParser from "fit-file-parser";
import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import { hashSha256Hex } from "@/lib/auth/token-crypto";
import {
  computeAerobicDecoupling,
  extractActivityTelemetrySplits,
  type TelemetrySplitSample,
} from "@/lib/training/match";

export const MAX_ACTIVITY_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const fiveKmSplitSchema = z.object({
  kmLabel: z.string(),
  durationS: z.number().int().positive(),
  paceSecPerKm: z.number().int().positive(),
});

export const telemetrySummarySchema = z.object({
  firstHalfPaceSecPerKm: z.number().int().positive().nullable(),
  secondHalfPaceSecPerKm: z.number().int().positive().nullable(),
  fiveKmSplits: z.array(fiveKmSplitSchema),
  bestEfforts: z.object({
    d5kS: z.number().int().positive().optional(),
    d10kS: z.number().int().positive().optional(),
    d21kS: z.number().int().positive().optional(),
  }),
  hasImpossiblePaceSpike: z.boolean(),
});

export const parsedActivitySchema = z.object({
  provider: z.enum(["fit_file", "gpx_file", "tcx_file"]),
  externalId: z.string().min(8),
  startedAtIso: z.string().datetime(),
  distanceM: z.number().int().min(0).max(300_000),
  movingTimeS: z.number().int().min(1).max(172_800),
  avgHr: z.number().int().min(30).max(240).nullable(),
  elevationM: z.number().min(-500).max(15_000).nullable(),
  aerobicDecouplingPct: z.number().min(-50).max(80).nullable(),
  isRunSport: z.boolean(),
  sampleCount: z.number().int().min(0),
  telemetrySummary: telemetrySummarySchema.nullable().optional(),
});

export type ParsedActivityResult = z.infer<typeof parsedActivitySchema>;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  processEntities: false, // Prevents XXE entity expansion attacks
  removeNSPrefix: true,
  isArray: (tagName) =>
    tagName === "trk" ||
    tagName === "trkseg" ||
    tagName === "trkpt" ||
    tagName === "Activity" ||
    tagName === "Lap" ||
    tagName === "Track" ||
    tagName === "Trackpoint",
});

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function normalizeIsoTimestamp(raw: unknown): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString();
  }
  if (typeof raw === "string" || typeof raw === "number") {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return null;
}

async function parseFitBuffer(
  buffer: Buffer,
  externalId: string,
): Promise<ParsedActivityResult> {
  const parser = new FitParser({
    force: true,
    speedUnit: "m/s",
    lengthUnit: "m",
    mode: "list",
  });

  const fit = await parser.parseAsync(buffer as Buffer<ArrayBuffer>);
  const primarySession = fit.sessions?.[0];
  const records = fit.records ?? [];

  if (!primarySession && records.length === 0) {
    throw new Error("File .fit tidak memiliki data sesi atau rekaman latihan.");
  }

  const sportRaw = String(
    primarySession?.sport ?? fit.sports?.[0]?.sport ?? "running",
  ).toLowerCase();
  const isRunSport =
    sportRaw.includes("run") ||
    sportRaw === "generic" ||
    sportRaw === "walking";

  const startedAtIso =
    normalizeIsoTimestamp(primarySession?.start_time) ??
    normalizeIsoTimestamp(records[0]?.timestamp) ??
    normalizeIsoTimestamp(fit.activity?.timestamp);

  if (!startedAtIso) {
    throw new Error("Timestamp mulai aktivitas tidak ditemukan di file .fit.");
  }

  let distanceM = Math.round(
    toFiniteNumber(primarySession?.total_distance) ?? 0,
  );
  if (distanceM <= 0 && records.length > 0) {
    const lastDist = toFiniteNumber(records[records.length - 1]?.distance);
    if (lastDist && lastDist > 0) distanceM = Math.round(lastDist);
  }

  let movingTimeS = Math.round(
    toFiniteNumber(primarySession?.total_timer_time) ??
      toFiniteNumber(primarySession?.total_elapsed_time) ??
      0,
  );

  const samples: TelemetrySplitSample[] = [];
  let hrSum = 0;
  let hrCount = 0;
  let ascentSum = 0;
  let prevAlt: number | null = null;
  let firstSec: number | null = null;

  for (const rec of records) {
    const iso = normalizeIsoTimestamp(rec.timestamp);
    const sec = iso ? Date.parse(iso) / 1000 : null;
    if (sec !== null && firstSec === null) firstSec = sec;

    const hr = toFiniteNumber(rec.heart_rate);
    if (hr !== null && hr >= 30 && hr <= 240) {
      hrSum += hr;
      hrCount += 1;
    }

    const alt = toFiniteNumber(rec.enhanced_altitude ?? rec.altitude);
    if (alt !== null) {
      if (prevAlt !== null && alt - prevAlt > 0.5) {
        ascentSum += alt - prevAlt;
      }
      prevAlt = alt;
    }

    const speed = toFiniteNumber(rec.enhanced_speed ?? rec.speed);
    if (sec !== null && firstSec !== null && speed !== null) {
      samples.push({
        elapsedSec: sec - firstSec,
        speedMps: speed,
        hr: hr ?? undefined,
      });
    }
  }

  if (movingTimeS <= 0 && samples.length >= 2) {
    movingTimeS = Math.max(
      1,
      Math.round(samples[samples.length - 1].elapsedSec),
    );
  }
  if (movingTimeS <= 0) {
    throw new Error("Durasi latihan di file .fit tidak valid.");
  }

  const sessionAvgHr = toFiniteNumber(primarySession?.avg_heart_rate);
  const avgHr =
    sessionAvgHr !== null && sessionAvgHr >= 30 && sessionAvgHr <= 240
      ? Math.round(sessionAvgHr)
      : hrCount > 0
        ? Math.round(hrSum / hrCount)
        : null;

  const sessionAscent = toFiniteNumber(primarySession?.total_ascent);
  const elevationM =
    sessionAscent !== null
      ? Math.round(sessionAscent * 10) / 10
      : ascentSum > 0
        ? Math.round(ascentSum * 10) / 10
        : null;

  const decoupling = computeAerobicDecoupling(samples);

  return parsedActivitySchema.parse({
    provider: "fit_file",
    externalId,
    startedAtIso,
    distanceM: Math.max(0, distanceM),
    movingTimeS,
    avgHr,
    elevationM,
    aerobicDecouplingPct: decoupling,
    isRunSport,
    sampleCount: records.length,
    telemetrySummary: extractActivityTelemetrySplits(samples),
  });
}

function extractGpxHr(trkpt: Record<string, unknown>): number | null {
  const ext = asRecord(trkpt.extensions);
  if (!ext) return null;
  const direct = toFiniteNumber(ext.hr ?? ext.heartrate);
  if (direct !== null) return direct;
  const tpx = asRecord(ext.TrackPointExtension ?? ext.TrackpointExtension);
  if (tpx) {
    return toFiniteNumber(tpx.hr ?? tpx.heartrate);
  }
  return null;
}

function parseGpxBuffer(
  buffer: Buffer,
  externalId: string,
): ParsedActivityResult {
  const xmlText = buffer.toString("utf8");
  const parsed = asRecord(xmlParser.parse(xmlText));
  const gpx = asRecord(parsed?.gpx);
  const tracks = Array.isArray(gpx?.trk) ? gpx.trk : [];
  if (tracks.length === 0) {
    throw new Error("File .gpx tidak mengandung data track latihan.");
  }

  const firstTrack = asRecord(tracks[0]);
  const sportText = String(firstTrack?.type ?? "running").toLowerCase();
  const isRunSport = !sportText.includes("cycl") && !sportText.includes("swim");

  const points: Array<Record<string, unknown>> = [];
  for (const t of tracks) {
    const tObj = asRecord(t);
    const segs = Array.isArray(tObj?.trkseg) ? tObj.trkseg : [];
    for (const seg of segs) {
      const sObj = asRecord(seg);
      const pts = Array.isArray(sObj?.trkpt) ? sObj.trkpt : [];
      for (const p of pts) {
        const pObj = asRecord(p);
        if (pObj) points.push(pObj);
      }
    }
  }

  if (points.length < 2) {
    throw new Error("File .gpx membutuhkan minimal 2 titik GPS/waktu.");
  }

  let startedAtIso: string | null = null;
  let firstSec: number | null = null;
  let lastSec: number | null = null;
  let totalDistanceM = 0;
  let ascentM = 0;
  let hrSum = 0;
  let hrCount = 0;
  let prevLat: number | null = null;
  let prevLon: number | null = null;
  let prevEle: number | null = null;
  let prevTimeSec: number | null = null;
  const samples: TelemetrySplitSample[] = [];

  for (const pt of points) {
    const lat = toFiniteNumber(pt["@_lat"]);
    const lon = toFiniteNumber(pt["@_lon"]);
    const ele = toFiniteNumber(pt.ele);
    const iso = normalizeIsoTimestamp(pt.time);
    const sec = iso ? Date.parse(iso) / 1000 : null;
    const hr = extractGpxHr(pt);

    if (iso && !startedAtIso) startedAtIso = iso;
    if (sec !== null) {
      if (firstSec === null) firstSec = sec;
      lastSec = sec;
    }

    if (hr !== null && hr >= 30 && hr <= 240) {
      hrSum += hr;
      hrCount += 1;
    }

    let stepDistM = 0;
    if (lat !== null && lon !== null) {
      if (prevLat !== null && prevLon !== null) {
        stepDistM = haversineMeters(prevLat, prevLon, lat, lon);
        if (stepDistM < 150) {
          totalDistanceM += stepDistM;
        }
      }
      prevLat = lat;
      prevLon = lon;
    }

    if (ele !== null) {
      if (prevEle !== null && ele - prevEle > 0.6) {
        ascentM += ele - prevEle;
      }
      prevEle = ele;
    }

    if (
      sec !== null &&
      firstSec !== null &&
      prevTimeSec !== null &&
      sec > prevTimeSec &&
      stepDistM > 0
    ) {
      samples.push({
        elapsedSec: sec - firstSec,
        speedMps: stepDistM / (sec - prevTimeSec),
        hr: hr ?? undefined,
      });
    }
    if (sec !== null) prevTimeSec = sec;
  }

  if (!startedAtIso || firstSec === null || lastSec === null) {
    throw new Error("Timestamp waktu tidak ditemukan di dalam file .gpx.");
  }

  const movingTimeS = Math.max(1, Math.round(lastSec - firstSec));

  return parsedActivitySchema.parse({
    provider: "gpx_file",
    externalId,
    startedAtIso,
    distanceM: Math.round(totalDistanceM),
    movingTimeS,
    avgHr: hrCount > 0 ? Math.round(hrSum / hrCount) : null,
    elevationM: ascentM > 0 ? Math.round(ascentM * 10) / 10 : null,
    aerobicDecouplingPct: computeAerobicDecoupling(samples),
    isRunSport,
    sampleCount: points.length,
    telemetrySummary: extractActivityTelemetrySplits(samples),
  });
}

function parseTcxBuffer(
  buffer: Buffer,
  externalId: string,
): ParsedActivityResult {
  const xmlText = buffer.toString("utf8");
  const parsed = asRecord(xmlParser.parse(xmlText));
  const db = asRecord(parsed?.TrainingCenterDatabase);
  const activitiesContainer = asRecord(db?.Activities);
  const activities = Array.isArray(activitiesContainer?.Activity)
    ? activitiesContainer.Activity
    : [];

  if (activities.length === 0) {
    throw new Error("File .tcx tidak mengandung aktivitas latihan.");
  }

  const activity = asRecord(activities[0])!;
  const sportRaw = String(activity["@_Sport"] ?? "Running").toLowerCase();
  const isRunSport = sportRaw.includes("run") || sportRaw === "other";

  const laps = Array.isArray(activity.Lap) ? activity.Lap : [];
  let lapDistSum = 0;
  let lapTimeSum = 0;
  let lapStartIso: string | null = normalizeIsoTimestamp(activity.Id);

  const trackpoints: Array<Record<string, unknown>> = [];
  for (const lap of laps) {
    const lapObj = asRecord(lap);
    if (!lapObj) continue;
    if (!lapStartIso) {
      lapStartIso = normalizeIsoTimestamp(lapObj["@_StartTime"]);
    }
    lapDistSum += toFiniteNumber(lapObj.DistanceMeters) ?? 0;
    lapTimeSum += toFiniteNumber(lapObj.TotalTimeSeconds) ?? 0;

    const tracks = Array.isArray(lapObj.Track) ? lapObj.Track : [];
    for (const tr of tracks) {
      const trObj = asRecord(tr);
      const tps = Array.isArray(trObj?.Trackpoint) ? trObj.Trackpoint : [];
      for (const tp of tps) {
        const tpObj = asRecord(tp);
        if (tpObj) trackpoints.push(tpObj);
      }
    }
  }

  let firstSec: number | null = null;
  let lastSec: number | null = null;
  let maxTpDist = 0;
  let prevDist = 0;
  let prevSec: number | null = null;
  let prevAlt: number | null = null;
  let ascentM = 0;
  let hrSum = 0;
  let hrCount = 0;
  const samples: TelemetrySplitSample[] = [];

  for (const tp of trackpoints) {
    const iso = normalizeIsoTimestamp(tp.Time);
    const sec = iso ? Date.parse(iso) / 1000 : null;
    if (iso && !lapStartIso) lapStartIso = iso;
    if (sec !== null) {
      if (firstSec === null) firstSec = sec;
      lastSec = sec;
    }

    const dist = toFiniteNumber(tp.DistanceMeters);
    if (dist !== null && dist > maxTpDist) {
      maxTpDist = dist;
    }

    const hrObj = asRecord(tp.HeartRateBpm);
    const hr = toFiniteNumber(hrObj?.Value);
    if (hr !== null && hr >= 30 && hr <= 240) {
      hrSum += hr;
      hrCount += 1;
    }

    const alt = toFiniteNumber(tp.AltitudeMeters);
    if (alt !== null) {
      if (prevAlt !== null && alt - prevAlt > 0.5) {
        ascentM += alt - prevAlt;
      }
      prevAlt = alt;
    }

    if (
      sec !== null &&
      firstSec !== null &&
      prevSec !== null &&
      sec > prevSec &&
      dist !== null &&
      dist > prevDist
    ) {
      samples.push({
        elapsedSec: sec - firstSec,
        speedMps: (dist - prevDist) / (sec - prevSec),
        hr: hr ?? undefined,
      });
    }
    if (sec !== null) prevSec = sec;
    if (dist !== null) prevDist = dist;
  }

  if (!lapStartIso) {
    throw new Error("Timestamp aktivitas tidak ditemukan pada file .tcx.");
  }

  const distanceM = Math.round(lapDistSum > 0 ? lapDistSum : maxTpDist);
  const movingTimeS = Math.max(
    1,
    Math.round(
      lapTimeSum > 0
        ? lapTimeSum
        : firstSec !== null && lastSec !== null
          ? Math.max(1, lastSec - firstSec)
          : 0,
    ),
  );

  return parsedActivitySchema.parse({
    provider: "tcx_file",
    externalId,
    startedAtIso: lapStartIso,
    distanceM,
    movingTimeS,
    avgHr: hrCount > 0 ? Math.round(hrSum / hrCount) : null,
    elevationM: ascentM > 0 ? Math.round(ascentM * 10) / 10 : null,
    aerobicDecouplingPct: computeAerobicDecoupling(samples),
    isRunSport,
    sampleCount: trackpoints.length,
    telemetrySummary: extractActivityTelemetrySplits(samples),
  });
}

export async function parseSmartwatchActivityFile(options: {
  filename: string;
  buffer: Buffer;
}): Promise<ParsedActivityResult> {
  const { filename, buffer } = options;

  if (buffer.length === 0) {
    throw new Error("File aktivitas kosong.");
  }
  if (buffer.length > MAX_ACTIVITY_FILE_BYTES) {
    throw new Error("Ukuran file melebihi batas maksimum 10 MB.");
  }

  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const externalId = hashSha256Hex(buffer);

  if (ext === "fit") {
    return parseFitBuffer(buffer, externalId);
  }
  if (ext === "gpx") {
    return parseGpxBuffer(buffer, externalId);
  }
  if (ext === "tcx") {
    return parseTcxBuffer(buffer, externalId);
  }

  throw new Error(
    "Format file tidak didukung. Gunakan file .fit, .gpx, atau .tcx dari jam tanganmu.",
  );
}
