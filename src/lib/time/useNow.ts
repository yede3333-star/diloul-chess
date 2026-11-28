"use client";

import { useSyncExternalStore } from "react";

/**
 * The current time in ms, rounded to the minute and refreshed every minute.
 * 0 while prerendering, so nothing time-based (due reviews, today) is decided on the server
 * (Cache Components forbids `Date.now()` during prerendering).
 */
const minute = () => Math.floor(Date.now() / 60_000) * 60_000;

function subscribe(cb: () => void) {
  const id = window.setInterval(cb, 30_000);
  return () => window.clearInterval(id);
}

export function useNow(): number {
  return useSyncExternalStore(subscribe, minute, () => 0);
}
