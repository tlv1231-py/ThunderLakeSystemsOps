"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { buildWorkoutPlan } from "@/lib/workout/engine";
import { estimateRemainingTime } from "@/lib/workout/engine";
import type { WorkoutPlan, WorkoutExercisePlan, WorkoutSetPlan, ProgressionRow } from "@/lib/workout/engine";
import type { DbWorkoutSession } from "@/services/workout-service";
import {
  completeSetAction,
  completeSessionAction,
  updateTravelModeAction,
  startWorkoutAction,
} from "@/app/(admin)/workout/actions";
import { WorkoutHeader } from "./WorkoutHeader";
import { ExerciseCard } from "./ExerciseCard";
import { useFocusMode, useWakeLock } from "./screen";

interface WorkoutPlayerProps {
  session: DbWorkoutSession;
  plan: WorkoutPlan;
  onComplete: (session: DbWorkoutSession, finalPlan: WorkoutPlan) => void;
  onTravelToggle: (newPlan: WorkoutPlan) => void;
  progressionMap: Record<string, ProgressionRow>;
}

export function WorkoutPlayer({
  session,
  plan,
  onComplete,
  onTravelToggle,
  progressionMap,
}: WorkoutPlayerProps) {
  // Local plan state (mutable for travel mode switches)
  const [localPlan, setLocalPlan] = useState<WorkoutPlan>(plan);
  const [travelMode, setTravelMode] = useState(session.travel_mode);

  // Find first incomplete exercise+set
  function findFirstIncomplete(p: WorkoutPlan): { exIdx: number; setIdx: number } {
    for (let ei = 0; ei < p.exercises.length; ei++) {
      for (let si = 0; si < p.exercises[ei].sets.length; si++) {
        if (!p.exercises[ei].sets[si].completed) return { exIdx: ei, setIdx: si };
      }
    }
    return { exIdx: p.exercises.length - 1, setIdx: p.exercises[p.exercises.length - 1].sets.length - 1 };
  }

  const initial = findFirstIncomplete(plan);
  const [currentExIdx, setCurrentExIdx] = useState(initial.exIdx);
  const [currentSetIdx, setCurrentSetIdx] = useState(initial.setIdx);
  const [restCountdown, setRestCountdown] = useState<number | null>(null);
  const [savingSetId, setSavingSetId] = useState<string | null>(null);

  useWakeLock();
  const { focusMode, toggleFocusMode } = useFocusMode();

  const restTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // What to do when the rest ends, whether it runs out or is skipped
  const restDoneRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (restTimerRef.current) clearInterval(restTimerRef.current);
    };
  }, []);

  function startRestTimer(seconds: number, onDone: () => void) {
    setRestCountdown(seconds);
    restDoneRef.current = onDone;
    if (restTimerRef.current) clearInterval(restTimerRef.current);
    // Count against the clock: phones slow or pause intervals in the background
    const endsAt = Date.now() + seconds * 1000;
    restTimerRef.current = setInterval(() => {
      const remaining = Math.ceil((endsAt - Date.now()) / 1000);
      if (remaining <= 0) finishRest();
      else setRestCountdown(remaining);
    }, 250);
  }

  function finishRest() {
    if (restTimerRef.current) clearInterval(restTimerRef.current);
    restTimerRef.current = null;
    setRestCountdown(null);
    const onDone = restDoneRef.current;
    restDoneRef.current = null;
    onDone?.();
  }

  function advanceToNext(p: WorkoutPlan, exIdx: number, setIdx: number) {
    const ex = p.exercises[exIdx];
    if (setIdx + 1 < ex.sets.length) {
      // More sets in this exercise
      setCurrentSetIdx(setIdx + 1);
    } else if (exIdx + 1 < p.exercises.length) {
      // Next exercise
      setCurrentExIdx(exIdx + 1);
      setCurrentSetIdx(0);
    } else {
      // Workout complete
      handleComplete(p);
    }
  }

  async function handleSetComplete(
    set: WorkoutSetPlan,
    actualReps: number,
    actualWeightLb: number | null,
    feedback: string | null
  ) {
    if (!set.setId) return;
    setSavingSetId(set.setId);

    // Optimistic update
    const updatedPlan: WorkoutPlan = {
      ...localPlan,
      exercises: localPlan.exercises.map((ex, ei) =>
        ei !== currentExIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, si) =>
                si !== currentSetIdx
                  ? s
                  : { ...s, completed: true, actualReps, actualWeightLb, feedback, completedAt: new Date().toISOString() }
              ),
            }
      ),
    };
    setLocalPlan(updatedPlan);

    try {
      await completeSetAction(set.setId, actualReps, actualWeightLb, feedback);
    } catch (e) {
      console.error("Failed to save set", e);
    } finally {
      setSavingSetId(null);
    }

    const ex = localPlan.exercises[currentExIdx];
    const isLastSetOfExercise = currentSetIdx === ex.sets.length - 1;
    const hasRestPeriod = ex.restPeriodSeconds > 0 && !isLastSetOfExercise;

    if (hasRestPeriod) {
      startRestTimer(ex.restPeriodSeconds, () => {
        advanceToNext(updatedPlan, currentExIdx, currentSetIdx);
      });
    } else {
      advanceToNext(updatedPlan, currentExIdx, currentSetIdx);
    }
  }

  async function handleComplete(finalPlan: WorkoutPlan) {
    try {
      await completeSessionAction(session.id);
      // The summary needs the plan with its completed sets, not the starting one
      onComplete({ ...session, status: "completed", completed_at: new Date().toISOString() }, finalPlan);
    } catch (e) {
      console.error("Failed to complete session", e);
    }
  }

  async function handleTravelToggle() {
    const newTravel = !travelMode;
    setTravelMode(newTravel);

    // Build new plan
    const newPlan = buildWorkoutPlan(session.day_of_week, newTravel, progressionMap);
    if (!newPlan) return;

    // Preserve completion state from current plan
    for (const ex of newPlan.exercises) {
      // Match by position: travel mode swaps the exercise slug
      const existing = localPlan.exercises.find((e) => e.order === ex.order);
      if (existing) {
        for (const set of ex.sets) {
          const existingSet = existing.sets.find((s) => s.setNumber === set.setNumber);
          if (existingSet) {
            set.setId = existingSet.setId;
            set.completed = existingSet.completed;
            set.completedAt = existingSet.completedAt;
            set.actualReps = existingSet.actualReps;
            set.actualWeightLb = existingSet.actualWeightLb;
            set.feedback = existingSet.feedback;
          }
        }
      }
    }

    setLocalPlan(newPlan);
    onTravelToggle(newPlan);

    try {
      await updateTravelModeAction(session.id, newTravel);
    } catch (e) {
      console.error("Failed to update travel mode", e);
    }
  }

  const currentEx = localPlan.exercises[currentExIdx];
  const currentSet = currentEx?.sets[currentSetIdx];
  const completedSets = localPlan.exercises.flatMap((e) => e.sets).filter((s) => s.completed).length;
  const totalSets = localPlan.exercises.flatMap((e) => e.sets).length;
  const remainingMins = estimateRemainingTime(localPlan.exercises, currentExIdx, currentSetIdx);

  if (!currentEx || !currentSet) return null;

  return (
    <div
      className={
        focusMode
          ? "fixed inset-0 z-50 overflow-y-auto bg-zinc-950 p-3"
          : "flex flex-col h-full max-w-3xl"
      }
    >
      <WorkoutHeader
        focusMode={focusMode}
        onFocusToggle={toggleFocusMode}
        focus={localPlan.focus}
        currentExercise={currentExIdx + 1}
        totalExercises={localPlan.exercises.length}
        completedSets={completedSets}
        totalSets={totalSets}
        remainingMinutes={remainingMins}
        travelMode={travelMode}
        onTravelToggle={handleTravelToggle}
        sessionStartedAt={session.started_at}
      />

      <div className="flex-1 mt-4">
        <ExerciseCard
          // Remount per set so reps and weight start from that set's prescription
          key={`${currentExIdx}-${currentSetIdx}`}
          previousReps={currentEx.sets[currentSetIdx - 1]?.actualReps ?? null}
          previousWeight={currentEx.sets[currentSetIdx - 1]?.actualWeightLb ?? null}
          exercise={currentEx}
          currentSetIdx={currentSetIdx}
          onSetComplete={handleSetComplete}
          restCountdown={restCountdown}
          onSkipRest={finishRest}
          isSaving={savingSetId !== null}
          nextExercise={localPlan.exercises[currentExIdx + 1]}
        />
      </div>
    </div>
  );
}
