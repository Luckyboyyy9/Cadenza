import { AppShell } from "@/components/pwa/app-shell";
import { TodayPageSkeleton } from "@/components/ui/skeleton";

export default function TodayLoading() {
  return (
    <AppShell>
      <TodayPageSkeleton />
    </AppShell>
  );
}
