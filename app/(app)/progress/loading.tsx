import { AppShell } from "@/components/pwa/app-shell";
import { ProgressPageSkeleton } from "@/components/ui/skeleton";

export default function ProgressLoading() {
  return (
    <AppShell>
      <ProgressPageSkeleton />
    </AppShell>
  );
}
