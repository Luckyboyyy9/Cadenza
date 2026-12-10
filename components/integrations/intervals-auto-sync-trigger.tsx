"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/toast";

const CLIENT_CHECK_THROTTLE_MS = 120_000;
let lastClientSyncTriggerMs = 0;

interface IntervalsAutoSyncTriggerProps {
  enabled: boolean;
}

/**
 * Triggers non-blocking Intervals.icu sync and telemetry backfill after page hydration
 * so /today and /progress never wait on external smartwatch APIs during navigation.
 */
export function IntervalsAutoSyncTrigger({
  enabled,
}: IntervalsAutoSyncTriggerProps) {
  const router = useRouter();

  React.useEffect(() => {
    if (!enabled) return;
    const now = Date.now();
    if (now - lastClientSyncTriggerMs < CLIENT_CHECK_THROTTLE_MS) {
      return;
    }
    lastClientSyncTriggerMs = now;

    const controller = new AbortController();
    fetch("/api/integrations/intervals/auto-sync", {
      method: "POST",
      signal: controller.signal,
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
        if (!data) return;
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
            `Hasil lari baru${distSuffix} otomatis disinkronkan dari smartwatch!${matchSuffix}`,
          );
          router.refresh();
        } else if (enriched > 0) {
          router.refresh();
        }
      })
      .catch(() => {
        // Ignore abort / offline network errors cleanly
      });

    return () => controller.abort();
  }, [enabled, router]);

  return null;
}
