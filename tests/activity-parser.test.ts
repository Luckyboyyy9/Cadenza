import { describe, expect, it } from "vitest";
import { FitBaseType, FitEncoder } from "fit-file-parser/encoder";
import { parseSmartwatchActivityFile } from "@/lib/integrations/parsers/activity-parser";

function createSampleFitBuffer(): Buffer {
  const enc = new FitEncoder();
  const fitStart = FitEncoder.toFitTimestamp(
    new Date("2026-12-09T06:00:00.000Z"),
  );

  // Global message 0 = file_id (type=4 activity, manufacturer=1 garmin)
  enc.writeMessage(0, [
    { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 },
    { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 },
  ]);

  // Global message 18 = session (start_time=2, sport=5, total_timer_time=8, total_distance=9, avg_hr=16, total_ascent=22)
  enc.writeMessage(18, [
    { number: 2, size: 4, baseType: FitBaseType.Uint32, value: fitStart },
    { number: 5, size: 1, baseType: FitBaseType.Enum, value: 1 }, // running
    { number: 8, size: 4, baseType: FitBaseType.Uint32, value: 2_400 * 1000 }, // 2400s
    { number: 9, size: 4, baseType: FitBaseType.Uint32, value: 7_500 * 100 }, // 7500m
    { number: 16, size: 1, baseType: FitBaseType.Uint8, value: 154 },
    { number: 22, size: 2, baseType: FitBaseType.Uint16, value: 45 },
  ]);

  return Buffer.from(enc.close());
}

const sampleGpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Garmin Connect" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <trk>
    <type>running</type>
    <trkseg>
      <trkpt lat="-6.200000" lon="106.816666">
        <ele>12</ele>
        <time>2026-12-09T06:00:00Z</time>
        <extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>142</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>
      </trkpt>
      <trkpt lat="-6.200450" lon="106.816666">
        <ele>15</ele>
        <time>2026-12-09T06:00:15Z</time>
        <extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>148</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>
      </trkpt>
    </trkseg>
  </trk>
</gpx>`;

const sampleTcx = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase>
  <Activities>
    <Activity Sport="Running">
      <Id>2026-12-09T06:00:00Z</Id>
      <Lap StartTime="2026-12-09T06:00:00Z">
        <TotalTimeSeconds>1800</TotalTimeSeconds>
        <DistanceMeters>5200</DistanceMeters>
        <Track>
          <Trackpoint>
            <Time>2026-12-09T06:00:00Z</Time>
            <DistanceMeters>0</DistanceMeters>
            <HeartRateBpm><Value>140</Value></HeartRateBpm>
          </Trackpoint>
          <Trackpoint>
            <Time>2026-12-09T06:30:00Z</Time>
            <DistanceMeters>5200</DistanceMeters>
            <HeartRateBpm><Value>152</Value></HeartRateBpm>
          </Trackpoint>
        </Track>
      </Lap>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;

describe("smartwatch activity-parser", () => {
  it("parses binary Garmin .fit files accurately", async () => {
    const buffer = createSampleFitBuffer();
    const parsed = await parseSmartwatchActivityFile({
      filename: "morning-run.fit",
      buffer,
    });

    expect(parsed.provider).toBe("fit_file");
    expect(parsed.distanceM).toBe(7_500);
    expect(parsed.movingTimeS).toBe(2_400);
    expect(parsed.avgHr).toBe(154);
    expect(parsed.elevationM).toBe(45);
    expect(parsed.isRunSport).toBe(true);
    expect(parsed.externalId).toHaveLength(64);
  });

  it("parses .gpx files extracting distance, HR, and elevation without leaking GPS", async () => {
    const parsed = await parseSmartwatchActivityFile({
      filename: "coros-run.gpx",
      buffer: Buffer.from(sampleGpx, "utf8"),
    });

    expect(parsed.provider).toBe("gpx_file");
    expect(parsed.distanceM).toBeGreaterThan(40);
    expect(parsed.movingTimeS).toBe(15);
    expect(parsed.avgHr).toBe(145);
    expect(parsed.elevationM).toBe(3);

    const lowercaseTpx = sampleGpx.replaceAll(
      "TrackPointExtension",
      "TrackpointExtension",
    );
    const parsedLower = await parseSmartwatchActivityFile({
      filename: "coros-lowercase.gpx",
      buffer: Buffer.from(lowercaseTpx, "utf8"),
    });
    expect(parsedLower.avgHr).toBe(145);
  });

  it("parses .tcx files accurately", async () => {
    const parsed = await parseSmartwatchActivityFile({
      filename: "polar-session.tcx",
      buffer: Buffer.from(sampleTcx, "utf8"),
    });

    expect(parsed.provider).toBe("tcx_file");
    expect(parsed.distanceM).toBe(5_200);
    expect(parsed.movingTimeS).toBe(1_800);
    expect(parsed.avgHr).toBe(146);
  });

  it("rejects empty files, unsupported formats, and ignores XML XXE entities safely", async () => {
    await expect(
      parseSmartwatchActivityFile({
        filename: "empty.fit",
        buffer: Buffer.alloc(0),
      }),
    ).rejects.toThrow();

    await expect(
      parseSmartwatchActivityFile({
        filename: "notes.txt",
        buffer: Buffer.from("hello"),
      }),
    ).rejects.toThrow();

    const xxePayload = `<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><gpx><trk><trkseg><trkpt lat="-6.2" lon="106.8"><time>2026-12-09T06:00:00Z</time><name>&xxe;</name></trkpt><trkpt lat="-6.201" lon="106.8"><time>2026-12-09T06:01:00Z</time></trkpt></trkseg></trk></gpx>`;
    await expect(
      parseSmartwatchActivityFile({
        filename: "xxe.gpx",
        buffer: Buffer.from(xxePayload, "utf8"),
      }),
    ).rejects.toThrow(/External entities are not supported/i);
  });
});
