import { AppShell } from "@/components/pwa/app-shell";
import { ProgressPageSkeleton } from "@/components/ui/skeleton";

export default function RaceRecapLoading() {
  return (
    <AppShell>
      <ProgressPageSkeleton />
    </AppShell>
  );
}
