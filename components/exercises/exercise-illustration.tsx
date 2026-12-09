"use client";

import * as React from "react";
import Image from "next/image";
import { Dumbbell, Repeat2 } from "lucide-react";

interface ExerciseIllustrationProps {
  slug: string;
  name: string;
  category: string;
  className?: string;
}

/**
 * Displays real public-domain movement demonstration photos (start & finish frames)
 * vendored locally under /public/exercises/ from free-exercise-db (Unlicense).
 */
export function ExerciseIllustration({
  slug,
  name,
  className = "",
}: ExerciseIllustrationProps) {
  const [frame, setFrame] = React.useState<0 | 1>(0);
  const [failed, setFailed] = React.useState(false);

  const src = `/exercises/${slug}-${frame}.jpg`;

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
        src={src}
        alt={`Demonstrasi ${name} — posisi ${frame === 0 ? "awal" : "akhir"}`}
        fill
        sizes="120px"
        onError={() => setFailed(true)}
        className="object-cover object-center"
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setFrame((prev) => (prev === 0 ? 1 : 0));
        }}
        title="Ganti posisi awal / akhir"
        aria-label={`Tampilkan posisi ${frame === 0 ? "akhir" : "awal"} untuk ${name}`}
        className="absolute right-1 bottom-1 inline-flex min-h-[24px] cursor-pointer items-center gap-1 rounded-md border border-border-strong/40 bg-surface/95 px-1.5 py-0.5 font-mono text-[10px] font-bold text-foreground shadow-sm backdrop-blur-sm hover:bg-surface"
      >
        <Repeat2 className="h-2.5 w-2.5 text-primary" aria-hidden="true" />
        <span>{frame === 0 ? "1/2" : "2/2"}</span>
      </button>
    </div>
  );
}
