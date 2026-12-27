import { AppShell } from "@/components/pwa/app-shell";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProgressCompareLoading() {
  return (
    <AppShell>
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
        <Skeleton className="h-44 w-full rounded-3xl" />
        <Skeleton className="h-56 w-full" />
      </div>
    </AppShell>
  );
}
