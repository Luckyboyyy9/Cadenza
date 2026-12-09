import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  selectExercisesForSession,
  type ExerciseItem,
} from "@/services/exercises.service";

const MOCK_CATALOG: ExerciseItem[] = [
  {
    id: "1",
    slug: "bulgarian-split-squat",
    name: "Bulgarian Split Squat",
    category: "strength",
    bodyPart: "lower_legs",
    targetMuscle: "quadriceps",
    muscles: ["quadriceps", "glutes"],
    level: "intermediate",
    equipment: ["bench"],
    instructions: "Turunkan pinggul perlahan.",
    safetyNotes: "Jaga lutut sejajar jari kaki.",
  },
  {
    id: "2",
    slug: "leg-swings-frontal-sagittal",
    name: "Dynamic Leg Swings",
    category: "mobility",
    bodyPart: "hips",
    targetMuscle: "hip_flexors",
    muscles: ["hip_flexors", "hamstrings"],
    level: "beginner",
    equipment: ["wall"],
    instructions: "Ayunkan kaki perlahan ke depan dan samping.",
    safetyNotes: "Mulai dari ayunan kecil.",
  },
];

describe("Exercises Catalog (Prompt 5.1)", () => {
  it("selects primary mode for strength/mobility and warmup mode for running sessions", () => {
    const strengthBundle = selectExercisesForSession(MOCK_CATALOG, "strength");
    expect(strengthBundle.mode).toBe("primary");
    expect(strengthBundle.recommended[0]?.slug).toBe("bulgarian-split-squat");

    const easyBundle = selectExercisesForSession(MOCK_CATALOG, "easy");
    expect(easyBundle.mode).toBe("warmup");
    expect(easyBundle.recommended[0]?.slug).toBe("leg-swings-frontal-sagittal");
  });

  it("contains at least 30 seeded exercises across all runner categories in Supabase", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !secret) return;

    const admin = createClient(url, secret, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await admin
      .from("exercises")
      .select("slug, category, instructions, safety_notes");

    expect(error).toBeNull();
    expect(data).toBeTruthy();
    expect((data ?? []).length).toBeGreaterThanOrEqual(30);

    const categories = new Set((data ?? []).map((row) => row.category));
    expect(categories.has("strength")).toBe(true);
    expect(categories.has("mobility")).toBe(true);
    expect(categories.has("yoga")).toBe(true);
    expect(categories.has("pilates")).toBe(true);
    expect(categories.has("plyometrics")).toBe(true);
  });
});
