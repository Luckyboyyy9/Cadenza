"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";

interface ProgressSubnavProps {
  active: "overview" | "races";
  raceCount?: number;
}

export function ProgressSubnav({ active, raceCount = 0 }: ProgressSubnavProps) {
  const router = useRouter();

  const options = React.useMemo(
    () =>
      [
        { value: "overview" as const, label: "Ringkasan Latihan" },
        {
          value: "races" as const,
          label: raceCount > 0 ? `Rekap Lomba (${raceCount})` : "Rekap Lomba",
        },
      ] as const,
    [raceCount],
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <SegmentedTabs
        layoutGroupId="cadenza-progress-subnav"
        ariaLabel="Sub-menu halaman Progres"
        value={active}
        options={options}
        onChange={(next) => {
          if (next === active) return;
          router.push(next === "races" ? "/progress/races" : "/progress");
        }}
      />
    </div>
  );
}
