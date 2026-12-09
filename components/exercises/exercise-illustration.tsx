"use client";

import * as React from "react";

type PostureVariant =
  | "squat"
  | "hinge"
  | "lunge"
  | "calf"
  | "bridge"
  | "core_supine"
  | "plank"
  | "plyo"
  | "yoga_dog"
  | "wall_legs"
  | "mobility_hip"
  | "mobility_thoracic";

function resolvePosture(slug: string, category: string): PostureVariant {
  const s = slug.toLowerCase();
  if (s.includes("squat")) return "squat";
  if (s.includes("rdl") || s.includes("hamstring")) return "hinge";
  if (
    s.includes("lunge") ||
    s.includes("split") ||
    s.includes("step-up") ||
    s.includes("greatest") ||
    s.includes("kneeling")
  ) {
    return "lunge";
  }
  if (
    s.includes("calf") ||
    s.includes("soleus") ||
    s.includes("tibialis") ||
    s.includes("ankle") ||
    s.includes("foot")
  ) {
    return "calf";
  }
  if (
    s.includes("bridge") ||
    s.includes("pelvic") ||
    s.includes("pigeon") ||
    s.includes("abduction")
  ) {
    return "bridge";
  }
  if (s.includes("plank") || s.includes("bird-dog")) return "plank";
  if (s.includes("dead-bug") || s.includes("floss")) return "core_supine";
  if (s.includes("downward-dog")) return "yoga_dog";
  if (s.includes("legs-up-the-wall")) return "wall_legs";
  if (s.includes("thoracic") || s.includes("pallof"))
    return "mobility_thoracic";
  if (s.includes("90-90") || s.includes("band-walk") || s.includes("swings")) {
    return "mobility_hip";
  }
  if (
    s.includes("skip") ||
    s.includes("hop") ||
    s.includes("pogo") ||
    s.includes("bound") ||
    category === "plyometrics"
  ) {
    return "plyo";
  }
  if (category === "yoga") return "yoga_dog";
  if (category === "pilates") return "core_supine";
  if (category === "mobility") return "mobility_hip";
  return "squat";
}

interface ExerciseIllustrationProps {
  slug: string;
  name: string;
  category: string;
  className?: string;
}

/**
 * Crisp Neo-Pop Athletic SVG line illustration using theme tokens only (no hardcoded hex).
 */
