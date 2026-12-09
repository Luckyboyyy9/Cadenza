import { z } from "zod";

export const coachExplainRequestSchema = z.object({
  sessionId: z.string().uuid(),
  forceRefresh: z.boolean().optional().default(false),
});

export const coachExplanationSchema = z.object({
  purpose: z.string().trim().min(12).max(360),
  coachNote: z.string().trim().min(16).max(520),
  tips: z.array(z.string().trim().min(8).max(220)).min(2).max(5),
});

export type CoachExplanation = z.infer<typeof coachExplanationSchema>;

export interface CoachExplainApiResponse {
  ok: true;
  sessionId: string;
  cached: boolean;
  source: "llm" | "template";
  explanation: CoachExplanation;
}
