"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { buildWorkoutPlan } from "@/lib/workout/engine";
import { buildSequence, estimateRemainingTime, restAfter } from "@/lib/workout/engine";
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

  // Resume at the first incomplete set, in the order sets are performed
  function findFirstIncomplete(p: WorkoutPlan): { exIdx: number; setIdx: number } {
    const steps = buildSequence(p.exercises);
    return steps.find((s) => !p.exercises[s.exIdx].sets[s.setIdx].completed) ?? steps[steps.length - 1];
  }

  function stepAfter(p: WorkoutPlan, exIdx: number, setIdx: number) {
    const steps = buildSequence(p.exercises);
    return steps[steps.findIndex((s) => s.exIdx === exIdx && s.setIdx === setIdx) + 1];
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
    const next = stepAfter(p, exIdx, setIdx);
    if (next) {
      setCurrentExIdx(next.exIdx);
      setCurrentSetIdx(next.setIdx);
    } else {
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

    const rest = restAfter(
      updatedPlan.exercises,
      { exIdx: currentExIdx, setIdx: currentSetIdx },
      stepAfter(updatedPlan, currentExIdx, currentSetIdx)
    );

    if (rest > 0) {
      startRestTimer(rest, () => {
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

  const next = stepAfter(localPlan, currentExIdx, currentSetIdx);
  const nextEx = next ? localPlan.exercises[next.exIdx] : undefined;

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
          upNext={
            next && nextEx
              ? {
                  exercise: nextEx,
                  setNumber: next.setIdx + 1,
                  weight:
                    nextEx.sets[next.setIdx - 1]?.actualWeightLb ??
                    nextEx.sets[next.setIdx].prescribedWeightLb ??
                    nextEx.sets[next.setIdx].prescribedBandLb,
                }
              : undefined
          }
          restSeconds={restAfter(localPlan.exercises, { exIdx: currentExIdx, setIdx: currentSetIdx }, next)}
          pairedWith={localPlan.exercises
            .filter((e) => e.group === currentEx.group && e !== currentEx)
            .map((e) => e.name)}
        />
      </div>
    </div>
  );
}