export function ExerciseIllustration({
  slug,
  name,
  category,
  className,
}: ExerciseIllustrationProps) {
  const titleId = React.useId();
  const variant = resolvePosture(slug, category);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 140"
      role="img"
      aria-labelledby={titleId}
      className={className}
    >
      <title id={titleId}>{`Ilustrasi gerakan ${name}`}</title>
      <rect
        x="2"
        y="2"
        width="196"
        height="136"
        rx="14"
        className="fill-surface-2 stroke-border"
        strokeWidth="2"
      />
      {/* Ground line */}
      <line
        x1="22"
        y1="118"
        x2="178"
        y2="118"
        className="stroke-border-strong/30"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {variant === "squat" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="96" cy="34" r="9" className="stroke-foreground" />
          <path
            d="M95 44 L80 76 L112 82 L106 116"
            className="stroke-foreground"
          />
          <path d="M90 54 L120 62" className="stroke-foreground" />
          <path d="M80 76 L72 116" className="stroke-muted" strokeWidth="3.5" />
          <path
            d="M62 66 L62 86"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <path
            d="M57 81 L62 88 L67 81"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <circle
            cx="112"
            cy="82"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "hinge" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="136" cy="52" r="9" className="stroke-foreground" />
          <path d="M127 56 L84 62 L44 58" className="stroke-foreground" />
          <path d="M84 62 L88 116" className="stroke-foreground" />
          <path d="M112 60 L114 92" className="stroke-foreground" />
          <circle
            cx="84"
            cy="62"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
          <path
            d="M44 48 L36 48"
            className="stroke-secondary"
            strokeWidth="3"
          />
        </g>
      ) : null}

      {variant === "lunge" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="104" cy="30" r="9" className="stroke-foreground" />
          <path d="M102 40 L98 76" className="stroke-foreground" />
          <path d="M98 76 L130 80 L132 116" className="stroke-foreground" />
          <path d="M98 76 L68 96 L58 116" className="stroke-foreground" />
          <path
            d="M102 52 L124 44"
            className="stroke-muted"
            strokeWidth="3.5"
          />
          <circle
            cx="130"
            cy="80"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
          <path
            d="M86 58 L86 78"
            className="stroke-secondary"
            strokeWidth="3"
          />
        </g>
      ) : null}

      {variant === "calf" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect
            x="76"
            y="102"
            width="48"
            height="16"
            rx="4"
            className="fill-surface-3 stroke-border-strong/40"
            strokeWidth="2"
          />
          <circle cx="100" cy="24" r="8" className="stroke-foreground" />
          <path
            d="M100 33 L100 66 L104 94 L112 102"
            className="stroke-foreground"
          />
          <path d="M100 66 L88 86" className="stroke-muted" strokeWidth="3.5" />
          <path d="M100 44 L126 50" className="stroke-foreground" />
          <line
            x1="132"
            y1="30"
            x2="132"
            y2="118"
            className="stroke-border-strong/40"
            strokeWidth="3"
          />
          <path
            d="M62 90 L62 72"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <path
            d="M57 77 L62 70 L67 77"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <circle
            cx="104"
            cy="94"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "bridge" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="48" cy="105" r="8" className="stroke-foreground" />
          <path
            d="M56 108 L78 106 L112 76 L138 92 L138 116"
            className="stroke-foreground"
          />
          <path
            d="M112 76 L146 56"
            className="stroke-secondary"
            strokeWidth="3.5"
          />
          <path
            d="M112 64 L112 50"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <path
            d="M107 55 L112 48 L117 55"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <circle
            cx="112"
            cy="76"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "core_supine" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="52" cy="102" r="8" className="stroke-foreground" />
          <path d="M60 108 L118 108" className="stroke-foreground" />
          <path d="M78 108 L78 72" className="stroke-foreground" />
          <path d="M78 108 L46 84" className="stroke-muted" strokeWidth="3.5" />
          <path d="M118 108 L118 78 L146 78" className="stroke-foreground" />
          <path
            d="M118 108 L156 98"
            className="stroke-secondary"
            strokeWidth="3.5"
          />
          <circle
            cx="98"
            cy="108"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "plank" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="144" cy="72" r="8" className="stroke-foreground" />
          <path d="M135 76 L62 96 L46 116" className="stroke-foreground" />
          <path d="M128 80 L128 116" className="stroke-foreground" />
          <path
            d="M62 96 L38 92"
            className="stroke-secondary"
            strokeWidth="3.5"
          />
          <circle
            cx="96"
            cy="87"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "plyo" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="102" cy="28" r="9" className="stroke-foreground" />
          <path d="M100 38 L94 68" className="stroke-foreground" />
          <path d="M94 68 L124 66 L124 90" className="stroke-foreground" />
          <path d="M94 68 L84 96 L80 110" className="stroke-foreground" />
          <path d="M100 48 L122 38" className="stroke-foreground" />
          <path d="M100 48 L78 58" className="stroke-muted" strokeWidth="3.5" />
          <path
            d="M56 82 A24 24 0 0 1 70 52"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <circle
            cx="124"
            cy="66"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "yoga_dog" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M50 116 L98 48 L148 116" className="stroke-foreground" />
          <circle cx="128" cy="76" r="8" className="stroke-foreground" />
          <path
            d="M98 34 A18 18 0 0 1 118 44"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <circle
            cx="98"
            cy="48"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "wall_legs" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line
            x1="146"
            y1="22"
            x2="146"
            y2="118"
            className="stroke-border-strong/40"
            strokeWidth="3.5"
          />
          <circle cx="62" cy="108" r="8" className="stroke-foreground" />
          <path d="M70 112 L134 112 L134 36" className="stroke-foreground" />
          <path
            d="M96 112 L114 96"
            className="stroke-muted"
            strokeWidth="3.5"
          />
          <circle
            cx="134"
            cy="112"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "mobility_hip" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="100" cy="42" r="8" className="stroke-foreground" />
          <path d="M100 52 L100 94" className="stroke-foreground" />
          <path d="M100 94 L130 96 L116 116" className="stroke-foreground" />
          <path d="M100 94 L70 96 L82 116" className="stroke-foreground" />
          <path
            d="M62 76 C76 62 124 62 138 76"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <circle
            cx="100"
            cy="94"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}

      {variant === "mobility_thoracic" ? (
        <g
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="70" cy="70" r="8" className="stroke-foreground" />
          <path d="M76 76 L104 102 L144 102" className="stroke-foreground" />
          <path d="M144 102 L126 116" className="stroke-foreground" />
          <path d="M94 92 L128 52" className="stroke-foreground" />
          <path d="M94 92 L58 92" className="stroke-muted" strokeWidth="3.5" />
          <path
            d="M74 52 A32 32 0 0 1 124 46"
            className="stroke-secondary"
            strokeWidth="3"
          />
          <circle
            cx="94"
            cy="92"
            r="5"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
          />
        </g>
      ) : null}
    </svg>
  );
}
