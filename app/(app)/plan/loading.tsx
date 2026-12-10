import { AppShell } from "@/components/pwa/app-shell";
import { PlanPageSkeleton } from "@/components/ui/skeleton";

export default function PlanLoading() {
  return (
    <AppShell>
      <PlanPageSkeleton />
    </AppShell>
  );
}
