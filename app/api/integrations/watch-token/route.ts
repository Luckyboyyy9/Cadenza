import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  generatePersonalWatchSyncToken,
  revokePersonalWatchSyncToken,
} from "@/services/activity-import.service";

export async function POST() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createClient();
    const { rawToken } = await generatePersonalWatchSyncToken({
      supabase,
      userId: user.id,
    });
    return NextResponse.json({ ok: true, token: rawToken });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal membuat token sinkronisasi.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  await revokePersonalWatchSyncToken({
    supabase,
    userId: user.id,
  });

  return NextResponse.json({ ok: true });
}
