import { AppShell } from "@/components/pwa/app-shell";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProgressMilestonesLoading() {
  return (
    <AppShell>
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-44 w-full rounded-3xl" />
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    </AppShell>
  );
}
