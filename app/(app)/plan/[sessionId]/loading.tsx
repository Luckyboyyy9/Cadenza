import { AppShell } from "@/components/pwa/app-shell";
import { SessionDetailPageSkeleton } from "@/components/ui/skeleton";

export default function SessionDetailLoading() {
  return (
    <AppShell>
      <SessionDetailPageSkeleton />
    </AppShell>
  );
}
