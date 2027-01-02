/**
 * Workout programming engine — pure deterministic logic, no Supabase.
 *
 * Sources:
 * - Progressive overload: Schoenfeld (2010), "The Mechanisms of Muscle Hypertrophy"
 * - Double progression: widely used hypertrophy model (increase reps to top of range, then increase weight)
 * - Rest periods: Singer et al. (2024), "Give it a rest" meta-analysis: small hypertrophy benefit
 *   to resting over 60s, no appreciable difference beyond 90s
 * - Rep ranges: American College of Sports Medicine position stand on resistance training
 */

import strategy from "@/config/workout-strategy.json";
import { EXERCISES, getTravelSubstitution } from "./exercises";
import type { ExerciseDef } from "./exercises";

export interface StrategyExercise {
  slug: string;
  /** Exercises sharing a group are alternated set by set */
  group?: string;
  sets: number;
  reps_min?: number;
  reps_max?: number;
  amrap?: boolean;
  is_cardio?: boolean;
  is_timed?: boolean;
  starting_weight_lb?: number;
  starting_band_lb?: number;
  notes?: string;
}

export interface ProgressionRow {
  exercise_slug: string;
  current_weight_lb: number | null;
  current_band_lb: number | null;
  target_reps_min: number | null;
  target_reps_max: number | null;
  consecutive_successes: number;
  last_session_date: string | null;
}

export interface WorkoutSetPlan {
  setId?: string;
  exerciseSlug: string;
  exerciseOrder: number;
  setNumber: number;
  prescribedRepsMin: number | null;
  prescribedRepsMax: number | null;
  prescribedWeightLb: number | null;
  prescribedBandLb: number | null;
  isAmrap: boolean;
  isTimed: boolean;
  actualReps: number | null;
  actualWeightLb: number | null;
  feedback: string | null;
  completed: boolean;
  completedAt: string | null;
}

export interface WorkoutExercisePlan {
  slug: string;
  name: string;
  order: number;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipment: string[];
  isTravelSafe: boolean;
  isCardio: boolean;
  isTimed: boolean;
  isAmrap: boolean;
  isUnilateral: boolean;
  techniqueCues: string[];
  demoGifUrl?: string;
  restPeriodSeconds: number;
  group: string;
  notes: string;
  sets: WorkoutSetPlan[];
}

export interface ProgramDayInfo {
  key: string;
  dayNumber: number;
  workoutKey: string;
  focus: string;
}

export interface WorkoutPlan {
  workoutKey: string;
  focus: string;
  programDay: string;
  exercises: WorkoutExercisePlan[];
  estimatedDurationMinutes: number;
  travelMode: boolean;
}

export function getAllProgramDays(): ProgramDayInfo[] {
  const sched = strategy.schedule as Record<string, { workout_key: string; focus: string }>;
  return Object.entries(sched)
    .map(([key, val]) => ({
      key,
      dayNumber: parseInt(key.replace("day_", ""), 10),
      workoutKey: val.workout_key,
      focus: val.focus,
    }))
    .sort((a, b) => a.dayNumber - b.dayNumber);
}

const DB_WEIGHTS = strategy.equipment.dumbbells as number[];
const BAND_WEIGHTS = strategy.equipment.bands as number[];

function nextDbWeight(current: number): number {
  const idx = DB_WEIGHTS.indexOf(current);
  if (idx === -1) return DB_WEIGHTS[0];
  return DB_WEIGHTS[Math.min(idx + 1, DB_WEIGHTS.length - 1)];
}

function nextBandWeight(current: number): number {
  const idx = BAND_WEIGHTS.indexOf(current);
  if (idx === -1) return BAND_WEIGHTS[0];
  return BAND_WEIGHTS[Math.min(idx + 1, BAND_WEIGHTS.length - 1)];
}

function getRestPeriod(exerciseDef: ExerciseDef, stratEx: StrategyExercise): number {
  if (stratEx.is_cardio || exerciseDef.primaryMuscles.includes("cardio")) return 0;
  const rest = strategy.progression.rest_periods_seconds;
  return exerciseDef.isIsolation ? rest.isolation : rest.compound;
}

