"use client";

import * as React from "react";

interface RigSpec {
  kind:
    | "squat"
    | "split_squat"
    | "reverse_lunge"
    | "rdl"
    | "calf_step"
    | "calf_seated"
    | "tibialis_wall"
    | "bridge"
    | "hamstring_slide"
    | "dead_bug"
    | "leg_floss"
    | "side_abduction"
    | "side_plank"
    | "bird_dog"
    | "downward_dog"
    | "legs_wall"
    | "pogo_hop"
    | "a_skip"
    | "hop_stick"
    | "step_up"
    | "lunge_twist"
    | "ankle_rock"
    | "open_book"
    | "hip_90_90"
    | "band_walk"
    | "pallof_press"
    | "leg_swing"
    | "toe_yoga";
  cueA: string;
  cueB: string;
  muscleHint: string;
}

const SLUG_TO_RIG: Record<string, RigSpec> = {
  "bodyweight-squat": {
    kind: "squat",
    cueA: "Turunkan pinggul",
    cueB: "Dorong lewat tumit",
    muscleHint: "Paha Depan & Glutes",
  },
  "bulgarian-split-squat": {
    kind: "split_squat",
    cueA: "Kaki belakang di bangku",
    cueB: "Lutut depan stabil 90°",
    muscleHint: "Paha Depan & Glutes",
  },
  "reverse-lunge-overhead-reach": {
    kind: "reverse_lunge",
    cueA: "Langkah mundur 90°",
    cueB: "Dorong kembali berdiri",
    muscleHint: "Glutes & Core",
  },
  "single-leg-rdl": {
    kind: "rdl",
    cueA: "Engsel pinggul ke depan",
    cueB: "Kaki belakang sejajar",
    muscleHint: "Hamstring & Glutes",
  },
  "bent-knee-calf-raise": {
    kind: "calf_step",
    cueA: "Turunkan tumit pelan",
    cueB: "Angkat jinjit maksimal",
    muscleHint: "Betis & Achilles",
  },
  "seated-soleus-calf-raise": {
    kind: "calf_seated",
    cueA: "Lutut duduk 90°",
    cueB: "Angkat tumit ke atas",
    muscleHint: "Soleus & Achilles",
  },
  "tibialis-anterior-raise": {
    kind: "tibialis_wall",
    cueA: "Sandar punggung di dinding",
    cueB: "Tarik jari kaki ke atas",
    muscleHint: "Tulang Kering Depan",
  },
  "glute-bridge-single": {
    kind: "bridge",
    cueA: "Satu kaki terangkat",
    cueB: "Dorong pinggul lurus",
    muscleHint: "Glutes & Hamstring",
  },
  "pelvic-curl-articulation": {
    kind: "bridge",
    cueA: "Gulung pinggul naik",
    cueB: "Tahan panggul rata",
    muscleHint: "Glutes & Core Bawah",
  },
  "nordic-hamstring-eccentric": {
    kind: "hamstring_slide",
    cueA: "Pinggul posisi bridge",
    cueB: "Geser tumit maju pelan",
    muscleHint: "Hamstring Eksentrik",
  },
  "dead-bug": {
    kind: "dead_bug",
    cueA: "Punggung menempel matras",
    cueB: "Turunkan lengan & kaki silang",
    muscleHint: "Core Dalam",
  },
  "active-hamstring-floss": {
    kind: "leg_floss",
    cueA: "Pegang paha 90°",
    cueB: "Luruskan lutut ke atas",
    muscleHint: "Hamstring & Saraf",
  },
  "reclined-pigeon-figure-four": {
    kind: "leg_floss",
    cueA: "Silangkan pergelangan kaki",
    cueB: "Tarik paha ke dada",
    muscleHint: "Piriformis & Pinggul",
  },
  "side-lying-hip-abduction": {
    kind: "side_abduction",
    cueA: "Panggul tegak lurus",
    cueB: "Angkat tungkai atas 30°",
    muscleHint: "Gluteus Medius",
  },
  "side-plank-hip-dip": {
    kind: "side_plank",
    cueA: "Siku sejajar bahu",
    cueB: "Angkat pinggul garis lurus",
    muscleHint: "Obliques & Glute Med",
  },
  "copenhagen-adductor-plank": {
    kind: "side_plank",
    cueA: "Lutut atas di bangku",
    cueB: "Tahan pinggul sejajar",
    muscleHint: "Adduktor & Core",
  },
  "bird-dog-core-control": {
    kind: "bird_dog",
    cueA: "Merangkak punggung rata",
    cueB: "Panjangkan lengan & kaki silang",
    muscleHint: "Core & Punggung",
  },
  "downward-dog-pedal": {
    kind: "downward_dog",
    cueA: "Posisi huruf V terbalik",
    cueB: "Tekan tumit bergantian",
    muscleHint: "Betis & Hamstring",
  },
  "legs-up-the-wall-viparita": {
    kind: "legs_wall",
    cueA: "Panggul dekat dinding",
    cueB: "Napas diafragma santai",
    muscleHint: "Pemulihan Kaki",
  },
  "pogo-hops": {
    kind: "pogo_hop",
    cueA: "Kontak tanah singkat",
    cueB: "Pantulan pergelangan kaki",
    muscleHint: "Elastisitas Achilles",
  },
  "a-skip-running-drill": {
    kind: "a_skip",
    cueA: "Angkat lutut sejajar pinggul",
    cueB: "Telapak kaki dorsifleksi",
    muscleHint: "Hip Flexor & Irama",
  },
  "single-leg-hop-stick": {
    kind: "hop_stick",
    cueA: "Tolak ke depan ringan",
    cueB: "Tahan mendarat 2 detik",
    muscleHint: "Stabilitas Lutut",
  },
  "bounding-strides-drill": {
    kind: "a_skip",
    cueA: "Dorong langkah bertenaga",
    cueB: "Ayun lengan berirama",
    muscleHint: "Power Glutes & Betis",
  },
  "step-up-knee-drive": {
    kind: "step_up",
    cueA: "Dorong lewat tumit depan",
    cueB: "Angkat lutut tinggi",
    muscleHint: "Glutes & Dorongan Lari",
  },
  "world-greatest-stretch": {
    kind: "lunge_twist",
    cueA: "Lunge panjang tangan di matras",
    cueB: "Putar dada & lengan ke atas",
    muscleHint: "Pinggul & Punggung Atas",
  },
  "half-kneeling-hip-flexor-pulse": {
    kind: "ankle_rock",
    cueA: "Kencangkan bokong belakang",
    cueB: "Dorong pinggul sedikit maju",
    muscleHint: "Hip Flexor",
  },
  "low-lunge-anjaneyasana": {
    kind: "lunge_twist",
    cueA: "Lutut belakang bertumpu",
    cueB: "Angkat lengan regang samping",
    muscleHint: "Psoas & Pinggul",
  },
  "ankle-dorsiflexion-rock": {
    kind: "ankle_rock",
    cueA: "Tumit menempel lantai",
    cueB: "Dorong lutut ke dinding",
    muscleHint: "Mobilitas Pergelangan",
  },
  "thoracic-open-book": {
    kind: "open_book",
    cueA: "Lutut menempel matras",
    cueB: "Buka lengan putar dada",
    muscleHint: "Toraks & Bahu",
  },
  "hip-90-90-switch": {
    kind: "hip_90_90",
    cueA: "Kedua lutut sudut 90°",
    cueB: "Putar lutut ke sisi lain",
    muscleHint: "Rotasi Pinggul",
  },
  "monster-band-walk": {
    kind: "band_walk",
    cueA: "Lutut seperempat squat",
    cueB: "Langkah samping jaga karet",
    muscleHint: "Gluteus Medius",
  },
  "pallof-press-anti-rotation": {
    kind: "pallof_press",
    cueA: "Panggul terkunci menghadap depan",
    cueB: "Dorong karet lurus ke depan",
    muscleHint: "Anti-Rotasi Core",
  },
  "leg-swings-frontal-sagittal": {
    kind: "leg_swing",
    cueA: "Tangan bertumpu dinding",
    cueB: "Ayunkan tungkai terkontrol",
    muscleHint: "Pemanasan Pinggul",
  },
  "calf-plantar-roll-release": {
    kind: "toe_yoga",
    cueA: "Tekan bola ibu jari",
    cueB: "Angkat jari kaki bergantian",
    muscleHint: "Lengkung Telapak Kaki",
  },
};

