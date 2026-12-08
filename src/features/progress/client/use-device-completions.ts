"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccountLessons } from "./account-lessons";
import { deviceProgress } from "./device-progress";
import type { ProgressStore } from "./progress-store";

/**
 * The IDs of the completed lessons (docs/spec/02-architecture.md section 10).
 * A guest's are filled in from this device, and are undefined until it has
 * answered. Read again after each new completion
 * in this page, after a sync rewrites the list, and when the tab is shown again, so a lesson passed in
 * another tab appears on return.
 *
 * A signed-in learner's account lessons, read on the server, are added, so
 * they show in the first HTML and before the device answers.
 *
 * With `enabled` false the device is not asked and the answer stays
 * undefined: the admin's preview asks nothing of the device (FR-ADM-08).
 */
export function useDeviceCompletions(
  store: () => ProgressStore = deviceProgress,
  enabled = true,
): ReadonlySet<string> | undefined {
  const account = useAccountLessons();
  const [completed, setCompleted] = useState<ReadonlySet<string>>();
  useEffect(() => {
    if (!enabled) return;
    const progress = store();
    let live = true;
    const read = () => {
      void progress.completions().then((list) => {
        if (live) setCompleted(new Set(list.map((completion) => completion.lessonId)));
      });
    };
    const shown = () => {
      if (document.visibilityState === "visible") read();
    };
    read();
    const unsubscribe = progress.subscribe(read);
    const unsubscribeRewrites = progress.subscribeRewrites(read);
    document.addEventListener("visibilitychange", shown);
    window.addEventListener("pageshow", read);
    return () => {
      live = false;
      unsubscribe();
      unsubscribeRewrites();
      document.removeEventListener("visibilitychange", shown);
      window.removeEventListener("pageshow", read);
    };
  }, [store, enabled]);
  return useMemo(
    () =>
      !enabled
        ? undefined
        : account === undefined
          ? completed
          : new Set([...account, ...(completed ?? [])]),
    [account, completed, enabled],
  );
}
