"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";

interface ProgressSubnavProps {
  active: "overview" | "compare" | "races" | "milestones";
  raceCount?: number;
  milestoneCount?: number;
}

export function ProgressSubnav({
  active,
  raceCount = 0,
  milestoneCount = 0,
}: ProgressSubnavProps) {
  const router = useRouter();

  const options = React.useMemo(
    () =>
      [
        { value: "overview" as const, label: "Ringkasan" },
        { value: "compare" as const, label: "Bandingkan Sesi" },
        {
          value: "races" as const,
          label: raceCount > 0 ? `Rekap Lomba (${raceCount})` : "Rekap Lomba",
        },
        {
          value: "milestones" as const,
          label:
            milestoneCount > 0
              ? `Pencapaian (${milestoneCount})`
              : "Pencapaian",
        },
      ] as const,
    [raceCount, milestoneCount],
  );

  const handleChange = (
    next: "overview" | "compare" | "races" | "milestones",
  ) => {
    if (next === active) return;
    if (next === "compare") {
      router.push("/progress/compare");
      return;
    }
    if (next === "races") {
      router.push("/progress/races");
      return;
    }
    if (next === "milestones") {
      router.push("/progress/milestones");
      return;
    }
    router.push("/progress");
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 overflow-x-auto pb-1">
      <SegmentedTabs
        layoutGroupId="cadenza-progress-subnav"
        ariaLabel="Sub-menu halaman Progres"
        value={active}
        options={options}
        onChange={handleChange}
      />
    </div>
  );
}
