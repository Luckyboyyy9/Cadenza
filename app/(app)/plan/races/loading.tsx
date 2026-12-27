import { AppShell } from "@/components/pwa/app-shell";
import { Skeleton } from "@/components/ui/skeleton";

export default function PlanRacesLoading() {
  return (
    <AppShell>
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-44 w-full rounded-3xl" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    </AppShell>
  );
}
