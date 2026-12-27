import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { fetchCoachChatState } from "@/services/coach-chat.service";
import { InteractiveCoachView } from "@/components/coach/interactive-coach-view";
import { AppShell } from "@/components/pwa/app-shell";
import { AppHeader } from "@/components/ui/app-header";

export const dynamic = "force-dynamic";

export default async function CoachPage(props: {
  searchParams: Promise<{ sessionId?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/coach");
  }

  const sp = await props.searchParams;
  const sessionId =
    sp.sessionId &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      sp.sessionId,
    )
      ? sp.sessionId
      : null;

  const supabase = await createClient();
  const initialOverview = await fetchCoachChatState({
    supabase,
    userId: user.id,
    sessionId,
  });

  return (
    <AppShell>
      <AppHeader
        title="Coach AI Interaktif"
        subtitle="Tanya-jawab kontekstual berbasis data latihan terizinkan"
      />
      <InteractiveCoachView initialOverview={initialOverview} />
    </AppShell>
  );
}
