"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const UPDATE_INTERVAL_MS = 60_000;

let currentTime = 0;
let intervalId: number | null = null;

function notifyListeners() {
  currentTime = Date.now();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  if (listeners.size === 1) {
    currentTime = Date.now();
    intervalId = window.setInterval(notifyListeners, UPDATE_INTERVAL_MS);
  }

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0 && intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };
}

function getSnapshot() {
  return currentTime;
}

function getServerSnapshot() {
  return 0;
}

export function useCurrentTime(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
