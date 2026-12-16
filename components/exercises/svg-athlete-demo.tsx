"use client";

import * as React from "react";

export type MovementPhase = "start" | "eccentric" | "peak" | "concentric";

interface SvgAthleteDemoProps {
  slug: string;
  name: string;
  isPlaying: boolean;
  onPhaseChange?: (phase: MovementPhase) => void;
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - x, 3);
}

/** Computes squat depth t in [0, 1] and movement phase from normalized cycle u in [0, 1). */
function getCycleState(u: number): { t: number; phase: MovementPhase } {
  if (u < 0.45) {
    return { t: easeInOutCubic(u / 0.45), phase: "eccentric" };
  }
  if (u < 0.62) {
    return { t: 1, phase: "peak" };
  }
  if (u < 0.9) {
    return { t: 1 - easeOutCubic((u - 0.62) / 0.28), phase: "concentric" };
  }
  return { t: 0, phase: "start" };
}

/**
 * Interactive 2D vector human athlete animation demonstrating full-range
 * biomechanics (eccentric descent, peak hold, concentric drive) using semantic
 * design tokens for automatic Light/Dark mode adaptation.
 */
export function SvgAthleteDemo({
  slug,
  name,
  isPlaying,
  onPhaseChange,
}: SvgAthleteDemoProps) {
  const [cycle, setCycle] = React.useState<{ t: number; phase: MovementPhase }>(
    {
      t: 0,
      phase: "start",
    },
  );
  const phaseRef = React.useRef<MovementPhase>("start");
  const elapsedRef = React.useRef<number>(0);

  React.useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!isPlaying || prefersReducedMotion) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    const cycleMs = 3400;

    const tick = (now: number) => {
      const dt = Math.min(now - lastTime, 64);
      lastTime = now;
      elapsedRef.current = (elapsedRef.current + dt) % cycleMs;
      const next = getCycleState(elapsedRef.current / cycleMs);
      setCycle(next);
      if (next.phase !== phaseRef.current) {
        phaseRef.current = next.phase;
        onPhaseChange?.(next.phase);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, onPhaseChange]);

  if (slug !== "bulgarian-split-squat") {
    return null;
  }

  const { t } = cycle;

  // Biomechanical joint coordinates (viewBox 320 x 200)
  const benchTopY = 126;
  const floorY = 172;

  // Front leg (right leg, working leg)
  const frontAnkleX = 208;
  const frontAnkleY = 165;
  const frontKneeX = 204 + 15 * t;
  const frontKneeY = 122 + 5 * t;

  // Pelvis / Hip
  const hipX = 164 - 8 * t;
  const hipY = 92 + 34 * t;

  // Rear leg (elevated on bench)
  const backAnkleX = 82;
  const backAnkleY = 121;
  const backKneeX = 126 - 4 * t;
  const backKneeY = 127 + 29 * t;

  // Torso & Head (natural ~12 deg forward lean)
  const shoulderX = hipX + 12 + 12 * t;
  const shoulderY = hipY - 46 + 4 * t;
  const headX = shoulderX + 5 + 3 * t;
  const headY = shoulderY - 15;

  // Front arm holding dumbbell
  const elbowX = shoulderX - 3;
  const elbowY = shoulderY + 17;
  const handX = shoulderX + 3;
  const handY = shoulderY + 34;

  // Rear arm slightly back for balance
  const backElbowX = shoulderX - 10;
  const backElbowY = shoulderY + 16;
  const backHandX = shoulderX - 6;
  const backHandY = shoulderY + 31;

  const tensionOpacity = 0.25 + 0.6 * t;
  const showAngleGuide = t > 0.62;

  return (
    <svg
      viewBox="0 0 320 200"
      role="img"
      aria-label={`Animasi figur manusia 2D untuk ${name}`}
      className="h-full w-full select-none"
    >
      <title>{`Demonstrasi ${name}`}</title>
      <desc>
        Ilustrasi animasi atlet melakukan Bulgarian Split Squat dari posisi awal
        hingga tekukan lutut 90 derajat dan kembali berdiri.
      </desc>

      {/* Background atmosphere */}
      <rect x="0" y="0" width="320" height="200" fill="var(--surface-2)" />
      <ellipse
        cx="172"
        cy="104"
        rx="115"
        ry="78"
        fill="var(--accent)"
        opacity="0.06"
      />

      {/* Subtle floor line & contact shadow */}
      <line
        x1="20"
        y1={floorY}
        x2="300"
        y2={floorY}
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.45"
      />
      <ellipse
        cx={frontAnkleX + 6}
        cy={floorY + 1}
        rx={18 + 4 * t}
        ry="3"
        fill="var(--foreground)"
        opacity="0.14"
      />

      {/* Support bench on the left */}
      <g>
        <rect
          x="36"
          y={benchTopY + 8}
          width="6"
          height={floorY - (benchTopY + 8)}
          rx="2"
          fill="var(--border-strong)"
          opacity="0.55"
        />
        <rect
          x="84"
          y={benchTopY + 8}
          width="6"
          height={floorY - (benchTopY + 8)}
          rx="2"
          fill="var(--border-strong)"
          opacity="0.55"
        />
        <rect
          x="28"
          y={benchTopY}
          width="68"
          height="10"
          rx="4"
          fill="var(--surface-3)"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />
      </g>

      {/* Rear arm (behind torso, muted depth) */}
      <g opacity="0.55">
        <path
          d={`M ${shoulderX - 3} ${shoulderY + 2} L ${backElbowX} ${backElbowY} L ${backHandX} ${backHandY}`}
          fill="none"
          stroke="var(--muted)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Rear leg (resting on bench, muted depth) */}
      <g opacity="0.6">
        <line
          x1={hipX - 2}
          y1={hipY + 2}
          x2={backKneeX}
          y2={backKneeY}
          stroke="var(--muted)"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <line
          x1={backKneeX}
          y1={backKneeY}
          x2={backAnkleX}
          y2={backAnkleY}
          stroke="var(--muted)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Rear shoe resting on bench */}
        <path
          d={`M ${backAnkleX + 4} ${backAnkleY - 2} L ${backAnkleX - 10} ${backAnkleY + 4} L ${backAnkleX - 4} ${backAnkleY + 6} Z`}
          fill="var(--muted)"
        />
      </g>

      {/* Torso */}
      <line
        x1={hipX}
        y1={hipY}
        x2={shoulderX}
        y2={shoulderY}
        stroke="var(--foreground)"
        strokeWidth="18"
        strokeLinecap="round"
      />

      {/* Head */}
      <circle cx={headX} cy={headY} r="10.5" fill="var(--foreground)" />

      {/* Front working leg (quad + glute + calf) */}
      <g>
        {/* Thigh */}
        <line
          x1={hipX}
          y1={hipY}
          x2={frontKneeX}
          y2={frontKneeY}
          stroke="var(--foreground)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Target quad/glute muscle activation highlight */}
        <line
          x1={hipX + 4}
          y1={hipY + 1}
          x2={frontKneeX - 4}
          y2={frontKneeY - 2}
          stroke="var(--accent)"
          strokeWidth="6"
          strokeLinecap="round"
          opacity={tensionOpacity}
        />
        {/* Shin */}
        <line
          x1={frontKneeX}
          y1={frontKneeY}
          x2={frontAnkleX}
          y2={frontAnkleY}
          stroke="var(--foreground)"
          strokeWidth="10.5"
          strokeLinecap="round"
        />
        {/* Running shoe planted flat */}
        <path
          d={`M ${frontAnkleX - 5} ${frontAnkleY + 2} L ${frontAnkleX + 18} ${frontAnkleY + 4} C ${frontAnkleX + 21} ${frontAnkleY + 4}, ${frontAnkleX + 21} ${floorY}, ${frontAnkleX + 17} ${floorY} L ${frontAnkleX - 6} ${floorY} Z`}
          fill="var(--foreground)"
        />
        <line
          x1={frontAnkleX - 5}
          y1={floorY - 1}
          x2={frontAnkleX + 17}
          y2={floorY - 1}
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* 90-degree knee angle cue at peak depth */}
      {showAngleGuide && (
        <g opacity={Math.min(1, (t - 0.62) / 0.25)}>
          <path
            d={`M ${frontKneeX - 15} ${frontKneeY - 2} A 15 15 0 0 0 ${frontKneeX + 1} ${frontKneeY + 15}`}
            fill="none"
            stroke="var(--volt)"
            strokeWidth="2"
            strokeDasharray="3 2"
          />
          <circle cx={frontKneeX} cy={frontKneeY} r="3" fill="var(--volt)" />
        </g>
      )}

      {/* Front arm + dumbbell */}
      <g>
        <path
          d={`M ${shoulderX} ${shoulderY + 2} L ${elbowX} ${elbowY} L ${handX} ${handY}`}
          fill="none"
          stroke="var(--foreground)"
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Dumbbell */}
        <line
          x1={handX - 7}
          y1={handY + 2}
          x2={handX + 7}
          y2={handY + 2}
          stroke="var(--muted)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <rect
          x={handX - 10}
          y={handY - 3}
          width="4.5"
          height="10"
          rx="1.5"
          fill="var(--accent)"
        />
        <rect
          x={handX + 5.5}
          y={handY - 3}
          width="4.5"
          height="10"
          rx="1.5"
          fill="var(--accent)"
        />
      </g>
    </svg>
  );
}
