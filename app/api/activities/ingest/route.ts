import { NextResponse } from "next/server";
import { z } from "zod";
import { hashSha256Hex } from "@/lib/auth/token-crypto";
import { createAdminClient } from "@/lib/db/admin";
import { validateIngestAntiReplayHeaders } from "@/lib/integrations/ingest-replay";
import { MAX_ACTIVITY_FILE_BYTES } from "@/lib/integrations/parsers/activity-parser";
import {
  importUploadedActivityFile,
  notifyNewActivityReceived,
  upsertActivityAndMatch,
} from "@/services/activity-import.service";
import { evaluateAndApplyAdaptation } from "@/services/adaptation.service";

const jsonIngestSchema = z.object({
  provider: z.enum(["garmin", "coros", "apple_health"]).default("apple_health"),
  externalId: z.string().min(2).max(160),
  startedAtIso: z.string().datetime(),
  distanceM: z.number().int().min(0).max(300_000),
  movingTimeS: z.number().int().min(1).max(172_800),
  avgHr: z.number().int().min(30).max(240).nullable().optional(),
  elevationM: z.number().min(-500).max(15_000).nullable().optional(),
  aerobicDecouplingPct: z.number().min(-50).max(80).nullable().optional(),
  isRunSport: z.boolean().default(true),
});

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader);
  const rawToken = match?.[1]?.trim();

  if (!rawToken || rawToken.length < 16) {
    return NextResponse.json(
      { error: "Bearer token sinkronisasi tidak ditemukan." },
      { status: 401 },
    );
  }

  const strictReplay =
    (process.env.CADENZA_STRICT_INGEST_REPLAY ?? "").trim().toLowerCase() ===
    "true";

  const replayCheck = validateIngestAntiReplayHeaders({
    timestampHeader: request.headers.get("x-cadenza-timestamp"),
    nonceHeader: request.headers.get("x-cadenza-nonce"),
    strictMode: strictReplay,
  });

  if (!replayCheck.ok) {
    return NextResponse.json(
      { error: replayCheck.error },
      { status: replayCheck.status },
    );
  }

  const admin = createAdminClient();
  const tokenHash = hashSha256Hex(rawToken);

  const { data: integration } = await admin
    .from("integrations")
    .select("id, user_id, status")
    .eq("provider", "garmin")
    .eq("external_user_id", tokenHash)
    .eq("status", "active")
    .maybeSingle();

  if (!integration) {
    return NextResponse.json(
      { error: "Token sinkronisasi tidak valid atau sudah dicabut." },
      { status: 401 },
    );
  }

  if (
    replayCheck.usedReplayHeaders &&
    replayCheck.nonceHash &&
    replayCheck.expiresAtIso
  ) {
    const nowIso = new Date().toISOString();
    await admin
      .from("watch_ingest_nonces")
      .delete()
      .eq("user_id", integration.user_id)
      .lte("expires_at", nowIso);

    const { error: nonceErr } = await admin.from("watch_ingest_nonces").insert({
      user_id: integration.user_id,
      nonce_hash: replayCheck.nonceHash,
      expires_at: replayCheck.expiresAtIso,
    });

    if (nonceErr) {
      return NextResponse.json(
        {
          error:
            "Nonce anti-replay sudah pernah dipakai (permintaan duplikat ditolak).",
        },
        { status: 409 },
      );
    }
  }

  const contentType = request.headers.get("content-type") ?? "";

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Field 'file' wajib berisi berkas .fit, .gpx, atau .tcx." },
          { status: 400 },
        );
      }
      if (file.size > MAX_ACTIVITY_FILE_BYTES) {
        return NextResponse.json(
          { error: "Ukuran file melebihi batas 10 MB." },
          { status: 400 },
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const res = await importUploadedActivityFile({
        supabase: admin,
        userId: integration.user_id,
        filename: file.name,
        buffer,
      });

      await Promise.all([
        admin
          .from("integrations")
          .update({
            last_synced_at: new Date().toISOString(),
            last_sync_error: null,
          })
          .eq("id", integration.id)
          .eq("user_id", integration.user_id),
        evaluateAndApplyAdaptation({
          supabase: admin,
          userId: integration.user_id,
        }).catch(() => {}),
        notifyNewActivityReceived({
          supabase: admin,
          userId: integration.user_id,
          result: res,
        }),
      ]);

      return NextResponse.json({
        ok: true,
        replayProtected: replayCheck.usedReplayHeaders,
        ...res,
      });
    }

    const body = await request.json();
    const parsed = jsonIngestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Payload aktivitas tidak valid.",
        },
        { status: 400 },
      );
    }

    const res = await upsertActivityAndMatch({
      supabase: admin,
      userId: integration.user_id,
      activity: {
        provider: parsed.data.provider,
        externalId: parsed.data.externalId,
        startedAtIso: parsed.data.startedAtIso,
        distanceM: parsed.data.distanceM,
        movingTimeS: parsed.data.movingTimeS,
        avgHr: parsed.data.avgHr ?? null,
        elevationM: parsed.data.elevationM ?? null,
        aerobicDecouplingPct: parsed.data.aerobicDecouplingPct ?? null,
        isRunSport: parsed.data.isRunSport,
      },
    });

    await Promise.all([
      admin
        .from("integrations")
        .update({
          last_synced_at: new Date().toISOString(),
          last_sync_error: null,
        })
        .eq("id", integration.id)
        .eq("user_id", integration.user_id),
      evaluateAndApplyAdaptation({
        supabase: admin,
        userId: integration.user_id,
      }).catch(() => {}),
      notifyNewActivityReceived({
        supabase: admin,
        userId: integration.user_id,
        result: res,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      replayProtected: replayCheck.usedReplayHeaders,
      ...res,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memproses data latihan smartwatch.",
      },
      { status: 400 },
    );
  }
}
