"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Wind,
} from "lucide-react";
import type { CustomHeartRateZones, HrZonesSource } from "@/types/training";
import { ONBOARDING_COPY } from "@/lib/i18n/onboarding";
import {
  onboardingFitnessSchema,
  onboardingGoalSchema,
  onboardingPayloadSchema,
  onboardingPrefsParqSchema,
  onboardingScheduleSchema,
  validateOnboardingDates,
  type OnboardingPayload,
  type OnboardingPlanSummary,
} from "@/lib/training/onboarding-schema";
import {
  completeOnboardingAction,
  previewOnboardingPlanAction,
} from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { StepFitness } from "./step-fitness";
import { StepGoal } from "./step-goal";
import { StepPreferencesParq } from "./step-preferences-parq";
import { StepSchedule } from "./step-schedule";
import { StepSummary } from "./step-summary";
import "./onboarding.css";

export interface DetectedPersonalRecord {
  preset: "5k" | "10k" | "21k";
  label: string;
  timeS: number;
  timeLabel: string;
  achievedDateIso: string | null;
}

export interface OnboardingWatchDefaults {
  syncedRunCount: number;
  weeklyKm4w?: number;
  longestRunKm?: number;
  previousLongestRunM?: number;
  hrMax?: number;
  hrRest?: number;
  customHrZones?: CustomHeartRateZones;
  hrZonesSource?: HrZonesSource;
  easyPaceSecPerKm?: number;
  detectedPersonalRecords?: DetectedPersonalRecord[];
  defaultBenchmark?: {
    preset: "5k" | "10k" | "21k";
    timeS: number;
  };
}

interface OnboardingWizardProps {
  todayIso: string;
  minRaceDateIso: string;
  defaultRaceDateIso: string;
  hasExistingPlan: boolean;
  watchDefaults?: OnboardingWatchDefaults;
}

const TOTAL_STEPS = 5;