export function resolveWeight(
  stratEx: StrategyExercise,
  progression: ProgressionRow | null,
  travelMode: boolean
): { weightLb: number | null; bandLb: number | null } {
  const usesBand = stratEx.starting_band_lb !== undefined;
  if (travelMode && !stratEx.slug.startsWith("band-") && stratEx.starting_band_lb !== undefined) {
    const bandLb = progression?.current_band_lb ?? stratEx.starting_band_lb ?? BAND_WEIGHTS[0];
    return { weightLb: null, bandLb };
  }
  if (usesBand) {
    const bandLb = progression?.current_band_lb ?? stratEx.starting_band_lb ?? BAND_WEIGHTS[0];
    return { weightLb: null, bandLb };
  }
  const weightLb = progression?.current_weight_lb ?? stratEx.starting_weight_lb ?? null;
  return { weightLb, bandLb: null };
}

export function buildWorkoutPlan(
  programDay: string,
  travelMode: boolean,
  progressionMap: Record<string, ProgressionRow>
): WorkoutPlan | null {
  const scheduleEntry = (strategy.schedule as Record<string, { workout_key: string; focus: string }>)[programDay];
  if (!scheduleEntry) return null;

  const workoutDef = (strategy.workouts as Record<string, { exercises: StrategyExercise[] }>)[scheduleEntry.workout_key];
  if (!workoutDef) return null;

  const exercises = workoutDef.exercises.map((stratEx, order) => {
    const resolvedSlug = travelMode
      ? (getTravelSubstitution(stratEx.slug)?.slug ?? stratEx.slug)
      : stratEx.slug;

    const ex: ExerciseDef | undefined = EXERCISES[resolvedSlug] ?? EXERCISES[stratEx.slug];
    if (!ex) return null;

    const prog = progressionMap[resolvedSlug] ?? progressionMap[stratEx.slug] ?? null;
    const { weightLb, bandLb } = resolveWeight(stratEx, prog, travelMode);
    const restSecs = getRestPeriod(ex, stratEx);

    const sets: WorkoutSetPlan[] = Array.from({ length: stratEx.sets }, (_, i) => ({
      exerciseSlug: resolvedSlug,
      exerciseOrder: order,
      setNumber: i + 1,
      prescribedRepsMin: stratEx.reps_min ?? null,
      prescribedRepsMax: stratEx.reps_max ?? null,
      prescribedWeightLb: weightLb,
      prescribedBandLb: bandLb,
      isAmrap: stratEx.amrap === true,
      isTimed: stratEx.is_timed === true,
      actualReps: null,
      actualWeightLb: null,
      feedback: null,
      completed: false,
      completedAt: null,
    }));

    return {
      slug: resolvedSlug,
      name: ex.name,
      order,
      primaryMuscles: ex.primaryMuscles as string[],
      secondaryMuscles: ex.secondaryMuscles as string[],
      equipment: ex.equipment as string[],
      isTravelSafe: ex.isTravelSafe,
      isCardio: ex.isCardio === true,
      isTimed: ex.isTimed === true,
      isAmrap: ex.isAmrap === true,
      isUnilateral: ex.isUnilateral === true,
      techniqueCues: ex.techniqueCues,
      demoGifUrl: ex.demoGifUrl,
      restPeriodSeconds: restSecs,
      group: stratEx.group ?? `solo-${order}`,
      notes: stratEx.notes ?? "",
      sets,
    } as WorkoutExercisePlan;
  }).filter((e): e is WorkoutExercisePlan => e !== null);

  return {
    workoutKey: scheduleEntry.workout_key,
    focus: scheduleEntry.focus,
    programDay,
    exercises,
    estimatedDurationMinutes: estimateWorkoutDuration(exercises),
    travelMode,
  };
}

// Average seconds per rep for hypertrophy tempo (2 up / 3 down)
const SECONDS_PER_REP = 5;
// Transition time between exercises (setup, equipment change)
const TRANSITION_SECONDS = 30;

export interface WorkoutStep {
  exIdx: number;
  setIdx: number;
}

