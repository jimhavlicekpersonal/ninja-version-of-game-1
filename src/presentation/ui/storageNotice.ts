/**
 * When the "this browser can't save your village" notice is given (main.ts).
 *
 * P6-09 (PLY-09) moved the banner after the tutorial because it covered the Keep on the first screen; RUN-3
 * (blueprint 2026-11-27) found that a brand-new player in a private window then played the whole tutorial without a
 * word and lost it on a reload. Now a new player gets the same sentence once at the start as a one-line toast (it
 * covers nothing the tutorial points at), and the banner still follows after the tutorial.
 */
export interface StorageNoticePlan {
  /** Say it at once as a toast. */
  toastNow: boolean;
  /** The banner: at once, after the tutorial, or none (storage works). */
  banner: 'now' | 'afterTutorial' | null;
}

export function storageNoticePlan(o: { persistent: boolean; failed: boolean; tutorialDone: boolean }): StorageNoticePlan {
  if (o.persistent) return { toastNow: false, banner: null };
  // Beast Mode SAV-01: a storage error is said at once, tutorial or not.
  if (o.failed || o.tutorialDone) return { toastNow: false, banner: 'now' };
  return { toastNow: true, banner: 'afterTutorial' };
}
