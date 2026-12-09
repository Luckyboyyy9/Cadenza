"use client";

import * as React from "react";
import Image from "next/image";
import { Image as ImageIcon, Pause, Play, Sparkles } from "lucide-react";
import {
  ExerciseMotionSvg,
  getExerciseMotionSpec,
} from "@/components/exercises/exercise-motion-svg";

interface ExerciseIllustrationProps {
  slug: string;
  name: string;
  category: string;
  className?: string;
  sizes?: string;
  autoPlay?: boolean;
  compactControls?: boolean;
  allowPhotoToggle?: boolean;
}

/**
 * Displays a clear 60fps studio biomechanical movement animation by default
 * (showing exact joint & target-muscle trajectory in both Light and Dark mode),
 * with an optional reference-photo toggle inside detailed views.
 */
export function ExerciseIllustration({
  slug,
  name,
  className = "",
  sizes = "(max-width: 768px) 100vw, 320px",
  autoPlay = true,
  compactControls = false,
  allowPhotoToggle = false,
}: ExerciseIllustrationProps) {
  const spec = getExerciseMotionSpec(slug);
  const [phaseIdx, setPhaseIdx] = React.useState<0 | 1>(0);
  const [isPlaying, setIsPlaying] = React.useState(autoPlay);
  const [viewMode, setViewMode] = React.useState<"animation" | "photo">(
    "animation",
  );
  const [photoFailed, setPhotoFailed] = React.useState(false);

  React.useEffect(() => {
    if (!isPlaying || viewMode !== "animation") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setPhaseIdx((prev) => (prev === 0 ? 1 : 0));
    }, 1200);
    return () => window.clearInterval(timer);
  }, [isPlaying, viewMode]);

  return (
    <div
      className={`group relative overflow-hidden rounded-xl border border-border bg-surface-3 ${className}`}
    >
      {viewMode === "animation" ? (
        <ExerciseMotionSvg slug={slug} name={name} paused={!isPlaying} />
      ) : !photoFailed ? (
        <>
          <Image
            src={`/exercises/${slug}-0.jpg`}
            alt={`Foto referensi ${name} — posisi awal`}
            fill
            sizes={sizes}
            onError={() => setPhotoFailed(true)}
            className={`object-cover object-center transition-opacity duration-300 ${
              phaseIdx === 0 ? "opacity-100" : "opacity-0"
            }`}
          />
          <Image
            src={`/exercises/${slug}-1.jpg`}
            alt={`Foto referensi ${name} — posisi akhir`}
            fill
            sizes={sizes}
            onError={() => setPhotoFailed(true)}
            className={`object-cover object-center transition-opacity duration-300 ${
              phaseIdx === 1 ? "opacity-100" : "opacity-0"
            }`}
          />
        </>
      ) : (
        <ExerciseMotionSvg slug={slug} name={name} paused={!isPlaying} />
      )}

      {/* Subtle bottom controls */}
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        {!compactControls ? (
          <span className="inline-flex max-w-[75%] items-center gap-1.5 truncate rounded-md border border-border bg-surface/90 px-2 py-0.5 font-sans text-[10px] font-semibold text-foreground backdrop-blur-sm">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                phaseIdx === 0 ? "bg-secondary" : "bg-primary"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">
              {phaseIdx === 0 ? spec.cueA : spec.cueB}
            </span>
          </span>
        ) : (
          <span className="sr-only">
            {phaseIdx === 0 ? spec.cueA : spec.cueB}
          </span>
        )}

        <div className="pointer-events-auto ml-auto flex items-center gap-1.5">
          {allowPhotoToggle && !photoFailed ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setViewMode((m) => (m === "animation" ? "photo" : "animation"));
              }}
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-lg border border-border bg-surface/90 px-2 font-sans text-[10px] font-semibold text-foreground shadow-xs backdrop-blur-sm hover:bg-surface"
            >
              {viewMode === "animation" ? (
                <>
                  <ImageIcon className="h-3 w-3" aria-hidden="true" />
                  <span>Foto</span>
                </>
              ) : (
                <>
                  <Sparkles
                    className="h-3 w-3 text-primary"
                    aria-hidden="true"
                  />
                  <span>Animasi</span>
                </>
              )}
            </button>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsPlaying((prev) => !prev);
            }}
            title={isPlaying ? "Jeda animasi gerakan" : "Putar animasi gerakan"}
            aria-label={
              isPlaying ? `Jeda animasi ${name}` : `Putar animasi ${name}`
            }
            className="inline-flex min-h-[28px] min-w-[28px] cursor-pointer items-center justify-center rounded-lg border border-border bg-surface/90 px-1.5 text-foreground shadow-xs backdrop-blur-sm transition-colors hover:bg-surface"
          >
            {isPlaying ? (
              <Pause className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Play className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
