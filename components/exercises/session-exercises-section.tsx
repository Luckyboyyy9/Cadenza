"use client";

import * as React from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Dumbbell,
  Library,
  ShieldAlert,
} from "lucide-react";
import {
  COACH_UI_COPY,
  EXERCISE_CATEGORY_LABELS,
  EXERCISE_EQUIPMENT_LABELS,
  EXERCISE_LEVEL_LABELS,
  EXERCISE_MUSCLE_LABELS,
} from "@/lib/i18n/coach-exercises";
import type {
  ExerciseItem,
  SessionExercisesBundle,
} from "@/services/exercises.service";
import { ExerciseIllustration } from "@/components/exercises/exercise-illustration";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";

interface SessionExercisesSectionProps {
  bundle: SessionExercisesBundle;
  columns?: 2 | 4;
}

const CATEGORIES = [
  "all",
  "strength",
  "mobility",
  "yoga",
  "pilates",
  "plyometrics",
] as const;

function formatMuscleList(muscles: string[]): string {
  if (muscles.length === 0) return "";
  return muscles
    .slice(0, 3)
    .map((m) => EXERCISE_MUSCLE_LABELS[m] ?? m)
    .join(" · ");
}

function formatEquipmentList(equipment: string[]): string {
  if (equipment.length === 0) return "Tanpa Alat";
  return equipment.map((e) => EXERCISE_EQUIPMENT_LABELS[e] ?? e).join(", ");
}

const SPECIFIC_PRESCRIPTIONS: Record<
  string,
  { setsReps: string; rest: string }
> = {
  "bulgarian-split-squat": {
    setsReps: "3 set × 8–10 rep / kaki",
    rest: "Istirahat 60–90 detik",
  },
  "single-leg-rdl": {
    setsReps: "3 set × 8–10 rep / kaki",
    rest: "Istirahat 60 detik",
  },
  "glute-bridge-single": {
    setsReps: "3 set × 10–12 rep / kaki",
    rest: "Istirahat 45–60 detik",
  },
  "bent-knee-calf-raise": {
    setsReps: "3 set × 12–15 rep / kaki",
    rest: "Istirahat 45 detik",
  },
  "side-lying-hip-abduction": {
    setsReps: "3 set × 12–15 rep / sisi",
    rest: "Istirahat 45 detik",
  },
  "dead-bug": {
    setsReps: "3 set × 10–12 rep / sisi",
    rest: "Istirahat 45 detik",
  },
};

function getRecommendedPrescription(
  exercise: ExerciseItem,
  mode: "primary" | "warmup",
): { setsReps: string; rest: string } {
  if (mode === "warmup") {
    if (exercise.category === "plyometrics") {
      return { setsReps: "2 set × 20–30 m", rest: "Istirahat 30 detik" };
    }
    if (exercise.category === "mobility" || exercise.category === "yoga") {
      return {
        setsReps: "1–2 set × 8–10 rep / sisi",
        rest: "Gerak terkontrol",
      };
    }
    return { setsReps: "2 set × 10 rep / sisi", rest: "Istirahat 30 detik" };
  }

  const specific = SPECIFIC_PRESCRIPTIONS[exercise.slug];
  if (specific) return specific;

  if (exercise.category === "strength") {
    return { setsReps: "3 set × 10–12 repetisi", rest: "Istirahat 60 detik" };
  }
  if (exercise.category === "pilates") {
    return { setsReps: "3 set × 10–12 rep / sisi", rest: "Istirahat 45 detik" };
  }
  if (exercise.category === "plyometrics") {
    return {
      setsReps: "3 set × 15–20 kontak / sisi",
      rest: "Istirahat 60 detik",
    };
  }
  return {
    setsReps: "2–3 set × 8–10 rep atau tahan 30–45 dtk",
    rest: "Napas tenang",
  };
}

function ExerciseGridCard({
  exercise,
  mode,
  onSelect,
}: {
  exercise: ExerciseItem;
  mode: "primary" | "warmup";
  onSelect: (ex: ExerciseItem) => void;
}) {
  const prescription = getRecommendedPrescription(exercise, mode);
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface-2 transition-colors hover:border-border-strong/30">
      <div className="p-2.5 pb-0">
        <ExerciseIllustration
          slug={exercise.slug}
          name={exercise.name}
          category={exercise.category}
          className="aspect-[16/10] w-full"
          sizes="(max-width: 768px) 100vw, 280px"
        />
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <StickerChip
              variant={
                exercise.category === "strength" ||
                exercise.category === "plyometrics"
                  ? "strength"
                  : "mobility"
              }
              className="px-2 py-0.5 text-[10px]"
            >
              {EXERCISE_CATEGORY_LABELS[exercise.category] ?? exercise.category}
            </StickerChip>
            <span className="font-sans text-[11px] font-semibold text-muted">
              {EXERCISE_LEVEL_LABELS[exercise.level] ?? exercise.level}
            </span>
          </div>

          <h4 className="line-clamp-2 font-sans text-[15px] leading-snug font-bold tracking-tight text-foreground">
            {exercise.name}
          </h4>

          <p className="line-clamp-1 font-sans text-xs text-muted">
            {formatMuscleList(exercise.muscles)}
          </p>

          <p className="rounded-lg border-l-2 border-accent bg-accent/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-accent">
            {prescription.setsReps}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelect(exercise)}
          className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2 font-sans text-xs font-semibold text-foreground transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          <span className="truncate">Panduan &amp; Keselamatan</span>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-muted"
            aria-hidden="true"
          />
        </button>
      </div>
    </article>
  );
}

