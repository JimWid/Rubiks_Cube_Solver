"use client";

import { useSyncExternalStore } from 'react';
import type { CubeMove } from './cubeModel';

export type CubePlaybackSnapshot = {
  moves: CubeMove[];
  currentStep: number;
  isPlaying: boolean;
  isBusy: boolean;
  cubeSolved: boolean;
};

export type CubePlaybackActions = {
  reset: () => void;
  back: () => void;
  togglePlay: () => void;
  forward: () => void;
  jump: (target: number) => void;
};

const initialSnapshot: CubePlaybackSnapshot = {
  moves: [],
  currentStep: 0,
  isPlaying: false,
  isBusy: false,
  cubeSolved: false,
};

const noopActions: CubePlaybackActions = {
  reset: () => {},
  back: () => {},
  togglePlay: () => {},
  forward: () => {},
  jump: () => {},
};

let snapshot = initialSnapshot;
let actions = noopActions;
const listeners = new Set<() => void>();

export function updateCubePlayback(patch: Partial<CubePlaybackSnapshot>) {
  const changed = (Object.keys(patch) as (keyof CubePlaybackSnapshot)[]).some(
    (key) => snapshot[key] !== patch[key]
  );
  if (!changed) return;

  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

export function registerCubePlaybackActions(
  nextActions: CubePlaybackActions | null
) {
  actions = nextActions ?? noopActions;
}

export function requestPlaybackReset() {
  actions.reset();
}

export function requestPlaybackBack() {
  actions.back();
}

export function requestPlaybackTogglePlay() {
  actions.togglePlay();
}

export function requestPlaybackForward() {
  actions.forward();
}

export function requestPlaybackJump(target: number) {
  actions.jump(target);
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

export function useCubePlaybackState() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
