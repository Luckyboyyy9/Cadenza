import * as React from "react";
import { BentoCard } from "@/components/ui/bento-card";

export function Skeleton({
  className = "",
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={`cadenza-skeleton-shimmer rounded-md ${className}`}
      {...props}
    />
  );
}

export function PageHeaderSkeleton({
  hasSubtitle = true,
  hasAction = false,
}: {
  hasSubtitle?: boolean;
  hasAction?: boolean;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <div className="flex items-center gap-2 md:hidden">
          <Skeleton className="h-3 w-16 rounded-full" />
        </div>
        <Skeleton className="h-8 w-44 rounded-lg sm:h-9 sm:w-52" />
        {hasSubtitle ? <Skeleton className="h-4 w-64 max-w-full" /> : null}
      </div>
      {hasAction ? (
        <Skeleton className="h-11 w-32 rounded-xl" />
      ) : (
        <Skeleton className="h-9 w-24 rounded-full md:hidden" />
      )}
    </div>
  );
}

export function CardSkeleton({
  className = "",
  lines = 3,
}: {
  className?: string;
  lines?: number;
}) {
  const widths = ["w-full", "w-5/6", "w-2/3", "w-3/4"];
  return (
    <BentoCard className={`space-y-3 ${className}`}>
      <Skeleton className="h-4 w-2/5 rounded-md" />
      <div className="space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <Skeleton
            key={idx}
            className={`h-3.5 ${widths[idx % widths.length]}`}
          />
        ))}
      </div>
    </BentoCard>
  );
}

export function ListSkeleton({
  rows = 4,
  className = "",
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div className={`space-y-3 ${className}`}>
      {Array.from({ length: rows }).map((_, idx) => (
        <BentoCard
          key={idx}
          className="flex items-center justify-between gap-3 p-4"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
          <Skeleton className="h-6 w-16 shrink-0 rounded-lg" />
        </BentoCard>
      ))}
    </div>
  );
}

const CHART_BAR_HEIGHTS = [
  "h-14",
  "h-24",
  "h-18",
  "h-32",
  "h-20",
  "h-36",
  "h-28",
] as const;

export function ChartSkeleton({ className = "" }: { className?: string }) {
  return (
    <BentoCard className={`flex flex-col justify-between gap-4 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-8 w-24 rounded-xl" />
      </div>
      <div className="flex h-40 items-end gap-2 rounded-xl border border-border bg-surface-2 p-3">
        {CHART_BAR_HEIGHTS.map((heightClass, idx) => (
          <Skeleton
            key={idx}
            className={`flex-1 rounded-t-md ${heightClass}`}
          />
        ))}
      </div>
    </BentoCard>
  );
}

export function TodayPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat ringkasan latihan hari ini">
      <PageHeaderSkeleton />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <BentoCard
            variant="accent"
            className="flex flex-col justify-between gap-5 lg:col-span-7"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-7 w-28 rounded-full" />
                <Skeleton className="h-4 w-28" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-11 w-36 rounded-lg" />
              </div>
              <div className="flex flex-wrap gap-3">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-32" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Skeleton className="h-11 w-36 rounded-xl" />
              <Skeleton className="h-11 w-28 rounded-xl" />
            </div>
          </BentoCard>

          <BentoCard className="flex flex-col justify-between gap-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <div className="flex items-center gap-4">
              <Skeleton className="h-20 w-20 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2.5">
                <Skeleton className="h-6 w-28" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-3/4" />
              </div>
            </div>
            <Skeleton className="h-14 w-full rounded-xl" />
          </BentoCard>
        </div>

        <BentoCard className="space-y-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 7 }).map((_, idx) => (
              <Skeleton key={idx} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        </BentoCard>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </div>
      </div>
    </div>
  );
}

export function PlanPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat jadwal latihan">
      <PageHeaderSkeleton />
      <div className="space-y-4">
        <BentoCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-7 w-28 rounded-full" />
              <Skeleton className="h-7 w-32 rounded-full" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-11 w-32 rounded-xl" />
              <Skeleton className="h-11 w-32 rounded-xl" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <Skeleton className="h-6 w-40 rounded-lg" />
            <Skeleton className="h-11 w-11 rounded-xl" />
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }).map((_, idx) => (
              <Skeleton key={idx} className="h-16 w-full rounded-xl" />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-28 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-full" />
          </div>
        </BentoCard>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <BentoCard key={idx} className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="h-4 w-20" />
              </div>
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-2 w-full rounded-full" />
            </BentoCard>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProgressPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat analitik progres">
      <PageHeaderSkeleton />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <BentoCard key={idx} variant="inset" className="space-y-2 p-4">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-8 w-20 rounded-lg" />
            </BentoCard>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-44 rounded-xl" />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>

        <BentoCard className="space-y-3">
          <Skeleton className="h-4 w-48" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-2xl border border-border bg-surface-2 p-4"
              >
                <Skeleton className="h-6 w-14 rounded-full" />
                <Skeleton className="h-8 w-24 rounded-lg" />
                <Skeleton className="h-3.5 w-36" />
              </div>
            ))}
          </div>
        </BentoCard>
      </div>
    </div>
  );
}

export function ProfilePageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat profil dan integrasi smartwatch">
      <PageHeaderSkeleton />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={3} />
          <BentoCard className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          </BentoCard>
        </div>

        <div className="space-y-4 lg:col-span-7">
          <CardSkeleton lines={4} />
          <ListSkeleton rows={4} />
        </div>
      </div>
    </div>
  );
}

export function SessionDetailPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat detail sesi latihan">
      <PageHeaderSkeleton hasSubtitle={false} />
      <div className="space-y-4">
        <Skeleton className="h-10 w-36 rounded-xl" />

        <BentoCard variant="accent" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-7 w-28 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-7 w-56 rounded-lg" />
            <Skeleton className="h-11 w-40 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
          <Skeleton className="h-3 w-full rounded-full" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-11 w-36 rounded-xl" />
            <Skeleton className="h-11 w-32 rounded-xl" />
            <Skeleton className="h-11 w-28 rounded-xl" />
          </div>
        </BentoCard>

        <CardSkeleton lines={4} />
        <CardSkeleton lines={3} />
      </div>
    </div>
  );
}

export function OnboardingPageSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Memuat wizard penyusunan rencana"
      className="mx-auto min-h-dvh w-full max-w-2xl px-4 py-6 sm:px-6 md:py-10"
    >
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28 rounded-full" />
          <Skeleton className="h-8 w-64 rounded-lg" />
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
        <CardSkeleton lines={5} />
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-11 w-28 rounded-xl" />
          <Skeleton className="h-11 w-36 rounded-xl" />
        </div>
      </div>
    </main>
  );
}