/** The order sets are performed in: grouped exercises take turns */
export function buildSequence(exercises: WorkoutExercisePlan[]): WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  let first = 0;
  while (first < exercises.length) {
    let end = first + 1;
    while (end < exercises.length && exercises[end].group === exercises[first].group) end++;
    const members = exercises.slice(first, end);
    const rounds = Math.max(...members.map((ex) => ex.sets.length));
    for (let setIdx = 0; setIdx < rounds; setIdx++) {
      members.forEach((ex, i) => {
        if (setIdx < ex.sets.length) steps.push({ exIdx: first + i, setIdx });
      });
    }
    first = end;
  }
  return steps;
}

/** Rest owed after `step`, given what comes next */
export function restAfter(
  exercises: WorkoutExercisePlan[],
  step: WorkoutStep,
  next: WorkoutStep | undefined
): number {
  if (!next) return 0;
  const ex = exercises[step.exIdx];
  if (next.exIdx === step.exIdx) return ex.restPeriodSeconds;
  if (exercises[next.exIdx].group !== ex.group) return 0;
  // Alternating: the partner's set is also rest for this muscle, so wait less
  const { rest_periods_seconds: full, superset_rest_seconds: paired } = strategy.progression;
  return ex.restPeriodSeconds === full.isolation ? paired.isolation : paired.compound;
}

function setSeconds(ex: WorkoutExercisePlan, set: WorkoutSetPlan): number {
  if (ex.isCardio) return (set.prescribedRepsMin ?? 20) * 60;
  if (ex.isTimed) return set.prescribedRepsMin ?? 60;
  const reps = set.isAmrap ? 8 : (set.prescribedRepsMax ?? set.prescribedRepsMin ?? 10);
  return reps * SECONDS_PER_REP * (ex.isUnilateral ? 2 : 1);
}

function minutesFrom(exercises: WorkoutExercisePlan[], start: number): number {
  const steps = buildSequence(exercises);
  let totalSeconds = 0;
  for (let i = start; i < steps.length; i++) {
    const { exIdx, setIdx } = steps[i];
    const ex = exercises[exIdx];
    totalSeconds += setSeconds(ex, ex.sets[setIdx]) + restAfter(exercises, steps[i], steps[i + 1]);
    if (setIdx === 0) totalSeconds += TRANSITION_SECONDS;
  }
  return Math.ceil(totalSeconds / 60);
}

export function estimateWorkoutDuration(exercises: WorkoutExercisePlan[]): number {
  return minutesFrom(exercises, 0);
}

export function estimateRemainingTime(
  exercises: WorkoutExercisePlan[],
  currentExerciseIdx: number,
  currentSetIdx: number
): number {
  const start = buildSequence(exercises).findIndex(
    (s) => s.exIdx === currentExerciseIdx && s.setIdx === currentSetIdx
  );
  return minutesFrom(exercises, Math.max(0, start));
}

export interface ProgressionUpdate {
  newWeightLb: number | null;
  newBandLb: number | null;
  newConsecutiveSuccesses: number;
  didProgress: boolean;
}

export function evaluateProgression(
  current: ProgressionRow,
  stratEx: StrategyExercise,
  repsAchieved: number,
  feedback: string | null
): ProgressionUpdate {
  const targetMax = current.target_reps_max ?? stratEx.reps_max ?? 10;
  const succeedThreshold = strategy.progression.increase_weight_after_consecutive_successes;
  const success = repsAchieved >= targetMax && feedback !== "couldnt_complete";
  const newSuccesses = success ? current.consecutive_successes + 1 : 0;
  const shouldProgress = newSuccesses >= succeedThreshold;

  if (!shouldProgress) {
    return {
      newWeightLb: current.current_weight_lb,
      newBandLb: current.current_band_lb,
      newConsecutiveSuccesses: newSuccesses,
      didProgress: false,
    };
  }

  const newWeightLb = current.current_weight_lb !== null
    ? nextDbWeight(current.current_weight_lb)
    : null;
  const newBandLb = current.current_band_lb !== null
    ? nextBandWeight(current.current_band_lb)
    : null;

  return {
    newWeightLb,
    newBandLb,
    newConsecutiveSuccesses: 0,
    didProgress: true,
  };
}
