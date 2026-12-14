export type RunnerLevel = "beginner" | "intermediate" | "advanced";

export type RiskTolerance = "conservative" | "normal" | "aggressive";

export type TrainingPhase = "base" | "build" | "peak" | "taper";

export type SessionType =
  | "easy"
  | "long_run"
  | "tempo"
  | "interval"
  | "hill_strides"
  | "recovery"
  | "race"
  | "cross_training"
  | "strength"
  | "mobility"
  | "rest";

export type SessionStatus = "scheduled" | "completed" | "skipped" | "moved";

export type FeelingRating = "great" | "good" | "okay" | "tired" | "pain";

export type PaceZoneKey =
  "easy" | "marathon" | "threshold" | "interval" | "repetition";

export type TrainingGuidanceMode = "heart_rate" | "pace";

export type HrZonesSource = "smartwatch_intervals" | "custom" | "estimated";

export interface HeartRateRange {
  zoneNumber: 1 | 2 | 3 | 4 | 5;
  minBpm: number;
  maxBpm: number;
}

export interface CustomHeartRateZones {
  easy: HeartRateRange;
  marathon: HeartRateRange;
  threshold: HeartRateRange;
  interval: HeartRateRange;
  repetition?: HeartRateRange;
}

export interface PaceRange {
  /** Faster bound in seconds per kilometer */
  fastSecPerKm: number;
  /** Slower bound in seconds per kilometer */
  slowSecPerKm: number;
  targetRpe: [number, number];
  targetHr?: HeartRateRange;
  label: string;
  purpose: string;
}

export interface TrainingZones {
  source: "vdot" | "target_estimate" | "rpe_fallback";
  vdot: number | null;
  trainingMode?: TrainingGuidanceMode;
  hrZonesSource?: HrZonesSource;
  hrMax?: number;
  hrRest?: number;
  easyPaceCalibrated?: boolean;
  zones: Record<PaceZoneKey, PaceRange>;
}

export interface RacePrediction {
  targetDistanceM: number;
  optimisticTimeS: number;
  expectedTimeS: number;
  conservativeTimeS: number;
  exponentUsed: number;
  model: "riegel" | "vickers_vertosick_adjusted";
  note: string;
}

export interface TropicalAdjustment {
  tempC: number;
  dewPointC: number;
  heatIndexSumF: number;
  slowdownPctLow: number;
  slowdownPctHigh: number;
  recommendedMode: "pace" | "pace_relaxed" | "rpe_priority";
  guidance: string;
}

export interface SessionStep {
  label: string;
  durationSec?: number;
  distanceM?: number;
  zone: PaceZoneKey | "recovery" | "strength" | "mobility";
  targetPaceLowS?: number;
  targetPaceHighS?: number;
  targetRpe?: number;
  repeats?: number;
  recoverySec?: number;
}

export interface PlannedSession {
  id: string;
  weekIndex: number;
  date: string; // YYYY-MM-DD
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  type: SessionType;
  title: string;
  purpose: string;
  plannedDistanceM: number;
  plannedDurationS: number;
  structure: SessionStep[];
  targetPaceLowS: number | null;
  targetPaceHighS: number | null;
  targetRpe: number | null;
  isHard: boolean;
  status: SessionStatus;
  movedFrom: string | null;
}

export interface MorningWellnessSnapshot {
  wellnessDate: string; // YYYY-MM-DD
  restingHrLatest: number | null;
  restingHrBaseline: number | null;
  hrvRmssd: number | null;
  hrvBaseline: number | null;
  sleepSecs: number | null;
}

export interface PlannedWeek {
  weekIndex: number;
  startDate: string; // YYYY-MM-DD
  phase: TrainingPhase;
  targetKm: number;
  targetElevationM?: number | null;
  isCutback: boolean;
  sessions: PlannedSession[];
}

export type RaceSurface = "road" | "trail";

export type SecondaryRacePriority = "tune_up" | "fun_run";

export interface SecondaryRaceInput {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  distanceM: number;
  surface: RaceSurface;
  elevationGainM?: number;
  maxAltitudeM?: number;
  priority: SecondaryRacePriority;
}

