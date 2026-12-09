"use client";

import * as React from "react";
import {
  ChevronDown,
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
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";

interface SessionExercisesSectionProps {
  bundle: SessionExercisesBundle;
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

function ExerciseCardRow({ exercise }: { exercise: ExerciseItem }) {
  const [expanded, setExpanded] = React.useState(false);

  return (
    <div className="rounded-2xl border border-border bg-surface-2 p-3.5">
      <div className="flex items-start gap-3">
        <ExerciseIllustration
          slug={exercise.slug}
          name={exercise.name}
          category={exercise.category}
          className="h-[74px] w-[104px] shrink-0"
        />

        <div className="min-w-0 flex-1 space-y-1.5">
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
            <span className="font-mono text-[10px] font-semibold text-muted uppercase">
              {EXERCISE_LEVEL_LABELS[exercise.level] ?? exercise.level}
            </span>
          </div>

          <h4 className="font-sans text-sm leading-snug font-bold text-foreground">
            {exercise.name}
          </h4>

          <p className="font-mono text-[11px] text-muted">
            {formatMuscleList(exercise.muscles)}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="mt-2.5 flex min-h-[40px] w-full items-center justify-between rounded-xl border border-border bg-surface px-3 py-2 text-left text-xs font-semibold text-foreground transition-colors hover:bg-surface-3"
        aria-expanded={expanded}
      >
        <span>
          {expanded
            ? "Sembunyikan Panduan & Keselamatan"
            : "Lihat Panduan Gerakan & Keselamatan"}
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
        <div className="mt-2.5 space-y-2.5 border-t border-border pt-2.5 text-xs">
          <p className="leading-relaxed text-foreground">
            {exercise.instructions}
          </p>

          <p className="font-mono text-[11px] text-muted">
            {COACH_UI_COPY.exerciseSection.equipmentPrefix}{" "}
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
}: SessionExercisesSectionProps) {
  const copy = COACH_UI_COPY.exerciseSection;
  const [sheetOpen, setSheetOpen] = React.useState(false);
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
    <BentoCard className="space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Dumbbell
              className="h-4 w-4 shrink-0 text-secondary"
              aria-hidden="true"
            />
            <h3 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
              {bundle.mode === "primary" ? copy.mainTitle : copy.warmupTitle}
            </h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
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

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {bundle.recommended.map((exercise) => (
          <ExerciseCardRow key={exercise.id} exercise={exercise} />
        ))}
      </div>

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
            <p className="mt-1 text-xs leading-relaxed text-muted">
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
              <ExerciseCardRow key={exercise.id} exercise={exercise} />
            ))}
          </div>
        </div>
      </Sheet>
    </BentoCard>
  );
}
