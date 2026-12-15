"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/toast";

const CLIENT_CHECK_THROTTLE_MS = 60_000;
const FOREGROUND_POLL_MS = 180_000;
let lastClientSyncTriggerMs = 0;

interface IntervalsAutoSyncTriggerProps {
  enabled: boolean;
}

/**
 * Triggers non-blocking Intervals.icu sync and telemetry backfill on mount,
 * window focus, PWA resume (visibilitychange), and gentle foreground polling
 * so newly finished Garmin/COROS runs sync automatically without manual clicks.
 */
export function IntervalsAutoSyncTrigger({
  enabled,
}: IntervalsAutoSyncTriggerProps) {
  const router = useRouter();
  const inFlightRef = React.useRef(false);

  React.useEffect(() => {
    if (!enabled) return;

    let unmounted = false;
    let activeController: AbortController | null = null;

    const triggerSync = (forceCheck = false) => {
      if (unmounted || inFlightRef.current) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }

      const now = Date.now();
      if (
        !forceCheck &&
        now - lastClientSyncTriggerMs < CLIENT_CHECK_THROTTLE_MS
      ) {
        return;
      }
      if (forceCheck && now - lastClientSyncTriggerMs < 20_000) {
        return;
      }

      lastClientSyncTriggerMs = now;
      inFlightRef.current = true;
      activeController = new AbortController();

      fetch("/api/integrations/intervals/auto-sync", {
        method: "POST",
        signal: activeController.signal,
      })
        .then(async (res) => {
          if (!res.ok) return null;
          return (await res.json()) as {
            newlyImportedCount?: number;
            latestNewDistanceM?: number | null;
            latestMatchedTitle?: string | null;
            telemetryUpdatedCount?: number;
          };
        })
        .then((data) => {
          if (!data || unmounted) return;
          const imported = data.newlyImportedCount ?? 0;
          const enriched = data.telemetryUpdatedCount ?? 0;

          if (imported > 0) {
            const distSuffix = data.latestNewDistanceM
              ? ` (${(data.latestNewDistanceM / 1000).toFixed(1).replace(".", ",")} km)`
              : "";
            const matchSuffix = data.latestMatchedTitle
              ? ` Cocok ke sesi ${data.latestMatchedTitle}.`
              : "";
            toast.success(
              `Hasil lari baru${distSuffix} otomatis masuk dari jam tangan!${matchSuffix}`,
            );
            router.refresh();
          } else if (enriched > 0) {
            router.refresh();
          }
        })
        .catch(() => {
          // Ignore abort / offline network errors cleanly
        })
        .finally(() => {
          inFlightRef.current = false;
        });
    };

    triggerSync(false);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        triggerSync(false);
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    const intervalId = window.setInterval(
      () => triggerSync(false),
      FOREGROUND_POLL_MS,
    );

    return () => {
      unmounted = true;
      activeController?.abort();
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [enabled, router]);

  return null;
}
