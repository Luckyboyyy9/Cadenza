import { AppShell } from "@/components/pwa/app-shell";
import { AppHeader } from "@/components/ui/app-header";
import { OfflinePlanViewer } from "@/components/pwa/offline-plan-viewer";

export default function OfflinePage() {
  return (
    <AppShell>
      <AppHeader title="Akses Offline" />
      <OfflinePlanViewer />
    </AppShell>
  );
}
