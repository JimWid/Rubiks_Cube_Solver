"use client";

import { useSyncExternalStore } from 'react';
import type { Face } from './cubeModel';

export type CubePreviewSnapshot = {
  scannedFaces: Record<string, string[]>;
  currentFace: Face;
  liveColors: string[] | null;
  isLiveDetecting: boolean;
  solution: string;
};

const initialSnapshot: CubePreviewSnapshot = {
  scannedFaces: { U: [], R: [], F: [], D: [], L: [], B: [] },
  currentFace: 'U',
  liveColors: null,
  isLiveDetecting: false,
  solution: '',
};

let snapshot = initialSnapshot;
const listeners = new Set<() => void>();

function arraysEqual(a: string[] | null, b: string[] | null) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

export function updateCubePreview(patch: Partial<CubePreviewSnapshot>) {
  const changed = (Object.keys(patch) as (keyof CubePreviewSnapshot)[]).some(
    (key) => {
      if (key === 'liveColors') {
        return !arraysEqual(snapshot.liveColors, patch.liveColors ?? null);
      }
      return snapshot[key] !== patch[key];
    }
  );
  if (!changed) return;

  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return snapshot;
}

function getServerSnapshot() {
  return initialSnapshot;
}

export function useCubePreviewState() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
