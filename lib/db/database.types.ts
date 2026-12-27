export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      activities: {
        Row: {
          aerobic_decoupling_pct: number | null;
          avg_hr: number | null;
          created_at: string;
          distance_m: number;
          elevation_m: number | null;
          external_id: string;
          id: string;
          matched_session_id: string | null;
          moving_time_s: number;
          provider: string;
          raw: NonNullable<Json>;
          started_at: string;
          trimp: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          aerobic_decoupling_pct?: number | null;
          avg_hr?: number | null;
          created_at?: string;
          distance_m: number;
          elevation_m?: number | null;
          external_id: string;
          id?: string;
          matched_session_id?: string | null;
          moving_time_s: number;
          provider: string;
          raw?: NonNullable<Json>;
          started_at: string;
          trimp?: number | null;
          user_id: string;
        };
        Update: {
          aerobic_decoupling_pct?: number | null;
          avg_hr?: number | null;
          created_at?: string;
          distance_m?: number;
          elevation_m?: number | null;
          external_id?: string;
          id?: string;
          matched_session_id?: string | null;
          moving_time_s?: number;
          provider?: string;
          raw?: NonNullable<Json>;
          started_at?: string;
          trimp?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activities_matched_session_id_fkey";
            columns: ["matched_session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      adaptations: {
        Row: {
          accepted: boolean | null;
          after: NonNullable<Json>;
          before: NonNullable<Json>;
          created_at: string;
          id: string;
          plan_id: string;
          reason: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted?: boolean | null;
          after: NonNullable<Json>;
          before: NonNullable<Json>;
          created_at?: string;
          id?: string;
          plan_id: string;
          reason: string;
          user_id: string;
        };
        Update: {
          accepted?: boolean | null;
          after?: NonNullable<Json>;
          before?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          plan_id?: string;
          reason?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "adaptations_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      availability: {
        Row: {
          days_available: number[];
          id: string;
          include_mobility: boolean;
          include_strength: boolean;
          long_run_day: number;
          max_minutes_by_day: NonNullable<Json>;
          risk_tolerance: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          days_available?: number[];
          id?: string;
          include_mobility?: boolean;
          include_strength?: boolean;
          long_run_day?: number;
          max_minutes_by_day?: NonNullable<Json>;
          risk_tolerance?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          days_available?: number[];
          id?: string;
          include_mobility?: boolean;
          include_strength?: boolean;
          long_run_day?: number;
          max_minutes_by_day?: NonNullable<Json>;
          risk_tolerance?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      coach_chat_messages: {
        Row: {
          content: string;
          created_at: string;
          data_period: string | null;
          expires_at: string;
          grounding_kind: string;
          id: string;
          metrics_used: NonNullable<Json>;
          role: string;
          session_id: string | null;
          source: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          created_at?: string;
          data_period?: string | null;
          expires_at?: string;
          grounding_kind?: string;
          id?: string;
          metrics_used?: NonNullable<Json>;
          role: string;
          session_id?: string | null;
          source?: string;
          user_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          data_period?: string | null;
          expires_at?: string;
          grounding_kind?: string;
          id?: string;
          metrics_used?: NonNullable<Json>;
          role?: string;
          session_id?: string | null;
          source?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coach_chat_messages_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      exercises: {
        Row: {
          body_part: string | null;
          category: string;
          created_at: string;
          equipment: string[];
          id: string;
          instructions: string;
          level: string;
          media_url: string | null;
          muscles: string[];
          name: string;
          safety_notes: string | null;
          slug: string;
          target_muscle: string | null;
          thumbnail_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          body_part?: string | null;
          category: string;
          created_at?: string;
          equipment?: string[];
          id?: string;
          instructions: string;
          level?: string;
          media_url?: string | null;
          muscles?: string[];
          name: string;
          safety_notes?: string | null;
          slug: string;
          target_muscle?: string | null;
          thumbnail_url?: string | null;
        };
        Update: {
          body_part?: string | null;
          category?: string;
          created_at?: string;
          equipment?: string[];
          id?: string;
          instructions?: string;
          level?: string;
          media_url?: string | null;
          muscles?: string[];
          name?: string;
          safety_notes?: string | null;
          slug?: string;
          target_muscle?: string | null;
          thumbnail_url?: string | null;
        };
        Relationships: [];
      };
      fitness_snapshots: {
        Row: {
          captured_at: string;
          hr_max: number | null;
          hr_rest: number | null;
          hr_zones: Json | null;
          hr_zones_source: string;
          hrv_baseline: number | null;
          hrv_rmssd: number | null;
          id: string;
          longest_run_m: number;
          previous_longest_run_m: number | null;
          recent_race_distance_m: number | null;
          recent_race_time_s: number | null;
          resting_hr_baseline: number | null;
          resting_hr_latest: number | null;
          running_experience_months: number | null;
          sleep_secs: number | null;
          user_id: string;
          vdot: number | null;
          weekly_km_4w: number;
          wellness_date: string | null;
        };
        ComputedFields: never;
        Insert: {
          captured_at?: string;
          hr_max?: number | null;
          hr_rest?: number | null;
          hr_zones?: Json | null;
          hr_zones_source?: string;
          hrv_baseline?: number | null;
          hrv_rmssd?: number | null;
          id?: string;
          longest_run_m?: number;
          previous_longest_run_m?: number | null;
          recent_race_distance_m?: number | null;
          recent_race_time_s?: number | null;
          resting_hr_baseline?: number | null;
          resting_hr_latest?: number | null;
          running_experience_months?: number | null;
          sleep_secs?: number | null;
          user_id: string;
          vdot?: number | null;
          weekly_km_4w?: number;
          wellness_date?: string | null;
        };
        Update: {
          captured_at?: string;
          hr_max?: number | null;
          hr_rest?: number | null;
          hr_zones?: Json | null;
          hr_zones_source?: string;
          hrv_baseline?: number | null;
          hrv_rmssd?: number | null;
          id?: string;
          longest_run_m?: number;
          previous_longest_run_m?: number | null;
          recent_race_distance_m?: number | null;
          recent_race_time_s?: number | null;
          resting_hr_baseline?: number | null;
          resting_hr_latest?: number | null;
          running_experience_months?: number | null;
          sleep_secs?: number | null;
          user_id?: string;
          vdot?: number | null;
          weekly_km_4w?: number;
          wellness_date?: string | null;
        };
        Relationships: [];
      };
      goals: {
        Row: {
          created_at: string;
          distance_m: number;
          elevation_gain_m: number | null;
          event_name: string | null;
          id: string;
          max_altitude_m: number | null;
          race_date: string | null;
          secondary_races: NonNullable<Json>;
          status: string;
          surface: string;
          target_time_s: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          distance_m: number;
          elevation_gain_m?: number | null;
          event_name?: string | null;
          id?: string;
          max_altitude_m?: number | null;
          race_date?: string | null;
          secondary_races?: NonNullable<Json>;
          status?: string;
          surface?: string;
          target_time_s?: number | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          distance_m?: number;
          elevation_gain_m?: number | null;
          event_name?: string | null;
          id?: string;
          max_altitude_m?: number | null;
          race_date?: string | null;
          secondary_races?: NonNullable<Json>;
          status?: string;
          surface?: string;
          target_time_s?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      integrations: {
        Row: {
          access_token_enc: string;
          created_at: string;
          expires_at: string;
          external_user_id: string;
          id: string;
          last_sync_error: string | null;
          last_synced_at: string | null;
          provider: string;
          refresh_token_enc: string;
          scope: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_token_enc: string;
          created_at?: string;
          expires_at: string;
          external_user_id: string;
          id?: string;
          last_sync_error?: string | null;
          last_synced_at?: string | null;
          provider: string;
          refresh_token_enc: string;
          scope?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          access_token_enc?: string;
          created_at?: string;
          expires_at?: string;
          external_user_id?: string;
          id?: string;
          last_sync_error?: string | null;
          last_synced_at?: string | null;
          provider?: string;
          refresh_token_enc?: string;
          scope?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      personal_milestones: {
        Row: {
          achieved_date: string;
          category: string;
          created_at: string;
          description: string | null;
          id: string;
          is_hidden: boolean;
          milestone_key: string;
          source_activity_id: string | null;
          source_type: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          achieved_date: string;
          category: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_hidden?: boolean;
          milestone_key: string;
          source_activity_id?: string | null;
          source_type?: string;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          achieved_date?: string;
          category?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_hidden?: boolean;
          milestone_key?: string;
          source_activity_id?: string | null;
          source_type?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "personal_milestones_source_activity_id_fkey";
            columns: ["source_activity_id"];
            isOneToOne: false;
            referencedRelation: "activities";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_weeks: {
        Row: {
          id: string;
          is_cutback: boolean;
          phase: string;
          plan_id: string;
          target_elevation_m: number | null;
          target_km: number;
          user_id: string;
          week_index: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_cutback?: boolean;
          phase: string;
          plan_id: string;
          target_elevation_m?: number | null;
          target_km: number;
          user_id: string;
          week_index: number;
        };
        Update: {
          id?: string;
          is_cutback?: boolean;
          phase?: string;
          plan_id?: string;
          target_elevation_m?: number | null;
          target_km?: number;
          user_id?: string;
          week_index?: number;
        };
        Relationships: [
          {
            foreignKeyName: "plan_weeks_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          created_at: string;
          end_date: string;
          generator_version: string;
          goal_id: string;
          id: string;
          start_date: string;
          status: string;
          user_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          end_date: string;
          generator_version?: string;
          goal_id: string;
          id?: string;
          start_date: string;
          status?: string;
          user_id: string;
          version?: number;
        };
        Update: {
          created_at?: string;
          end_date?: string;
          generator_version?: string;
          goal_id?: string;
          id?: string;
          start_date?: string;
          status?: string;
          user_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "plans_goal_id_fkey";
            columns: ["goal_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          birth_year: number | null;
          city_key: string | null;
          created_at: string;
          display_name: string | null;
          id: string;
          locale: string;
          min_long_run_distance_m: number | null;
          min_run_distance_m: number | null;
          parq_cleared: boolean;
          parq_flagged: boolean;
          timezone: string;
          units: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          birth_year?: number | null;
          city_key?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          locale?: string;
          min_long_run_distance_m?: number | null;
          min_run_distance_m?: number | null;
          parq_cleared?: boolean;
          parq_flagged?: boolean;
          timezone?: string;
          units?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          birth_year?: number | null;
          city_key?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          locale?: string;
          min_long_run_distance_m?: number | null;
          min_run_distance_m?: number | null;
          parq_cleared?: boolean;
          parq_flagged?: boolean;
          timezone?: string;
          units?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          enabled: boolean;
          endpoint: string;
          id: string;
          p256dh: string;
          reminder_hour: number;
          updated_at: string;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          enabled?: boolean;
          endpoint: string;
          id?: string;
          p256dh: string;
          reminder_hour?: number;
          updated_at?: string;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          enabled?: boolean;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          reminder_hour?: number;
          updated_at?: string;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      race_prep_checklists: {
        Row: {
          completed: boolean;
          completed_at: string | null;
          created_at: string;
          goal_id: string | null;
          id: string;
          item_key: string;
          race_key: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed?: boolean;
          completed_at?: string | null;
          created_at?: string;
          goal_id?: string | null;
          id?: string;
          item_key: string;
          race_key: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          completed?: boolean;
          completed_at?: string | null;
          created_at?: string;
          goal_id?: string | null;
          id?: string;
          item_key?: string;
          race_key?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "race_prep_checklists_goal_id_fkey";
            columns: ["goal_id"];
            isOneToOne: false;
            referencedRelation: "goals";
            referencedColumns: ["id"];
          },
        ];
      };
      session_logs: {
        Row: {
          actual_distance_m: number | null;
          actual_duration_s: number | null;
          created_at: string;
          feeling: string | null;
          id: string;
          notes: string | null;
          rpe: number | null;
          session_id: string;
          source: string;
          srpe: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          actual_distance_m?: number | null;
          actual_duration_s?: number | null;
          created_at?: string;
          feeling?: string | null;
          id?: string;
          notes?: string | null;
          rpe?: number | null;
          session_id: string;
          source?: string;
          srpe?: number | null;
          user_id: string;
        };
        Update: {
          actual_distance_m?: number | null;
          actual_duration_s?: number | null;
          created_at?: string;
          feeling?: string | null;
          id?: string;
          notes?: string | null;
          rpe?: number | null;
          session_id?: string;
          source?: string;
          srpe?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_logs_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      sessions: {
        Row: {
          coach_note: string | null;
          date: string;
          id: string;
          moved_from: string | null;
          plan_week_id: string;
          planned_distance_m: number | null;
          planned_duration_s: number | null;
          purpose: string | null;
          status: string;
          structure: NonNullable<Json>;
          target_pace_high_s: number | null;
          target_pace_low_s: number | null;
          target_rpe: number | null;
          tips: NonNullable<Json>;
          title: string;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          coach_note?: string | null;
          date: string;
          id?: string;
          moved_from?: string | null;
          plan_week_id: string;
          planned_distance_m?: number | null;
          planned_duration_s?: number | null;
          purpose?: string | null;
          status?: string;
          structure?: NonNullable<Json>;
          target_pace_high_s?: number | null;
          target_pace_low_s?: number | null;
          target_rpe?: number | null;
          tips?: NonNullable<Json>;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          coach_note?: string | null;
          date?: string;
          id?: string;
          moved_from?: string | null;
          plan_week_id?: string;
          planned_distance_m?: number | null;
          planned_duration_s?: number | null;
          purpose?: string | null;
          status?: string;
          structure?: NonNullable<Json>;
          target_pace_high_s?: number | null;
          target_pace_low_s?: number | null;
          target_rpe?: number | null;
          tips?: NonNullable<Json>;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sessions_plan_week_id_fkey";
            columns: ["plan_week_id"];
            isOneToOne: false;
            referencedRelation: "plan_weeks";
            referencedColumns: ["id"];
          },
        ];
      };
      watch_ingest_nonces: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          nonce_hash: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          nonce_hash: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          nonce_hash?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
