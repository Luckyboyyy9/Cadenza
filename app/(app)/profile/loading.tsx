import { AppShell } from "@/components/pwa/app-shell";
import { ProfilePageSkeleton } from "@/components/ui/skeleton";

export default function ProfileLoading() {
  return (
    <AppShell>
      <ProfilePageSkeleton />
    </AppShell>
  );
}
