import { notFound, redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { fetchSessionDetailBundle } from "@/services/plan-view.service";
import { AppHeader } from "@/components/ui/app-header";
import { BottomNav } from "@/components/ui/bottom-nav";
import { SessionDetailView } from "@/components/training/session-detail-view";

export const dynamic = "force-dynamic";

export default async function SessionDetailPage(props: {
  params: Promise<{ sessionId: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/plan");
  }

  const { sessionId } = await props.params;
  const supabase = await createClient();
  const bundle = await fetchSessionDetailBundle(supabase, user.id, sessionId);

  if (!bundle) {
    notFound();
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-2xl px-4 pt-5 pb-32">
      <AppHeader title="Detail Sesi" />
      <SessionDetailView bundle={bundle} />
      <BottomNav activePath="/plan" />
    </main>
  );
}