function ExerciseCatalogRow({ exercise }: { exercise: ExerciseItem }) {
  const [expanded, setExpanded] = React.useState(false);

  return (
    <div className="rounded-2xl border border-border bg-surface-2 p-3">
      <div className="flex items-center gap-3">
        <ExerciseIllustration
          slug={exercise.slug}
          name={exercise.name}
          category={exercise.category}
          className="h-16 w-24 shrink-0"
          sizes="96px"
          autoPlay={false}
          compactControls
        />

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StickerChip
              variant={
                exercise.category === "strength" ||
                exercise.category === "plyometrics"
                  ? "strength"
                  : "mobility"
              }
              className="px-2 py-0.5 text-[10px]"
            >
              {EXERCISE_CATEGORY_LABELS[exercise.category] ?? exercise.category}
            </StickerChip>
            <span className="font-sans text-[11px] font-semibold text-muted">
              {EXERCISE_LEVEL_LABELS[exercise.level] ?? exercise.level}
            </span>
          </div>

          <h4 className="font-sans text-sm leading-snug font-bold text-foreground">
            {exercise.name}
          </h4>

          <p className="line-clamp-1 font-sans text-xs text-muted">
            {formatMuscleList(exercise.muscles)}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="mt-2.5 flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl border border-border bg-surface px-3 py-1.5 font-sans text-xs font-semibold text-foreground transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        aria-expanded={expanded}
      >
        <span className="truncate">
          {expanded ? "Sembunyikan Panduan" : "Panduan & Keselamatan"}
        </span>
        {expanded ? (
          <ChevronUp
            className="h-4 w-4 shrink-0 text-muted"
            aria-hidden="true"
          />
        ) : (
          <ChevronDown
            className="h-4 w-4 shrink-0 text-muted"
            aria-hidden="true"
          />
        )}
      </button>

      {expanded ? (
        <div className="mt-2.5 space-y-2.5 border-t border-border pt-2.5 font-sans text-xs">
          <p className="leading-relaxed text-foreground">
            {exercise.instructions}
          </p>

          <p className="text-xs text-muted">
            <strong className="font-semibold text-foreground">
              {COACH_UI_COPY.exerciseSection.equipmentPrefix}{" "}
            </strong>
            {formatEquipmentList(exercise.equipment)}
          </p>

          {exercise.safetyNotes ? (
            <div className="flex items-start gap-2 rounded-xl border border-warning/35 bg-surface px-3 py-2 text-foreground">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-warning-strong dark:text-warning"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                <strong className="font-semibold">
                  {COACH_UI_COPY.exerciseSection.safetyPrefix}{" "}
                </strong>
                {exercise.safetyNotes}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function SessionExercisesSection({
  bundle,
  columns = 2,
}: SessionExercisesSectionProps) {
  const copy = COACH_UI_COPY.exerciseSection;
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [selectedExercise, setSelectedExercise] =
    React.useState<ExerciseItem | null>(null);
  const [activeCategory, setActiveCategory] =
    React.useState<(typeof CATEGORIES)[number]>("all");

  if (bundle.catalog.length === 0) {
    return null;
  }

  const filteredCatalog =
    activeCategory === "all"
      ? bundle.catalog
      : bundle.catalog.filter((ex) => ex.category === activeCategory);

  return (
    <section className="space-y-4 border-t border-border pt-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Dumbbell
              className="h-4 w-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <h3 className="text-base font-bold tracking-tight text-foreground">
              {bundle.mode === "primary" ? copy.mainTitle : copy.warmupTitle}
            </h3>
          </div>
          <p className="mt-1 font-sans text-xs leading-relaxed text-muted">
            {bundle.mode === "primary"
              ? copy.mainSubtitle
              : copy.warmupSubtitle}
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setSheetOpen(true)}
          className="shrink-0 gap-1.5"
        >
          <Library className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.browseAllBtn(bundle.catalog.length)}</span>
        </Button>
      </div>

      <div
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
          columns === 4 ? "lg:grid-cols-4" : ""
        }`}
      >
        {bundle.recommended.map((exercise) => (
          <ExerciseGridCard
            key={exercise.id}
            exercise={exercise}
            mode={bundle.mode}
            onSelect={setSelectedExercise}
          />
        ))}
      </div>

      {/* Single Exercise Detail Sheet with large looping pose demo */}
      <Sheet
        open={Boolean(selectedExercise)}
        onOpenChange={(open) => {
          if (!open) setSelectedExercise(null);
        }}
        title={selectedExercise?.name ?? "Panduan Gerakan"}
      >
        {selectedExercise ? (
          <div className="space-y-4 font-sans">
            <div className="flex flex-wrap items-center gap-2">
              <StickerChip
                variant={
                  selectedExercise.category === "strength" ||
                  selectedExercise.category === "plyometrics"
                    ? "strength"
                    : "mobility"
                }
              >
                {EXERCISE_CATEGORY_LABELS[selectedExercise.category] ??
                  selectedExercise.category}
              </StickerChip>
              <span className="text-xs font-semibold text-muted">
                {EXERCISE_LEVEL_LABELS[selectedExercise.level] ??
                  selectedExercise.level}
              </span>
            </div>

            <div>
              <h3 className="font-display text-xl font-bold tracking-tight text-foreground">
                {selectedExercise.name}
              </h3>
              <p className="mt-1 text-xs text-muted">
                {formatMuscleList(selectedExercise.muscles)}
              </p>
            </div>

            <ExerciseIllustration
              slug={selectedExercise.slug}
              name={selectedExercise.name}
              category={selectedExercise.category}
              className="aspect-[16/10] w-full"
              sizes="(max-width: 640px) 100vw, 480px"
            />

            <div className="rounded-2xl border border-l-4 border-border border-l-accent bg-accent/10 p-3.5 text-xs">
              <p className="font-semibold text-accent">
                Target Set &amp; Repetisi
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-foreground">
                {
                  getRecommendedPrescription(selectedExercise, bundle.mode)
                    .setsReps
                }
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {getRecommendedPrescription(selectedExercise, bundle.mode).rest}
              </p>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-l-4 border-border border-l-secondary bg-secondary/10 p-3.5 text-xs">
              <p className="font-semibold text-secondary">
                Progresi di Rumah (Tanpa Alat)
              </p>
              <ul className="space-y-1 leading-relaxed text-foreground">
                <li>
                  • Turun perlahan <strong>3–4 detik</strong> dan tahan{" "}
                  <strong>2 detik</strong> di posisi puncak/bawah bila terasa
                  ringan.
                </li>
                <li>
                  • Naikkan repetisi bertahap ke rentang atas atau tambah beban
                  seadanya (mis. tas berisi buku/botol air) saat RPE &lt; 4.
                </li>
              </ul>
            </div>

            <div className="space-y-2 rounded-2xl border border-border bg-surface-2 p-3.5 text-xs">
              <p className="font-semibold text-foreground">Cara Melakukan</p>
              <p className="leading-relaxed text-foreground">
                {selectedExercise.instructions}
              </p>
              <p className="pt-1 text-muted">
                <strong className="font-semibold text-foreground">
                  {copy.equipmentPrefix}{" "}
                </strong>
                {formatEquipmentList(selectedExercise.equipment)}
              </p>
            </div>

            {selectedExercise.safetyNotes ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-warning/35 bg-surface-2 p-3.5 text-xs text-foreground">
                <ShieldAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-warning-strong dark:text-warning"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  <strong className="font-semibold">
                    {copy.safetyPrefix}{" "}
                  </strong>
                  {selectedExercise.safetyNotes}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Sheet>

      {/* Full Catalog Sheet */}
      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={copy.sheetTitle}
      >
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              {copy.sheetTitle}
            </h3>
            <p className="mt-1 font-sans text-xs leading-relaxed text-muted">
              {copy.sheetSubtitle}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter kategori gerakan"
            className="flex flex-wrap gap-2"
          >
            {CATEGORIES.map((category) => {
              const selected = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveCategory(category)}
                  className={`min-h-[44px] rounded-full border px-3.5 py-2 font-sans text-xs font-semibold transition-colors ${
                    selected
                      ? "border-border-strong bg-primary text-on-primary"
                      : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                  }`}
                >
                  {EXERCISE_CATEGORY_LABELS[category]}
                </button>
              );
            })}
          </div>

          <div className="max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
            {filteredCatalog.map((exercise) => (
              <ExerciseCatalogRow key={exercise.id} exercise={exercise} />
            ))}
          </div>
        </div>
      </Sheet>
    </section>
  );
}
