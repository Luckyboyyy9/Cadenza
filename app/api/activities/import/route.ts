import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { MAX_ACTIVITY_FILE_BYTES } from "@/lib/integrations/parsers/activity-parser";
import { importUploadedActivityFile } from "@/services/activity-import.service";

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi berakhir. Silakan masuk kembali." },
      { status: 401 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Format unggahan harus multipart/form-data." },
      { status: 400 },
    );
  }

  const fileEntries = [
    ...formData.getAll("files"),
    ...formData.getAll("file"),
  ].filter((item): item is File => item instanceof File);

  if (fileEntries.length === 0) {
    return NextResponse.json(
      { error: "Pilih minimal satu file .fit, .gpx, atau .tcx." },
      { status: 400 },
    );
  }

  if (fileEntries.length > 10) {
    return NextResponse.json(
      { error: "Maksimum 10 file per unggahan." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const imported: Array<{
    filename: string;
    activityId: string;
    distanceM: number;
    movingTimeS: number;
    avgHr: number | null;
    trimp: number | null;
    aerobicDecouplingPct: number | null;
    matchedSessionId: string | null;
    matchedSessionTitle: string | null;
  }> = [];
  const errors: Array<{ filename: string; error: string }> = [];

  for (const file of fileEntries) {
    if (file.size > MAX_ACTIVITY_FILE_BYTES) {
      errors.push({
        filename: file.name,
        error: "Ukuran file melebihi batas 10 MB.",
      });
      continue;
    }

    try {
      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const res = await importUploadedActivityFile({
        supabase,
        userId: user.id,
        filename: file.name,
        buffer,
      });
      imported.push({
        filename: file.name,
        activityId: res.activityId,
        distanceM: res.distanceM,
        movingTimeS: res.movingTimeS,
        avgHr: res.avgHr,
        trimp: res.trimp,
        aerobicDecouplingPct: res.aerobicDecouplingPct,
        matchedSessionId: res.matchedSessionId,
        matchedSessionTitle: res.matchedSessionTitle,
      });
    } catch (err: unknown) {
      errors.push({
        filename: file.name,
        error:
          err instanceof Error
            ? err.message
            : "File gagal dibaca atau format tidak sesuai.",
      });
    }
  }

  if (imported.length === 0 && errors.length > 0) {
    return NextResponse.json(
      {
        error: errors[0].error,
        imported,
        errors,
      },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    imported,
    errors,
  });
}
