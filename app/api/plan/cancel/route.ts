import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { archiveActivePlanAndGoal } from "@/services/onboarding.service";

export async function POST() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi berakhir. Silakan masuk kembali." },
      { status: 401 },
    );
  }

  const supabase = await createClient();

  try {
    await archiveActivePlanAndGoal(supabase, user.id);
    revalidatePath("/today");
    revalidatePath("/plan");
    revalidatePath("/progress");
    revalidatePath("/profile");
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal membatalkan rencana latihan aktif.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
