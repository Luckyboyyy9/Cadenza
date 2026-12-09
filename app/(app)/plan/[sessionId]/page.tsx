import { notFound, redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  getSessionHeartRateTarget,
  resolveTrainingZones,
} from "@/lib/training/zones";
import { fetchSessionDetailBundle } from "@/services/plan-view.service";
import { AppShell } from "@/components/pwa/app-shell";
import { AppHeader } from "@/components/ui/app-header";
import { BottomNav } from "@/components/ui/bottom-nav";
import { SessionDetailView } from "@/components/training/session-detail-view";

export const dynamic = "force-dynamic";

export default async function SessionDetailPage(props: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ log?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/plan");
  }

  const [{ sessionId }, searchParams] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  const supabase = await createClient();
  const [bundle, { data: intervalsRow }] = await Promise.all([
    fetchSessionDetailBundle(supabase, user.id, sessionId),
    supabase
      .from("integrations")
      .select("id")
      .eq("user_id", user.id)
      .eq("provider", "intervals_icu")
      .eq("status", "active")
      .maybeSingle(),
  ]);

  if (!bundle) {
    notFound();
  }

  const trainingZones = resolveTrainingZones({
    goal: bundle.goal
      ? {
          distanceM: bundle.goal.distanceM,
          targetTimeS: bundle.goal.targetTimeS ?? undefined,
        }
      : undefined,
    hrMax: bundle.userHr?.hrMax ?? undefined,
    hrRest: bundle.userHr?.hrRest ?? undefined,
    customHrZones: bundle.userHr?.hrZones,
    hrZonesSource: bundle.userHr?.hrZonesSource,
  });
  const hrTarget = getSessionHeartRateTarget(
    bundle.session.type,
    trainingZones,
  );

  return (
    <AppShell>
      <AppHeader title="Detail Sesi" />
      <SessionDetailView
        key={`${bundle.session.id}-${bundle.session.status}-${bundle.logs.length}`}
        userId={user.id}
        bundle={bundle}
        hrTarget={hrTarget}
        intervalsConnected={Boolean(intervalsRow)}
        initialOpenLog={searchParams.log === "1"}
      />
      <BottomNav activePath="/plan" />
    </AppShell>
  );
}
