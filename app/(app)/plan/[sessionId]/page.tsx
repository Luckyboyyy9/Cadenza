import { notFound, redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { fetchSessionDetailBundle } from "@/services/plan-view.service";
import { AppShell } from "@/components/pwa/app-shell";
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
    <AppShell>
      <AppHeader title="Detail Sesi" />
      <SessionDetailView
        key={`${bundle.session.id}-${bundle.session.status}-${bundle.logs.length}`}
        userId={user.id}
        bundle={bundle}
      />
      <BottomNav activePath="/plan" />
    </AppShell>
  );
}
