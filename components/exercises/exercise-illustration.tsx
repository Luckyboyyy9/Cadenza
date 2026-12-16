"use client";

import * as React from "react";
import Image from "next/image";
import { Dumbbell, Pause, Play } from "lucide-react";
import {
  SvgAthleteDemo,
  type MovementPhase,
} from "@/components/exercises/svg-athlete-demo";

interface ExerciseIllustrationProps {
  slug: string;
  name: string;
  category: string;
  className?: string;
  sizes?: string;
  autoPlay?: boolean;
  compactControls?: boolean;
}

/** Slugs that currently have 2D SVG athletic human animation demos. */
const AVAILABLE_EXERCISE_SVG_SLUGS = new Set<string>(["bulgarian-split-squat"]);

/** Slugs that currently have verified MP4 demo clips under /exercises/videos/. */
const AVAILABLE_EXERCISE_VIDEO_SLUGS = new Set<string>([]);

const PHASE_LABELS: Record<MovementPhase, string> = {
  start: "Posisi Awal",
  eccentric: "Turun Terkontrol",
  peak: "Posisi Puncak",
  concentric: "Dorong Naik",
};

/**
 * Displays interactive 2D SVG human athlete animations or MP4 demonstration
 * videos when available, with automatic fallback to real human athlete start &
 * peak demonstration photos and a Pause/Play control respecting prefers-reduced-motion.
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
  const [svgPhase, setSvgPhase] = React.useState<MovementPhase>("start");
  const [isPlaying, setIsPlaying] = React.useState(autoPlay);
  const [loadedPeakSlug, setLoadedPeakSlug] = React.useState<string | null>(
    null,
  );
  const [failedSlug, setFailedSlug] = React.useState<string | null>(null);
  const [videoFailedSlug, setVideoFailedSlug] = React.useState<string | null>(
    null,
  );
  const videoRef = React.useRef<HTMLVideoElement | null>(null);

  const hasSvgDemo = AVAILABLE_EXERCISE_SVG_SLUGS.has(slug);
  const hasVideo =
    !hasSvgDemo &&
    AVAILABLE_EXERCISE_VIDEO_SLUGS.has(slug) &&
    videoFailedSlug !== slug;
  const frame1Loaded = loadedPeakSlug === slug;
  const failed = failedSlug === slug;

  React.useEffect(() => {
    if (hasSvgDemo) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (hasVideo) {
      const video = videoRef.current;
      if (!video) return;
      if (!isPlaying || prefersReducedMotion) {
        video.pause();
      } else {
        void video.play().catch(() => {
          /* Ignore autoplay block; user can tap Play */
        });
      }
      return;
    }

    if (!isPlaying || failed || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setFrame((prev) => (prev === 0 ? 1 : 0));
    }, 1100);
    return () => window.clearInterval(timer);
  }, [hasSvgDemo, hasVideo, isPlaying, failed]);

  if (failed && !hasVideo && !hasSvgDemo) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-border bg-surface-3 text-muted ${className}`}
        aria-label={`Demonstrasi ${name}`}
      >
        <Dumbbell className="h-6 w-6" aria-hidden="true" />
      </div>
    );
  }

  const showPeak = frame === 1 && frame1Loaded;
  const statusLabel = hasSvgDemo
    ? isPlaying
      ? PHASE_LABELS[svgPhase]
      : "Animasi Dijeda"
    : hasVideo
      ? isPlaying
        ? "Video Gerakan"
        : "Video Dijeda"
      : frame === 0
        ? "Posisi Awal"
        : "Posisi Puncak";

  return (
    <div
      className={`group relative overflow-hidden rounded-xl border border-border bg-surface-3 ${className}`}
    >
      {hasSvgDemo ? (
        <SvgAthleteDemo
          slug={slug}
          name={name}
          isPlaying={isPlaying}
          onPhaseChange={setSvgPhase}
        />
      ) : hasVideo ? (
        <video
          ref={videoRef}
          src={`/exercises/videos/${slug}.mp4`}
          poster={`/exercises/${slug}-0.jpg`}
          loop
          muted
          playsInline
          autoPlay={isPlaying}
          preload="metadata"
          aria-label={`Video demonstrasi ${name}`}
          onError={() => setVideoFailedSlug(slug)}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <>
          <Image
            src={`/exercises/${slug}-0.jpg`}
            alt={`Demonstrasi ${name} — posisi awal`}
            fill
            sizes={sizes}
            unoptimized
            loading="eager"
            decoding="async"
            onError={() => setFailedSlug(slug)}
            className={`object-cover object-center transition-transform duration-500 ease-out ${
              showPeak ? "scale-[1.02]" : "scale-100"
            }`}
          />
          <Image
            src={`/exercises/${slug}-1.jpg`}
            alt={`Demonstrasi ${name} — posisi puncak`}
            fill
            sizes={sizes}
            unoptimized
            loading="eager"
            decoding="async"
            onLoad={() => setLoadedPeakSlug(slug)}
            className={`object-cover object-center transition-[opacity,transform] duration-500 ease-out ${
              showPeak ? "scale-[1.03] opacity-100" : "scale-100 opacity-0"
            }`}
          />
        </>
      )}

      {/* Crisp bottom scrim for readable overlay badge & playback control */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-ink/75 via-ink/30 to-transparent"
        aria-hidden="true"
      />

      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        {!compactControls ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-ink/80 px-2 py-0.5 font-sans text-[10px] font-semibold text-white backdrop-blur-sm">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hasSvgDemo
                  ? svgPhase === "peak"
                    ? "bg-volt"
                    : "bg-accent"
                  : hasVideo
                    ? "bg-accent"
                    : frame === 0
                      ? "bg-volt"
                      : "bg-secondary"
              }`}
              aria-hidden="true"
            />
            {statusLabel}
          </span>
        ) : (
          <span className="sr-only">{statusLabel}</span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (hasSvgDemo) {
              setIsPlaying((prev) => !prev);
              return;
            }
            if (hasVideo) {
              const video = videoRef.current;
              if (isPlaying) {
                setIsPlaying(false);
                video?.pause();
              } else {
                setIsPlaying(true);
                void video?.play().catch(() => {});
              }
              return;
            }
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
          className="pointer-events-auto ml-auto inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-ink/80 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-ink focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
