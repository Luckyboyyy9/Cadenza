import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";
import type { Database } from "@/lib/db/database.types";

function loadEnvLocal(): Record<string, string> {
  const envPath = path.resolve(__dirname, "../.env.local");
  const result: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return result;

  const lines = fs.readFileSync(envPath, "utf-8").split("\n");
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (key) result[key] = val;
  }
  return result;
}

const localEnv = loadEnvLocal();
const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || localEnv.NEXT_PUBLIC_SUPABASE_URL;
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  localEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || localEnv.SUPABASE_SERVICE_ROLE_KEY;

const hasLiveRlsCredentials = Boolean(supabaseUrl && anonKey && serviceRoleKey);

describe.skipIf(!hasLiveRlsCredentials)(
  "Supabase Cross-User RLS Isolation (Live Cloud Dev)",
  () => {
    let admin: SupabaseClient<Database>;
    let clientA: SupabaseClient<Database>;
    let clientB: SupabaseClient<Database>;
    let userAId = "";
    let userBId = "";
    let goalBId = "";

    beforeAll(async () => {
      admin = createClient<Database>(supabaseUrl!, serviceRoleKey!, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const ts = Date.now();
      const emailA = `rls-test-a-${ts}@example.com`;
      const emailB = `rls-test-b-${ts}@example.com`;
      const password = `CadenzaRlsTest#${ts}!`;

      const resA = await admin.auth.admin.createUser({
        email: emailA,
        password,
        email_confirm: true,
      });
      if (resA.error || !resA.data.user) {
        throw new Error(`Failed creating user A: ${resA.error?.message}`);
      }
      userAId = resA.data.user.id;

      const resB = await admin.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
      });
      if (resB.error || !resB.data.user) {
        throw new Error(`Failed creating user B: ${resB.error?.message}`);
      }
      userBId = resB.data.user.id;

      clientA = createClient<Database>(supabaseUrl!, anonKey!, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      clientB = createClient<Database>(supabaseUrl!, anonKey!, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      await clientA.auth.signInWithPassword({ email: emailA, password });
      await clientB.auth.signInWithPassword({ email: emailB, password });

      const insertB = await clientB
        .from("goals")
        .insert({ user_id: userBId, distance_m: 21097, status: "active" })
        .select("id")
        .single();

      if (insertB.error || !insertB.data) {
        throw new Error(
          `Failed inserting goal for B: ${insertB.error?.message}`,
        );
      }
      goalBId = insertB.data.id;
    });

    afterAll(async () => {
      if (userAId) await admin.auth.admin.deleteUser(userAId);
      if (userBId) await admin.auth.admin.deleteUser(userBId);
    });

    it("prevents User A from reading User B goals or profiles", async () => {
      const goalsSeenByA = await clientA
        .from("goals")
        .select("*")
        .eq("user_id", userBId);
      expect(goalsSeenByA.error).toBeNull();
      expect(goalsSeenByA.data).toEqual([]);

      const profileSeenByA = await clientA
        .from("profiles")
        .select("*")
        .eq("user_id", userBId);
      expect(profileSeenByA.error).toBeNull();
      expect(profileSeenByA.data).toEqual([]);
    });

    it("prevents User A from updating or deleting User B goal", async () => {
      const updateAttempt = await clientA
        .from("goals")
        .update({ distance_m: 5000 })
        .eq("id", goalBId)
        .select("id");
      expect(updateAttempt.data).toEqual([]);

      const deleteAttempt = await clientA
        .from("goals")
        .delete()
        .eq("id", goalBId)
        .select("id");
      expect(deleteAttempt.data).toEqual([]);

      // Confirm User B still owns the unchanged goal
      const verifyB = await clientB
        .from("goals")
        .select("distance_m")
        .eq("id", goalBId)
        .single();
      expect(verifyB.data?.distance_m).toBe(21097);
    });

    it("prevents User A from inserting a row with User B user_id", async () => {
      const spoofInsert = await clientA.from("goals").insert({
        user_id: userBId,
        distance_m: 10000,
        status: "active",
      });
      expect(spoofInsert.error).not.toBeNull();
    });

    it("allows authenticated User A to read shared exercises catalog", async () => {
      const exRes = await clientA.from("exercises").select("slug").limit(3);
      expect(exRes.error).toBeNull();
      expect((exRes.data ?? []).length).toBeGreaterThan(0);
    });

    it("enforces cross-user RLS isolation on personal_milestones (FR-65)", async () => {
      const insertB = await clientB
        .from("personal_milestones")
        .insert({
          user_id: userBId,
          milestone_key: `custom:rls-${Date.now()}`,
          category: "custom",
          title: "Private Milestone B",
          achieved_date: "2026-12-20",
          source_type: "manual",
        })
        .select("id, title")
        .single();
      expect(insertB.error).toBeNull();
      const milestoneBId = insertB.data!.id;

      const seenByA = await clientA
        .from("personal_milestones")
        .select("id")
        .eq("user_id", userBId);
      expect(seenByA.error).toBeNull();
      expect(seenByA.data).toEqual([]);

      const updateByA = await clientA
        .from("personal_milestones")
        .update({ title: "Hijacked" })
        .eq("id", milestoneBId)
        .select("id");
      expect(updateByA.data).toEqual([]);

      const deleteByA = await clientA
        .from("personal_milestones")
        .delete()
        .eq("id", milestoneBId)
        .select("id");
      expect(deleteByA.data).toEqual([]);

      const spoofInsert = await clientA.from("personal_milestones").insert({
        user_id: userBId,
        milestone_key: `custom:spoof-${Date.now()}`,
        category: "custom",
        title: "Spoof",
        achieved_date: "2026-12-20",
      });
      expect(spoofInsert.error).not.toBeNull();
    });

    it("enforces cross-user RLS isolation on race_prep_checklists (FR-63)", async () => {
      const insertB = await clientB
        .from("race_prep_checklists")
        .insert({
          user_id: userBId,
          goal_id: goalBId,
          race_key: `main:${goalBId}`,
          item_key: `prep_rls_${Date.now()}`,
          completed: true,
        })
        .select("id")
        .single();
      expect(insertB.error).toBeNull();
      const checklistBId = insertB.data!.id;

      const seenByA = await clientA
        .from("race_prep_checklists")
        .select("id")
        .eq("user_id", userBId);
      expect(seenByA.error).toBeNull();
      expect(seenByA.data).toEqual([]);

      const updateByA = await clientA
        .from("race_prep_checklists")
        .update({ completed: false })
        .eq("id", checklistBId)
        .select("id");
      expect(updateByA.data).toEqual([]);

      const spoofInsert = await clientA.from("race_prep_checklists").insert({
        user_id: userBId,
        goal_id: goalBId,
        race_key: `main:${goalBId}`,
        item_key: `spoof_${Date.now()}`,
        completed: true,
      });
      expect(spoofInsert.error).not.toBeNull();
    });

    it("enforces cross-user RLS isolation on coach_chat_messages (FR-64) & watch_ingest_nonces (FR-66)", async () => {
      const insertChatB = await clientB
        .from("coach_chat_messages")
        .insert({
          user_id: userBId,
          role: "user",
          content: "Pertanyaan rahasia User B",
          source: "template",
          grounding_kind: "measured_data",
        })
        .select("id")
        .single();
      expect(insertChatB.error).toBeNull();
      const chatBId = insertChatB.data!.id;

      const chatSeenByA = await clientA
        .from("coach_chat_messages")
        .select("id")
        .eq("user_id", userBId);
      expect(chatSeenByA.error).toBeNull();
      expect(chatSeenByA.data).toEqual([]);

      const deleteChatByA = await clientA
        .from("coach_chat_messages")
        .delete()
        .eq("id", chatBId)
        .select("id");
      expect(deleteChatByA.data).toEqual([]);

      const spoofChatA = await clientA.from("coach_chat_messages").insert({
        user_id: userBId,
        role: "user",
        content: "Spoof",
      });
      expect(spoofChatA.error).not.toBeNull();

      const insertNonceB = await clientB
        .from("watch_ingest_nonces")
        .insert({
          user_id: userBId,
          nonce_hash: `hash_${Date.now()}`,
        })
        .select("id")
        .single();
      expect(insertNonceB.error).toBeNull();

      const nonceSeenByA = await clientA
        .from("watch_ingest_nonces")
        .select("id")
        .eq("user_id", userBId);
      expect(nonceSeenByA.error).toBeNull();
      expect(nonceSeenByA.data).toEqual([]);
    });
  },
);
