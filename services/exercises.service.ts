import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/database.types";
import type { SessionType } from "@/types/training";

export interface ExerciseItem {
  id: string;
  slug: string;
  name: string;
  category: "strength" | "mobility" | "yoga" | "pilates" | "plyometrics";
  bodyPart: string | null;
  targetMuscle: string | null;
  muscles: string[];
  level: "beginner" | "intermediate" | "advanced";
  equipment: string[];
  instructions: string;
  safetyNotes: string | null;
}

export interface SessionExercisesBundle {
  recommended: ExerciseItem[];
  catalog: ExerciseItem[];
  mode: "primary" | "warmup";
}

const PRIORITY_SLUGS_BY_SESSION: Partial<Record<SessionType, string[]>> = {
  strength: [
    "bulgarian-split-squat",
    "single-leg-rdl",
    "glute-bridge-single",
    "bent-knee-calf-raise",
    "side-lying-hip-abduction",
    "dead-bug",
  ],
  mobility: [
    "world-greatest-stretch",
    "ankle-dorsiflexion-rock",
    "hip-90-90-switch",
    "thoracic-open-book",
    "downward-dog-pedal",
    "bird-dog-core-control",
  ],
  cross_training: [
    "dead-bug",
    "bird-dog-core-control",
    "pelvic-curl-articulation",
    "reclined-pigeon-figure-four",
  ],
  recovery: [
    "legs-up-the-wall-viparita",
    "reclined-pigeon-figure-four",
    "ankle-dorsiflexion-rock",
    "downward-dog-pedal",
  ],
  rest: [
    "legs-up-the-wall-viparita",
    "reclined-pigeon-figure-four",
    "hip-90-90-switch",
  ],
};

const DEFAULT_RUNNING_WARMUP_SLUGS = [
  "leg-swings-frontal-sagittal",
  "ankle-dorsiflexion-rock",
  "a-skip-running-drill",
  "world-greatest-stretch",
];

function mapExerciseRow(
  row: Database["public"]["Tables"]["exercises"]["Row"],
): ExerciseItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category as ExerciseItem["category"],
    bodyPart: row.body_part,
    targetMuscle: row.target_muscle,
    muscles: row.muscles ?? [],
    level: row.level as ExerciseItem["level"],
    equipment: row.equipment ?? [],
    instructions: row.instructions,
    safetyNotes: row.safety_notes,
  };
}

/**
 * Pure recommendation helper: picks the most relevant exercises for a given session type.
 */
export function selectExercisesForSession(
  catalog: ExerciseItem[],
  sessionType: SessionType,
): SessionExercisesBundle {
  const isPrimarySession =
    sessionType === "strength" ||
    sessionType === "mobility" ||
    sessionType === "cross_training";

  const preferredSlugs =
    PRIORITY_SLUGS_BY_SESSION[sessionType] ?? DEFAULT_RUNNING_WARMUP_SLUGS;

  const bySlug = new Map(catalog.map((item) => [item.slug, item]));
  const recommended: ExerciseItem[] = [];

  for (const slug of preferredSlugs) {
    const found = bySlug.get(slug);
    if (found) recommended.push(found);
  }

  if (recommended.length === 0) {
    const fallbackCategory =
      sessionType === "strength" ? "strength" : "mobility";
    recommended.push(
      ...catalog
        .filter((item) => item.category === fallbackCategory)
        .slice(0, 4),
    );
  }

  return {
    recommended,
    catalog,
    mode: isPrimarySession ? "primary" : "warmup",
  };
}

/**
 * Loads the shared runner exercise catalog and selects tailored exercises for the session detail UI.
 */
export async function fetchSessionExercises(
  supabase: SupabaseClient<Database>,
  sessionType: SessionType,
): Promise<SessionExercisesBundle> {
  const { data, error } = await supabase
    .from("exercises")
    .select("*")
    .order("category", { ascending: true })
    .order("name", { ascending: true });

  if (error || !data) {
    return {
      recommended: [],
      catalog: [],
      mode:
        sessionType === "strength" || sessionType === "mobility"
          ? "primary"
          : "warmup",
    };
  }

  return selectExercisesForSession(data.map(mapExerciseRow), sessionType);
}
