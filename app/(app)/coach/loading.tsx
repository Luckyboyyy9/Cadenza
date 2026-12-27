import { AppShell } from "@/components/pwa/app-shell";
import { AppHeader } from "@/components/ui/app-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function CoachLoading() {
  return (
    <AppShell>
      <AppHeader
        title="Coach AI Interaktif"
        subtitle="Memuat konteks latihan dan riwayat percakapan..."
      />
      <div className="space-y-6 pb-8" aria-busy="true">
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-6">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-7 w-72" />
          <Skeleton className="h-4 w-full" />
        </div>
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </AppShell>
  );
}
