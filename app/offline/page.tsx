import { AppHeader } from "@/components/ui/app-header";
import { OfflinePlanViewer } from "@/components/pwa/offline-plan-viewer";

export default function OfflinePage() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-xl px-4 pt-6 pb-16">
      <AppHeader title="Akses Offline" />
      <OfflinePlanViewer />
    </main>
  );
}
