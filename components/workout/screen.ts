"use client";

import { useEffect, useState } from "react";

/** Keep the phone screen on while mounted. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let requesting = false;
    let unmounted = false;

    async function acquire() {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
      if (requesting || (lock && !lock.released)) return;
      requesting = true;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (unmounted) await lock.release();
      } catch {
        // Refused (e.g. low power mode) — the next tap tries again
      } finally {
        requesting = false;
      }
    }

    // The browser drops the lock whenever the page is hidden, so take it again
    acquire();
    document.addEventListener("visibilitychange", acquire);
    document.addEventListener("pointerdown", acquire);
    return () => {
      unmounted = true;
      document.removeEventListener("visibilitychange", acquire);
      document.removeEventListener("pointerdown", acquire);
      lock?.release().catch(() => {});
    };
  }, []);
}

/**
 * Cover the app's navigation with the workout, and hide the browser's own bars
 * where the browser allows it (iPhone Safari does not).
 */
export function useFocusMode() {
  const [focusMode, setFocusMode] = useState(false);

  useEffect(() => {
    // Leaving fullscreen with the system gesture should leave focus mode too
    const sync = () => {
      if (!document.fullscreenElement) setFocusMode(false);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  function toggleFocusMode() {
    const next = !focusMode;
    setFocusMode(next);
    if (next) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  return { focusMode, toggleFocusMode };
}
