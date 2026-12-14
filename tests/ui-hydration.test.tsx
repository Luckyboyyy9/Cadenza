import * as React from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { AppNavShell } from "@/components/pwa/app-nav-shell";
import { AppShell } from "@/components/pwa/app-shell";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { AppHeader } from "@/components/ui/app-header";
import { ProgressDashboard } from "@/components/progress/progress-dashboard";
import { ProgressSubnav } from "@/components/progress/progress-subnav";
import { RaceRecapView } from "@/components/progress/race-recap-view";
import { Toaster } from "@/components/ui/toast";
import type { FullProgressBundle } from "@/services/progress.service";

vi.mock("next/navigation", () => ({
  usePathname: () => "/progress",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

function installMatchMedia() {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

const mockBundle: FullProgressBundle = {
  hasActivePlan: true,
  totalActivitiesSynced: 12,
  totalRunKm: 84.5,
  consistencyPctOverall: 75,
  weeklyVolume: [
    {
      weekIndex: 1,
      phase: "base",
      isCutback: false,
      plannedKm: 30,
      actualKm: 28,
      adherencePct: 93,
      label: "14 Des",
      isHistorical: false,
    },
  ],
  volumeSummary: "Volume mingguan stabil.",
  easyTrend: [
    {
      date: "2026-12-01",
      title: "Lari Santai",
      provider: "intervals_icu",
      distanceKm: 6,
      paceSecPerKm: 480,
      gapSecPerKm: 475,
      avgHr: 145,
      efficiencyFactor: 1.4,
    },
    {
      date: "2026-12-08",
      title: "Lari Santai",
      provider: "intervals_icu",
      distanceKm: 8,
      paceSecPerKm: 465,
      gapSecPerKm: 460,
      avgHr: 143,
      efficiencyFactor: 1.45,
    },
  ],
  easyTrendVerdict: "improving",
  easyTrendVerdictLabel: "Meningkat",
  easyTrendSummary: "Efisiensi lari santai membaik.",
  consistency: [
    {
      weekIndex: 1,
      completedCount: 3,
      totalActiveCount: 4,
      pct: 75,
      tier: "high",
      totalKm: 28,
    },
  ],
  consistencySummary: "Kepatuhan baik.",
  calendarHeatmap: {
    weeks: [
      {
        weekIndex: 1,
        startDate: "2026-12-14",
        endDate: "2026-12-20",
        isCutback: false,
        adherencePct: 75,
        days: Array.from({ length: 7 }, (_, i) => ({
          date: `2026-12-${14 + i}`,
          dayOfWeek: (i + 1) % 7,
          status: i === 0 ? ("planned_rest" as const) : ("upcoming" as const),
          statusLabel: i === 0 ? "Istirahat Terencana" : "Belum Tiba",
          sessionTitle: null,
          sessionType: i === 0 ? ("rest" as const) : null,
          isCutbackWeek: false,
        })),
      },
    ],
    eightWeekBars: [
      {
        weekIndex: 1,
        completedCount: 3,
        totalActiveCount: 4,
        pct: 75,
        tier: "high" as const,
      },
    ],
    targetStreakSummary: "Target 70% tercapai 1 minggu berturut-turut",
    consecutiveTargetWeeks: 1,
    statusCounts: {
      completed: 0,
      planned_rest: 1,
      missed: 0,
      sick_pause: 0,
      upcoming: 6,
    },
  },
  predictions: [
    {
      label: "10K",
      targetDistanceM: 10000,
      optimisticTimeS: 3400,
      expectedTimeS: 3600,
      conservativeTimeS: 3800,
      exponentUsed: 1.06,
      model: "riegel",
      note: "",
    },
  ],
  predictionSummary: "Prediksi stabil.",
  predictionsDisabledReason: null,
  banister: {
    series: [
      { date: "2026-12-01", dailyLoad: 40, ctl: 25, atl: 28, tsb: -3 },
      { date: "2026-12-14", dailyLoad: 45, ctl: 27, atl: 29, tsb: -2 },
    ],
    currentCtl: 27,
    currentAtl: 29,
    currentTsb: -2,
    formState: "optimal",
    formLabel: "Latihan Pas",
    summary: "Beban seimbang.",
  },
  overallVerdict: {
    status: "improving",
    badgeLabel: "Progres Meningkat",
    headline: "Daya tahan bertumbuh.",
    explanation: "Konsistensi terjaga.",
    ctlDelta28d: 3.2,
    volume4wKm: 84.5,
    prevVolume4wKm: 76.8,
    volumeDeltaPct: 10,
    signals: [
      {
        id: "volume",
        label: "Volume 4 Minggu",
        value: "84,5 km",
        deltaText: "+10%",
        direction: "up",
        tone: "positive",
      },
    ],
  },
  hrZoneDistribution: [
    {
      zoneNumber: 2,
      label: "Zona 2 · Lari Santai",
      minBpm: 132,
      maxBpm: 148,
      runsCount: 8,
      minutes: 320,
      pct: 100,
    },
  ],
  hrZoneSummary: "Dominan Zona 2.",
  estimatedVo2max: {
    value: 42.5,
    category: "Baik",
    summary: "Kapasitas aerobik stabil.",
  },
  weeklyDigest: {
    weekIndex: 1,
    isSunday: false,
    showEvaluationBadge: true,
    achievement: "28 km tercatat.",
    focusImprovement: "Pertahankan Lari Santai.",
    nextWeekPreview: "Minggu depan 32 km.",
  },
  raceReports: [
    {
      activityId: "act-1",
      raceName: "Jakarta 10K",
      dateIso: "2026-12-06",
      distanceM: 10000,
      distanceKm: 10,
      distanceLabel: "10K",
      surface: "road",
      provider: "intervals_icu",
      officialTimeS: 3600,
      officialTimeLabel: "1:00:00",
      paceLabel: "6:00/km",
      avgHr: 170,
      elevationM: 40,
      predictedExpectedS: 3650,
      predictedRangeLabel: "1:00:00 – 1:02:00",
      firstHalfPaceLabel: "6:05/km",
      secondHalfPaceLabel: "5:55/km",
      splitVerdict: "negative",
      splitSummaryLabel: "Paruh kedua lebih cepat.",
      fiveKmSplits: [
        { kmLabel: "0–5 km", paceLabel: "6:05/km", durationLabel: "30:25" },
        { kmLabel: "5–10 km", paceLabel: "5:55/km", durationLabel: "29:35" },
      ],
      hasLateHrDrift: false,
      nextBlockNote: "Tambah daya tahan.",
      isMainRace: false,
      deltaVsPreviousSec: -90,
      isPersonalBest: true,
      notes: "Cuaca cerah.",
    },
    {
      activityId: "act-2",
      raceName: "Surabaya 10K",
      dateIso: "2026-11-08",
      distanceM: 10000,
      distanceKm: 10,
      distanceLabel: "10K",
      surface: "road",
      provider: "manual",
      officialTimeS: 3690,
      officialTimeLabel: "1:01:30",
      paceLabel: "6:09/km",
      avgHr: 175,
      elevationM: null,
      predictedExpectedS: null,
      predictedRangeLabel: null,
      firstHalfPaceLabel: null,
      secondHalfPaceLabel: null,
      splitVerdict: "no_splits",
      splitSummaryLabel: "",
      fiveKmSplits: [],
      hasLateHrDrift: false,
      nextBlockNote: "Bagus.",
      isMainRace: false,
      deltaVsPreviousSec: null,
      isPersonalBest: false,
      notes: null,
    },
  ],
  personalRecords: [
    {
      distanceKey: "10K",
      targetMeters: 10000,
      bestTimeS: 3600,
      bestTimeLabel: "1:00:00",
      paceLabel: "6:00/km",
      achievedDateIso: "2026-12-06",
      sourceLabel: "Lari penuh",
      provider: "intervals_icu",
    },
  ],
  raceRecapStats: {
    totalRaces: 1,
    furthestKm: 10,
    latestRaceDateIso: "2026-12-06",
    pbTrendSummary: "1 lomba tercatat.",
  },
  watchRaceCandidates: [],
};

describe("SSR hydration parity", () => {
  it("hydrates ProgressDashboard & RaceRecapView without React recoverable mismatches", async () => {
    installMatchMedia();
    const errors: unknown[] = [];

    for (const view of ["progress", "races"] as const) {
      const tree = (
        <PwaProvider>
          <AppNavShell>
            <AppShell>
              <AppHeader title="Progres" subtitle="Ringkasan" />
              <Toaster />
              {view === "progress" ? (
                <ProgressDashboard progress={mockBundle} />
              ) : (
                <RaceRecapView
                  raceReports={mockBundle.raceReports}
                  personalRecords={mockBundle.personalRecords}
                  raceRecapStats={mockBundle.raceRecapStats}
                  watchRaceCandidates={mockBundle.watchRaceCandidates}
                  todayIso="2026-12-14"
                />
              )}
              <ProgressSubnav
                active={view === "races" ? "races" : "overview"}
                raceCount={2}
              />
            </AppShell>
          </AppNavShell>
        </PwaProvider>
      );

      const html = renderToString(tree);
      const container = document.createElement("div");
      container.innerHTML = html;
      document.body.appendChild(container);

      let root: ReturnType<typeof hydrateRoot> | null = null;
      await act(async () => {
        root = hydrateRoot(container, tree, {
          onRecoverableError: (err) => {
            errors.push({ view, err });
          },
        });
      });

      await act(async () => {
        root?.unmount();
      });
      container.remove();
    }

    expect(errors).toEqual([]);
  });
});