export function OnboardingWizard({
  todayIso,
  minRaceDateIso,
  defaultRaceDateIso,
  hasExistingPlan,
  watchDefaults,
}: OnboardingWizardProps) {
  const [step, setStep] = React.useState(0);
  const [errorMessage, setErrorMessage] = React.useState("");
  const [isLoadingPreview, setIsLoadingPreview] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [summary, setSummary] = React.useState<OnboardingPlanSummary | null>(
    null,
  );

  const headingRef = React.useRef<HTMLHeadingElement>(null);

  const initialWeeklyKm = watchDefaults?.weeklyKm4w ?? 25;
  const initialLongestKm = Math.min(
    initialWeeklyKm > 0 ? Math.max(initialWeeklyKm, 10) : 10,
    watchDefaults?.longestRunKm ?? 10,
  );
  const initialPreset: OnboardingPayload["fitnessPreset"] =
    initialWeeklyKm < 15
      ? "beginner"
      : initialWeeklyKm > 40
        ? "advanced"
        : "intermediate";

  const [formData, setFormData] = React.useState<OnboardingPayload>({
    distancePreset: "10k",
    customDistanceKm: 15,
    surface: "road",
    eventId: undefined,
    eventName: undefined,
    elevationGainM: undefined,
    secondaryRaces: [],
    hasRaceDate: false,
    raceDate: defaultRaceDateIso,
    blockWeeks: 10,
    hasTargetTime: false,
    targetTimeS: undefined,
    fitnessPreset: initialPreset,
    weeklyKm4w: initialWeeklyKm,
    longestRunKm: initialLongestKm,
    previousLongestRunM: watchDefaults?.previousLongestRunM,
    hasRecentRace: Boolean(watchDefaults?.defaultBenchmark),
    recentRacePreset: watchDefaults?.defaultBenchmark?.preset ?? "5k",
    recentRaceTimeS: watchDefaults?.defaultBenchmark?.timeS,
    trainingGuidanceMode: "heart_rate",
    hrMax: watchDefaults?.hrMax ?? 190,
    hrRest: watchDefaults?.hrRest ?? 58,
    customHrZones: watchDefaults?.customHrZones
      ? {
          easy: {
            zoneNumber: 2,
            minBpm: watchDefaults.customHrZones.easy.minBpm,
            maxBpm: watchDefaults.customHrZones.easy.maxBpm,
          },
          marathon: {
            zoneNumber: 3,
            minBpm: watchDefaults.customHrZones.marathon.minBpm,
            maxBpm: watchDefaults.customHrZones.marathon.maxBpm,
          },
          threshold: {
            zoneNumber: 4,
            minBpm: watchDefaults.customHrZones.threshold.minBpm,
            maxBpm: watchDefaults.customHrZones.threshold.maxBpm,
          },
          interval: {
            zoneNumber: 5,
            minBpm: watchDefaults.customHrZones.interval.minBpm,
            maxBpm: watchDefaults.customHrZones.interval.maxBpm,
          },
        }
      : undefined,
    hrZonesSource: watchDefaults?.hrZonesSource ?? "estimated",
    easyPaceSecPerKm: watchDefaults?.easyPaceSecPerKm ?? 510,
    daysAvailable: [1, 3, 5, 0],
    longRunDay: 0,
    weekdayMaxMinutes: 60,
    runsPerWeek: 4,
    includeStrength: true,
    includeMobility: true,
    riskTolerance: "normal",
    parqAnswers: {
      chestPain: false,
      dizziness: false,
      jointPain: false,
      medicalCondition: false,
    },
    disclaimerAccepted: false as unknown as true,
  });

  const patchData = React.useCallback((patch: Partial<OnboardingPayload>) => {
    setErrorMessage("");
    setFormData((prev) => ({ ...prev, ...patch }));
  }, []);

  const focusStepHeading = () => {
    window.requestAnimationFrame(() => {
      headingRef.current?.focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  const validateCurrentStep = (): string | null => {
    if (step === 0) {
      const parsed = onboardingGoalSchema.safeParse(formData);
      if (!parsed.success) {
        return parsed.error.issues[0]?.message ?? "Periksa target lombamu.";
      }
      return validateOnboardingDates(formData, todayIso);
    }

    if (step === 1) {
      const parsed = onboardingFitnessSchema.safeParse(formData);
      if (!parsed.success) {
        return (
          parsed.error.issues[0]?.message ?? "Periksa data kebugaran awalmu."
        );
      }
      return null;
    }

    if (step === 2) {
      const parsed = onboardingScheduleSchema.safeParse(formData);
      if (!parsed.success) {
        return parsed.error.issues[0]?.message ?? "Periksa pilihan jadwalmu.";
      }
      return null;
    }

    if (step === 3) {
      const parsed = onboardingPrefsParqSchema.safeParse(formData);
      if (!parsed.success) {
        return (
          parsed.error.issues[0]?.message ??
          "Lengkapi preferensi dan persetujuan non-medis."
        );
      }
      const fullParsed = onboardingPayloadSchema.safeParse(formData);
      if (!fullParsed.success) {
        return (
          fullParsed.error.issues[0]?.message ??
          "Periksa kesesuaian jadwal dan jumlah lari per minggu."
        );
      }
      return null;
    }

    return null;
  };

  const handleNext = async () => {
    const validationError = validateCurrentStep();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setErrorMessage("");

    if (step < 3) {
      setStep((s) => s + 1);
      focusStepHeading();
      return;
    }

    if (step === 3) {
      setIsLoadingPreview(true);
      try {
        const result = await previewOnboardingPlanAction(formData);
        if (!result.ok) {
          setErrorMessage(result.error);
          return;
        }
        setSummary(result.summary);
        setStep(4);
        focusStepHeading();
      } catch {
        setErrorMessage(ONBOARDING_COPY.summary.regenerateError);
      } finally {
        setIsLoadingPreview(false);
      }
    }
  };

  const handleBack = () => {
    setErrorMessage("");
    if (step > 0) {
      setStep((s) => s - 1);
      focusStepHeading();
    }
  };

  const handleComplete = async () => {
    if (isSubmitting) return;
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const result = await completeOnboardingAction(formData);
      if (result && !result.ok) {
        setErrorMessage(result.error);
        setIsSubmitting(false);
      }
    } catch {
      setErrorMessage("Terjadi kendala saat menyimpan rencana. Coba lagi.");
      setIsSubmitting(false);
    }
  };

  const currentStepMeta = ONBOARDING_COPY.steps[step];

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-background text-foreground">
      {/* Subtle atmospheric corner glow using tokens only */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-28 -right-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-secondary/10 blur-3xl" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-2xl items-center justify-between px-4 pt-5 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm">
            <Wind className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          </div>
          <span className="font-display text-sm font-bold tracking-tight">
            {ONBOARDING_COPY.header.brand}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-muted tabular-nums">
            {ONBOARDING_COPY.header.stepLabel(step + 1, TOTAL_STEPS)}
          </span>
          {hasExistingPlan ? (
            <Link
              href="/today"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-3 font-sans text-xs font-semibold text-foreground hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              {ONBOARDING_COPY.header.backToToday}
            </Link>
          ) : null}
        </div>
      </header>

      {/* 5-segment Volt progress indicator */}
      <nav
        aria-label="Progres onboarding"
        className="relative z-10 mx-auto w-full max-w-2xl px-4 pb-4"
      >
        <ol className="grid grid-cols-5 gap-2">
          {ONBOARDING_COPY.steps.map((item, idx) => {
            const isCurrent = idx === step;
            const isDone = idx < step;
            return (
              <li
                key={item.id}
                aria-current={isCurrent ? "step" : undefined}
                className="space-y-1.5"
              >
                <div
                  className={`h-2 w-full rounded-full transition-colors ${
                    isCurrent || isDone
                      ? "bg-volt ring-1 ring-ink/15"
                      : "bg-surface-3"
                  }`}
                />
                <span
                  className={`block truncate text-[11px] font-semibold ${
                    isCurrent ? "text-foreground" : "text-muted"
                  }`}
                >
                  {item.shortLabel}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>

      <main className="relative z-10 mx-auto w-full max-w-2xl px-4 pt-2 pb-32">
        <div className="mb-6">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-2xl leading-tight font-bold tracking-tight text-foreground outline-none sm:text-3xl"
          >
            {currentStepMeta.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {currentStepMeta.subtitle}
          </p>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-2xl border border-danger/30 bg-surface p-3.5 text-xs font-medium text-foreground shadow-sm"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-danger"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {step === 0 ? (
          <StepGoal
            data={formData}
            todayIso={todayIso}
            minRaceDateIso={minRaceDateIso}
            onChange={patchData}
          />
        ) : null}

        {step === 1 ? (
          <StepFitness
            data={formData}
            onChange={patchData}
            syncedRunCount={watchDefaults?.syncedRunCount ?? 0}
            detectedPersonalRecords={watchDefaults?.detectedPersonalRecords}
          />
        ) : null}

        {step === 2 ? (
          <StepSchedule data={formData} onChange={patchData} />
        ) : null}

        {step === 3 ? (
          <StepPreferencesParq data={formData} onChange={patchData} />
        ) : null}

        {step === 4 && summary ? <StepSummary summary={summary} /> : null}
      </main>

      {/* Sticky mobile-friendly bottom navigation bar */}
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {step > 0 ? (
            <Button
              type="button"
              variant="secondary"
              onClick={handleBack}
              disabled={isLoadingPreview || isSubmitting}
              className="gap-1.5"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              {ONBOARDING_COPY.actions.back}
            </Button>
          ) : (
            <div aria-hidden="true" />
          )}

          {step < 4 ? (
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleNext}
              disabled={isLoadingPreview}
              className="ml-auto min-w-[140px] gap-1.5"
            >
              {isLoadingPreview ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Menyusun...
                </>
              ) : (
                <>
                  {ONBOARDING_COPY.actions.next}
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleComplete}
              disabled={isSubmitting}
              className="ml-auto flex-1 sm:min-w-[210px] sm:flex-initial"
            >
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  {ONBOARDING_COPY.summary.submittingCta}
                </span>
              ) : (
                ONBOARDING_COPY.summary.submitCta
              )}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