export interface PlanInput {
  goal: {
    distanceM: number;
    raceDate?: string; // YYYY-MM-DD
    targetTimeS?: number;
    surface?: RaceSurface;
    elevationGainM?: number;
    maxAltitudeM?: number;
    eventName?: string;
    secondaryRaces?: SecondaryRaceInput[];
  };
  fitness: {
    weeklyKm4w: number;
    longestRunM: number;
    recentRace?: {
      distanceM: number;
      timeS: number;
    };
    hrMax?: number;
    hrRest?: number;
    customHrZones?: CustomHeartRateZones;
    hrZonesSource?: HrZonesSource;
    easyPaceSecPerKm?: number;
    guidanceMode?: TrainingGuidanceMode;
    runningExperienceMonths?: number;
    previousLongestRunM?: number;
  };
  availability: {
    /** 0 = Sunday .. 6 = Saturday */
    daysAvailable: number[];
    longRunDay: number;
    /** Optional max duration in minutes per dayOfWeek (0..6) */
    maxMinutesByDay: Partial<Record<number, number>>;
    runsPerWeek: number;
  };
  prefs: {
    riskTolerance: RiskTolerance;
    strength: boolean;
    mobility: boolean;
    minRunDistanceM?: number;
    minLongRunDistanceM?: number;
  };
  startDate: string; // YYYY-MM-DD
  /** Optional explicit duration when raceDate is omitted (default 8-12 weeks) */
  blockWeeks?: number;
}

export interface GeneratedPlan {
  generatorVersion: string;
  level: RunnerLevel;
  startDate: string;
  endDate: string;
  zones: TrainingZones;
  warnings: string[];
  weeks: PlannedWeek[];
}

export type SafetyRuleId =
  | "RULE_01_WEEKLY_VOLUME_SPIKE"
  | "RULE_02_CUTBACK_FREQUENCY"
  | "RULE_03_MIN_REST_DAY"
  | "RULE_04_CONSECUTIVE_HARD_SESSIONS"
  | "RULE_05_LONG_RUN_CAP"
  | "RULE_06_QUALITY_VOLUME_CAP"
  | "RULE_07_BEGINNER_EARLY_INTERVALS"
  | "RULE_08_AVAILABILITY_AND_MAX_MINUTES"
  | "RULE_09_STRENGTH_PLACEMENT"
  | "RULE_10_TAPER_INTEGRITY"
  | "RULE_11_PACE_PHYSIOLOGY_BOUNDS"
  | "RULE_12_SINGLE_SESSION_SPIKE";

export interface PlanViolation {
  ruleId: SafetyRuleId;
  severity: "error";
  weekIndex?: number;
  sessionId?: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  violations: PlanViolation[];
}

export interface ActualActivityLog {
  sessionId?: string;
  date: string; // YYYY-MM-DD
  actualDistanceM: number;
  actualDurationS: number;
  rpe?: number;
  feeling?: FeelingRating;
  avgHr?: number;
  hrRest?: number;
  hrMax?: number;
  /** Pace-to-HR aerobic decoupling percentage on steady runs >= 45m */
  aerobicDecouplingPct?: number;
  /** Optional new race/time-trial benchmark */
  isRaceResult?: boolean;
  source: "manual" | "strava" | "file_import";
}

export type AdaptationActionType =
  | "maintain_plan"
  | "hold_volume"
  | "reduce_volume"
  | "rebuild_after_absence"
  | "downgrade_hard_to_easy"
  | "pause_for_pain"
  | "reschedule_long_run"
  | "recalibrate_zones";

export interface AdaptationSnapshot {
  weekIndex: number;
  targetKm: number;
  hardSessionCount: number;
  vdot: number | null;
  sessionStatuses: Record<string, SessionStatus>;
}

export interface AdaptationResult {
  changed: boolean;
  actions: AdaptationActionType[];
  reason: string;
  before: AdaptationSnapshot;
  after: AdaptationSnapshot;
  updatedPlan: GeneratedPlan;
  validation: ValidationResult;
  metrics: {
    adherencePct: number;
    totalSrpe: number;
    totalTrimp: number | null;
    maxDecouplingPct: number | null;
    singleSessionSpikePct: number | null;
  };
}
