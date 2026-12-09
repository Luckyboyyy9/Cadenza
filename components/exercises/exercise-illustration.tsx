"use client";

import * as React from "react";
import Image from "next/image";
import { Dumbbell, Pause, Play } from "lucide-react";

interface ExerciseIllustrationProps {
  slug: string;
  name: string;
  category: string;
  className?: string;
  sizes?: string;
  autoPlay?: boolean;
  compactControls?: boolean;
}

/**
 * Displays sequential public-domain movement demonstration photos (start & peak poses)
 * with smooth crossfade looping (respecting prefers-reduced-motion) so runners see
 * clear movement form like a lightweight offline motion demo.
 */
export function ExerciseIllustration({
  slug,
  name,
  className = "",
  sizes = "(max-width: 768px) 100vw, 320px",
  autoPlay = true,
  compactControls = false,
}: ExerciseIllustrationProps) {
  const [frame, setFrame] = React.useState<0 | 1>(0);
  const [isPlaying, setIsPlaying] = React.useState(autoPlay);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (!isPlaying || failed) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setFrame((prev) => (prev === 0 ? 1 : 0));
    }, 1150);
    return () => window.clearInterval(timer);
  }, [isPlaying, failed]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-border bg-surface-3 text-muted ${className}`}
        aria-label={`Ilustrasi ${name}`}
      >
        <Dumbbell className="h-6 w-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      className={`group relative overflow-hidden rounded-xl border border-border bg-surface-3 ${className}`}
    >
      <Image
        src={`/exercises/${slug}-0.jpg`}
        alt={`Demonstrasi ${name} — posisi awal`}
        fill
        sizes={sizes}
        onError={() => setFailed(true)}
        className={`object-cover object-center transition-opacity duration-300 ${
          frame === 0 ? "opacity-100" : "opacity-0"
        }`}
      />
      <Image
        src={`/exercises/${slug}-1.jpg`}
        alt={`Demonstrasi ${name} — posisi puncak`}
        fill
        sizes={sizes}
        onError={() => setFailed(true)}
        className={`object-cover object-center transition-opacity duration-300 ${
          frame === 1 ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Subtle bottom gradient for readable overlay controls */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-ink/70 via-ink/25 to-transparent"
        aria-hidden="true"
      />

      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        {!compactControls ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-ink/75 px-2 py-0.5 font-sans text-[10px] font-semibold text-white backdrop-blur-sm">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                frame === 0 ? "bg-volt" : "bg-secondary"
              }`}
              aria-hidden="true"
            />
            {frame === 0 ? "Posisi Awal" : "Posisi Puncak"}
          </span>
        ) : (
          <span className="sr-only">
            {frame === 0 ? "Posisi Awal" : "Posisi Puncak"}
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isPlaying) {
              setIsPlaying(false);
            } else {
              setIsPlaying(true);
              setFrame((prev) => (prev === 0 ? 1 : 0));
            }
          }}
          title={isPlaying ? "Jeda animasi gerakan" : "Putar animasi gerakan"}
          aria-label={
            isPlaying ? `Jeda animasi ${name}` : `Putar animasi ${name}`
          }
          className="ml-auto inline-flex min-h-[28px] min-w-[28px] cursor-pointer items-center justify-center rounded-lg border border-white/20 bg-ink/75 px-1.5 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-ink"
        >
          {isPlaying ? (
            <Pause className="h-3 w-3" aria-hidden="true" />
          ) : (
            <Play className="h-3 w-3" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