const DEFAULT_RIG: RigSpec = {
  kind: "squat",
  cueA: "Posisi awal terkontrol",
  cueB: "Lakukan gerakan penuh",
  muscleHint: "Penguatan Pelari",
};

export function getExerciseMotionSpec(slug: string): RigSpec {
  return SLUG_TO_RIG[slug] ?? DEFAULT_RIG;
}

/**
 * Clean, studio-lit biomechanical athletic figure animation SVG.
 * Uses only theme tokens (foreground, primary, secondary, surface, border)
 * so dark OLED and light ice-slate modes render at crisp AA contrast.
 */
export function ExerciseMotionSvg({
  slug,
  name,
  paused = false,
}: {
  slug: string;
  name: string;
  paused?: boolean;
}) {
  const spec = getExerciseMotionSpec(slug);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 320 190"
      role="img"
      aria-label={`Animasi panduan gerakan ${name}: ${spec.cueA} lalu ${spec.cueB}`}
      data-motion-paused={paused ? "true" : "false"}
      className="h-full w-full select-none"
    >
      <title>{`Animasi ${name}`}</title>

      {/* Studio subtle grid lines */}
      <g className="stroke-border" strokeWidth="1" opacity="0.5">
        <line x1="20" y1="158" x2="300" y2="158" strokeWidth="2" />
        <line x1="20" y1="54" x2="300" y2="54" strokeDasharray="3 5" />
        <line x1="20" y1="106" x2="300" y2="106" strokeDasharray="3 5" />
      </g>

      {renderRigContent(spec.kind)}
    </svg>
  );
}

function renderRigContent(kind: RigSpec["kind"]) {
  switch (kind) {
    case "calf_step":
      return (
        <g>
          {/* Step block */}
          <rect
            x="55"
            y="128"
            width="102"
            height="30"
            rx="4"
            className="fill-surface-2 stroke-border-strong/40"
            strokeWidth="2"
          />
          {/* Lower-leg & calf focus (clear zoom view!) */}
          <g
            className="stroke-foreground"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {/* Fixed upper knee/shin */}
            <path
              d="M138 22 L148 92"
              strokeWidth="18"
              className="stroke-foreground/85"
            />
            {/* Glowing active gastroc/soleus calf band */}
            <path
              d="M136 44 Q124 66 140 84"
              fill="none"
              strokeWidth="7"
              className="stroke-primary"
            />
            <circle
              cx="148"
              cy="112"
              r="7"
              className="fill-surface stroke-primary"
              strokeWidth="3"
            />
          </g>
          {/* Articulated Foot pivoting cleanly on the ball of foot at step edge */}
          <g
            className="cad-anim"
            style={{
              transformOrigin: "152px 124px",
              animation: "cad-calf-raise 2.2s ease-in-out infinite",
            }}
          >
            {/* Heel + midfoot + forefoot */}
            <path
              d="M116 126 Q134 128 156 126 L186 126 Q194 126 192 118 L162 110 L144 108 Q128 112 116 126 Z"
              className="fill-foreground/90 stroke-primary"
              strokeWidth="2.5"
            />
          </g>
          {/* Clear bidirectional vertical arrow showing heel travel */}
          <g
            className="cad-anim stroke-primary"
            style={{ animation: "cad-pulse-arrow 2.2s ease-in-out infinite" }}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          >
            <line x1="220" y1="138" x2="220" y2="82" />
            <polyline points="212,92 220,82 228,92" />
            <polyline points="212,128 220,138 228,128" />
          </g>
        </g>
      );

    case "calf_seated":
      return (
        <g>
          {/* Chair */}
          <path
            d="M84 98 L136 98 M94 98 L94 158 M132 98 L132 158"
            className="stroke-border-strong/50"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* Seated Torso + Thigh */}
          <g strokeLinecap="round" strokeLinejoin="round">
            <circle cx="110" cy="36" r="11" className="fill-foreground" />
            <line
              x1="110"
              y1="50"
              x2="108"
              y2="96"
              className="stroke-foreground"
              strokeWidth="14"
            />
            <line
              x1="108"
              y1="96"
              x2="174"
              y2="96"
              className="stroke-foreground"
              strokeWidth="14"
            />
            {/* Light dumbbell on knee */}
            <rect
              x="160"
              y="76"
              width="22"
              height="12"
              rx="4"
              className="fill-secondary"
            />
          </g>
          {/* Moving lower leg lifting heel */}
          <g
            className="cad-anim"
            style={{
              transformOrigin: "194px 154px",
              animation: "cad-bob-up 2.1s ease-in-out infinite",
            }}
          >
            <line
              x1="174"
              y1="96"
              x2="174"
              y2="148"
              className="stroke-primary"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M168 152 L202 152"
              className="stroke-foreground"
              strokeWidth="10"
              strokeLinecap="round"
            />
          </g>
        </g>
      );

    case "tibialis_wall":
      return (
        <g>
          {/* Wall */}
          <rect
            x="70"
            y="20"
            width="12"
            height="138"
            rx="3"
            className="fill-surface-2 stroke-border-strong/40"
            strokeWidth="2"
          />
          {/* Leaning straight body */}
          <g strokeLinecap="round">
            <circle cx="102" cy="34" r="11" className="fill-foreground" />
            <line
              x1="94"
              y1="48"
              x2="118"
              y2="102"
              className="stroke-foreground"
              strokeWidth="14"
            />
            <line
              x1="118"
              y1="102"
              x2="148"
              y2="152"
              className="stroke-foreground"
              strokeWidth="12"
            />
            {/* Shin highlight */}
            <line
              x1="136"
              y1="120"
              x2="150"
              y2="146"
              className="stroke-primary"
              strokeWidth="5"
            />
          </g>
          {/* Foot pivoting at heel lifting forefoot */}
          <g
            className="cad-anim"
            style={{
              transformOrigin: "148px 154px",
              animation: "cad-toe-lift 2s ease-in-out infinite",
            }}
          >
            <path
              d="M144 154 L184 154"
              className="stroke-primary"
              strokeWidth="10"
              strokeLinecap="round"
            />
          </g>
          <g
            className="cad-anim stroke-primary"
            style={{ animation: "cad-pulse-arrow 2s ease-in-out infinite" }}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          >
            <path d="M196 148 Q206 130 194 116" />
            <polyline points="189,124 194,116 202,120" />
          </g>
        </g>
      );

    case "split_squat":
    case "squat":
    case "reverse_lunge":
      return (
        <g>
          {kind === "split_squat" ? (
            <rect
              x="74"
              y="122"
              width="44"
              height="36"
              rx="4"
              className="fill-surface-2 stroke-border-strong/40"
              strokeWidth="2"
            />
          ) : null}
          {/* Standing front foot */}
          <line
            x1="176"
            y1="154"
            x2="202"
            y2="154"
            className="stroke-foreground"
            strokeWidth="9"
            strokeLinecap="round"
          />
          {/* Rear support */}
          {kind === "split_squat" ? (
            <line
              x1="106"
              y1="122"
              x2="136"
              y2="136"
              className="stroke-foreground/75"
              strokeWidth="10"
              strokeLinecap="round"
            />
          ) : kind === "reverse_lunge" ? (
            <line
              x1="114"
              y1="154"
              x2="130"
              y2="154"
              className="stroke-foreground/75"
              strokeWidth="9"
              strokeLinecap="round"
            />
          ) : null}
          {/* Animated descending athletic torso + thigh */}
          <g
            className="cad-anim"
            style={{ animation: "cad-bob-down 2.4s ease-in-out infinite" }}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="164" cy="36" r="11" className="fill-foreground" />
            <line
              x1="162"
              y1="50"
              x2="154"
              y2="96"
              className="stroke-foreground"
              strokeWidth="15"
            />
            {/* Front thigh */}
            <line
              x1="154"
              y1="96"
              x2="184"
              y2="122"
              className="stroke-primary"
              strokeWidth="12"
            />
            {/* Front shin */}
            <line
              x1="184"
              y1="122"
              x2="180"
              y2="152"
              className="stroke-foreground"
              strokeWidth="11"
            />
            {/* Arms forward counterbalance */}
            <line
              x1="162"
              y1="58"
              x2="196"
              y2="66"
              className="stroke-foreground/85"
              strokeWidth="8"
            />
          </g>
          <g
            className="cad-anim stroke-primary"
            style={{ animation: "cad-pulse-arrow 2.4s ease-in-out infinite" }}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          >
            <line x1="234" y1="68" x2="234" y2="112" />
            <polyline points="227,104 234,112 241,104" />
          </g>
        </g>
      );

    case "rdl":
      return (
        <g>
          {/* Standing leg */}
          <line
            x1="154"
            y1="96"
            x2="154"
            y2="154"
            className="stroke-foreground"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <line
            x1="150"
            y1="154"
            x2="172"
            y2="154"
            className="stroke-foreground"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <line
            x1="154"
            y1="96"
            x2="154"
            y2="126"
            className="stroke-primary"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Hinged torso + straight elevated trail leg rotating around hip (154, 92) */}
          <g
            className="cad-anim"
            style={{
              transformOrigin: "154px 92px",
              animation: "cad-hinge-torso 2.6s ease-in-out infinite",
            }}
            strokeLinecap="round"
          >
            <circle cx="154" cy="34" r="11" className="fill-foreground" />
            <line
              x1="154"
              y1="48"
              x2="154"
              y2="92"
              className="stroke-foreground"
              strokeWidth="14"
            />
            <line
              x1="154"
              y1="92"
              x2="154"
              y2="146"
              className="stroke-primary"
              strokeWidth="10"
            />
            {/* Arms reaching down */}
            <line
              x1="160"
              y1="56"
              x2="174"
              y2="94"
              className="stroke-foreground/80"
              strokeWidth="7"
            />
          </g>
        </g>
      );

    case "bridge":
    case "hamstring_slide":
      return (
        <g>
          {/* Mat */}
          <rect
            x="44"
            y="152"
            width="232"
            height="6"
            rx="3"
            className="fill-surface-2 stroke-border-strong/30"
          />
          {/* Head & shoulders fixed on mat */}
          <circle cx="84" cy="138" r="11" className="fill-foreground" />
          {/* Foot planted */}
          <line
            x1="214"
            y1="150"
            x2="232"
            y2="150"
            className="stroke-foreground"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {/* Animated Pelvis & Spine */}
          <g
            className="cad-anim"
            style={{
              transformOrigin: "96px 142px",
              animation:
                kind === "hamstring_slide"
                  ? "cad-lateral-step 2.8s ease-in-out infinite"
                  : "cad-bridge-lift 2.4s ease-in-out infinite",
            }}
            strokeLinecap="round"
          >
            <line
              x1="96"
              y1="142"
              x2="164"
              y2="122"
              className="stroke-foreground"
              strokeWidth="14"
            />
            <line
              x1="164"
              y1="122"
              x2="216"
              y2="146"
              className="stroke-primary"
              strokeWidth="12"
            />
            {kind === "bridge" ? (
              <line
                x1="164"
                y1="122"
                x2="216"
                y2="82"
                className="stroke-secondary"
                strokeWidth="9"
              />
            ) : null}
          </g>
          <g
            className="cad-anim stroke-primary"
            style={{ animation: "cad-pulse-arrow 2.4s ease-in-out infinite" }}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          >
            <line x1="164" y1="108" x2="164" y2="76" />
            <polyline points="157,84 164,76 171,84" />
          </g>
        </g>
      );

    case "dead_bug":
    case "leg_floss":
      return (
        <g>
          <rect
            x="44"
            y="152"
            width="232"
            height="6"
            rx="3"
            className="fill-surface-2 stroke-border-strong/30"
          />
          {/* Supine torso fixed */}
          <circle cx="88" cy="138" r="11" className="fill-foreground" />
          <line
            x1="102"
            y1="142"
            x2="188"
            y2="142"
            className="stroke-foreground"
            strokeWidth="14"
            strokeLinecap="round"
          />
          {/* Core band highlight */}
          <rect
            x="134"
            y="135"
            width="32"
            height="12"
            rx="6"
            className="fill-primary/40 stroke-primary"
            strokeWidth="2"
          />
          {/* Opposite moving arm & leg */}
          <g
            className="cad-anim"
            style={{
              transformOrigin: "108px 136px",
              animation: "cad-arm-reach 2.5s ease-in-out infinite",
            }}
          >
            <line
              x1="108"
              y1="136"
              x2="108"
              y2="82"
              className="stroke-secondary"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </g>
          <g
            className="cad-anim"
            style={{
              transformOrigin: "184px 136px",
              animation: "cad-leg-swing-a 2.5s ease-in-out infinite",
            }}
          >
            <line
              x1="184"
              y1="136"
              x2="184"
              y2="82"
              className="stroke-primary"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <line
              x1="184"
              y1="82"
              x2="218"
              y2="82"
              className="stroke-primary"
              strokeWidth="9"
              strokeLinecap="round"
            />
          </g>
        </g>
      );

    case "side_plank":
    case "side_abduction":
      return (
        <g>
          <rect
            x="44"
            y="152"
            width="232"
            height="6"
            rx="3"
            className="fill-surface-2 stroke-border-strong/30"
          />
          <line
            x1="92"
            y1="146"
            x2="112"
            y2="146"
            className="stroke-foreground"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <g
            className="cad-anim"
            style={{
              transformOrigin: "234px 146px",
              animation: "cad-bridge-lift 2.4s ease-in-out infinite",
            }}
            strokeLinecap="round"
          >
            <circle cx="88" cy="108" r="10" className="fill-foreground" />
            <line
              x1="100"
              y1="114"
              x2="168"
              y2="128"
              className="stroke-foreground"
              strokeWidth="14"
            />
            <line
              x1="168"
              y1="128"
              x2="234"
              y2="144"
              className="stroke-primary"
              strokeWidth="11"
            />
            {kind === "side_abduction" ? (
              <line
                x1="168"
                y1="126"
                x2="232"
                y2="96"
                className="stroke-secondary"
                strokeWidth="10"
              />
            ) : null}
          </g>
        </g>
      );

    case "bird_dog":
    case "downward_dog":
    case "legs_wall":
      return kind === "legs_wall" ? (
        <g>
          <rect
            x="242"
            y="20"
            width="12"
            height="138"
            rx="3"
            className="fill-surface-2 stroke-border-strong/40"
          />
          <rect
            x="44"
            y="152"
            width="200"
            height="6"
            rx="3"
            className="fill-surface-2"
          />
          <circle cx="96" cy="138" r="11" className="fill-foreground" />
          <line
            x1="110"
            y1="144"
            x2="226"
            y2="144"
            className="stroke-foreground"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <line
            x1="228"
            y1="144"
            x2="228"
            y2="42"
            className="stroke-primary"
            strokeWidth="12"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <g>
          <rect
            x="44"
            y="152"
            width="232"
            height="6"
            rx="3"
            className="fill-surface-2 stroke-border-strong/30"
          />
          {/* Quadruped fixed base */}
          <line
            x1="120"
            y1="104"
            x2="112"
            y2="150"
            className="stroke-foreground"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <line
            x1="196"
            y1="104"
            x2="202"
            y2="150"
            className="stroke-foreground"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <circle cx="104" cy="96" r="10" className="fill-foreground" />
          <line
            x1="118"
            y1="102"
            x2="196"
            y2="102"
            className="stroke-foreground"
            strokeWidth="14"
            strokeLinecap="round"
          />
          {/* Extending opposite arm and leg */}
          <g
            className="cad-anim"
            style={{
              transformOrigin: "120px 102px",
              animation: "cad-arm-reach 2.4s ease-in-out infinite",
            }}
          >
            <line
              x1="120"
              y1="102"
              x2="68"
              y2="94"
              className="stroke-secondary"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </g>
          <g
            className="cad-anim"
            style={{
              transformOrigin: "196px 102px",
              animation: "cad-leg-swing-a 2.4s ease-in-out infinite",
            }}
          >
            <line
              x1="196"
              y1="102"
              x2="256"
              y2="96"
              className="stroke-primary"
              strokeWidth="10"
              strokeLinecap="round"
            />
          </g>
        </g>
      );

    case "pogo_hop":
    case "a_skip":
    case "hop_stick":
    case "step_up":
      return (
        <g>
          {kind === "step_up" ? (
            <rect
              x="138"
              y="122"
              width="68"
              height="36"
              rx="4"
              className="fill-surface-2 stroke-border-strong/40"
              strokeWidth="2"
            />
          ) : null}
          <g
            className="cad-anim"
            style={{
              animation:
                kind === "pogo_hop"
                  ? "cad-hop-spring 1.2s ease-in-out infinite"
                  : kind === "hop_stick"
                    ? "cad-lateral-step 2.1s ease-in-out infinite"
                    : "cad-bob-up 1.5s ease-in-out infinite",
            }}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="160" cy="34" r="11" className="fill-foreground" />
            <line
              x1="160"
              y1="48"
              x2="156"
              y2="96"
              className="stroke-foreground"
              strokeWidth="14"
            />
            {/* Support leg */}
            <line
              x1="156"
              y1="96"
              x2="152"
              y2="148"
              className="stroke-foreground"
              strokeWidth="11"
            />
            {/* High knee drive leg */}
            <g
              className="cad-anim"
              style={{
                transformOrigin: "156px 96px",
                animation: "cad-knee-drive 1.5s ease-in-out infinite",
              }}
            >
              <line
                x1="156"
                y1="96"
                x2="188"
                y2="88"
                className="stroke-primary"
                strokeWidth="11"
              />
              <line
                x1="188"
                y1="88"
                x2="188"
                y2="116"
                className="stroke-primary"
                strokeWidth="9"
              />
            </g>
          </g>
        </g>
      );

    case "lunge_twist":
    case "ankle_rock":
    case "open_book":
    case "hip_90_90":
      return (
        <g>
          {kind === "ankle_rock" ? (
            <rect
              x="236"
              y="24"
              width="12"
              height="134"
              rx="3"
              className="fill-surface-2 stroke-border-strong/40"
            />
          ) : (
            <rect
              x="44"
              y="152"
              width="232"
              height="6"
              rx="3"
              className="fill-surface-2 stroke-border-strong/30"
            />
          )}
          {/* Kneeling / lunge base */}
          <line
            x1="106"
            y1="150"
            x2="152"
            y2="118"
            className="stroke-foreground/80"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <line
            x1="152"
            y1="118"
            x2="200"
            y2="150"
            className="stroke-foreground"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <circle cx="162" cy="54" r="10" className="fill-foreground" />
          <line
            x1="158"
            y1="66"
            x2="152"
            y2="118"
            className="stroke-foreground"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <g
            className="cad-anim"
            style={{
              transformOrigin: "158px 72px",
              animation:
                kind === "ankle_rock"
                  ? "cad-ankle-rock 2.2s ease-in-out infinite"
                  : "cad-open-book 2.6s ease-in-out infinite",
            }}
          >
            <line
              x1="158"
              y1="72"
              x2="208"
              y2="54"
              className="stroke-primary"
              strokeWidth="9"
              strokeLinecap="round"
            />
          </g>
        </g>
      );

    case "band_walk":
    case "pallof_press":
    case "leg_swing":
    case "toe_yoga":
    default:
      return (
        <g>
          <circle cx="154" cy="36" r="11" className="fill-foreground" />
          <line
            x1="154"
            y1="50"
            x2="154"
            y2="96"
            className="stroke-foreground"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <line
            x1="142"
            y1="96"
            x2="136"
            y2="150"
            className="stroke-foreground"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <g
            className="cad-anim"
            style={{
              transformOrigin: "162px 96px",
              animation:
                kind === "pallof_press"
                  ? "cad-band-press 2.2s ease-in-out infinite"
                  : kind === "leg_swing"
                    ? "cad-leg-swing-a 2.1s ease-in-out infinite"
                    : "cad-lateral-step 2.2s ease-in-out infinite",
            }}
          >
            <line
              x1="162"
              y1="96"
              x2="178"
              y2="150"
              className="stroke-primary"
              strokeWidth="11"
              strokeLinecap="round"
            />
            {kind === "band_walk" ? (
              <line
                x1="138"
                y1="138"
                x2="178"
                y2="138"
                className="stroke-secondary"
                strokeWidth="4"
                strokeDasharray="4 2"
              />
            ) : null}
            {kind === "pallof_press" ? (
              <line
                x1="158"
                y1="64"
                x2="212"
                y2="64"
                className="stroke-secondary"
                strokeWidth="8"
                strokeLinecap="round"
              />
            ) : null}
          </g>
        </g>
      );
  }
}
