"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CubeEngine } from '../lib/cubeEngine';
import {
  registerCubePlaybackActions,
  updateCubePlayback,
} from '../lib/cubePlaybackStore';
import {
  FACE_ORDER,
  buildStickerMap,
  getFaceFromColors,
  isCubeSolved,
  parseSolution,
  type Face,
} from '../lib/cubeModel';
import { focusCubeFace, useCubePreviewState } from '../lib/cubePreviewStore';

const PLAYBACK_MOVE_DURATION_MS = 1200;
const PLAYBACK_MOVE_GAP_MS = 400;

type CubePreviewProps = {
  scanStatus?: string;
  previewHeight?: number;
};

export default function CubePreview({
  scanStatus = '',
  previewHeight = 300,
}: CubePreviewProps) {
  const {
    scannedFaces,
    currentFace,
    focusRequest,
    liveColors,
    isLiveDetecting,
    solution,
  } = useCubePreviewState();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CubeEngine | null>(null);
  const lastAppliedSignatureRef = useRef('');
  const dragStateRef = useRef({
    active: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
  });

  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const playRef = useRef(false);
  const stepRef = useRef(0);
  const generationRef = useRef(0);

  const moves = useMemo(() => parseSolution(solution), [solution]);
  const movesRef = useRef(moves);

  const baseStickerMap = useMemo(() => buildStickerMap(scannedFaces), [scannedFaces]);
  const baseStickerMapRef = useRef(baseStickerMap);

  const baseSignature = useMemo(() => JSON.stringify(scannedFaces), [scannedFaces]);
  const baseSignatureRef = useRef(baseSignature);

  const playbackKey = `${baseSignature}|${solution}`;
  const [lastPlaybackKey, setLastPlaybackKey] = useState(playbackKey);
  if (lastPlaybackKey !== playbackKey) {
    setLastPlaybackKey(playbackKey);
    setCurrentStep(0);
    setIsPlaying(false);
    setIsBusy(false);
  }

  const liveFace = useMemo(() => {
    if (!isLiveDetecting) return null;
    return getFaceFromColors(liveColors);
  }, [isLiveDetecting, liveColors]);

  const showLivePreview =
    !solution &&
    isLiveDetecting &&
    liveFace !== null &&
    Array.isArray(liveColors) &&
    liveColors.length === 9;

  const displayMap = useMemo(() => {
    if (showLivePreview && liveFace && liveColors) {
      return buildStickerMap(scannedFaces, { [liveFace]: liveColors });
    }
    return baseStickerMap;
  }, [showLivePreview, liveFace, liveColors, scannedFaces, baseStickerMap]);

  const displaySignature = useMemo(() => {
    if (showLivePreview && liveFace && liveColors) {
      return `${baseSignature}|live|${liveFace}|${liveColors.join(',')}`;
    }
    return baseSignature;
  }, [showLivePreview, liveFace, liveColors, baseSignature]);

  const latestDisplayRef = useRef({ map: displayMap, signature: displaySignature });

  useEffect(() => {
    movesRef.current = moves;
  }, [moves]);

  useEffect(() => {
    baseStickerMapRef.current = baseStickerMap;
    baseSignatureRef.current = baseSignature;
  }, [baseStickerMap, baseSignature]);

  useEffect(() => {
    latestDisplayRef.current = { map: displayMap, signature: displaySignature };
  }, [displayMap, displaySignature]);

  // Create the Three.js scene once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new CubeEngine(container);
    engineRef.current = engine;

    const initial = latestDisplayRef.current;
    engine.setStickerMap(initial.map);
    lastAppliedSignatureRef.current = initial.signature;
    engine.resize(container.clientWidth || 480, container.clientHeight || 300);

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      engine.zoomBy(Math.exp(event.deltaY * 0.001));
    };
    container.addEventListener('wheel', handleWheel, { passive: false });

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      engine.resize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(container);

    return () => {
      container.removeEventListener('wheel', handleWheel);
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Rotate the cube to show the face selected by a face chip or keyboard shortcut.
  useEffect(() => {
    if (!focusRequest) return;
    engineRef.current?.focusFace(focusRequest.face);
  }, [focusRequest]);

  // Any new scan or new solution restarts playback from the scanned state.
  useEffect(() => {
    generationRef.current += 1;
    playRef.current = false;
    stepRef.current = 0;

    const engine = engineRef.current;
    if (!engine) return;

    const latest = latestDisplayRef.current;
    engine.setStickerMap(latest.map);
    lastAppliedSignatureRef.current = latest.signature;
  }, [baseSignature, solution]);

  // Live detection previews the currently detected face on the cube.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (lastAppliedSignatureRef.current === displaySignature) return;

    engine.setStickerMap(displayMap);
    lastAppliedSignatureRef.current = displaySignature;
  }, [displaySignature, displayMap]);

  useEffect(() => {
    return () => {
      generationRef.current += 1;
      playRef.current = false;
    };
  }, []);

  const resetToStep = useCallback(async (target: number) => {
    const engine = engineRef.current;
    if (!engine) return;

    generationRef.current += 1;
    const generation = generationRef.current;
    playRef.current = false;
    setIsPlaying(false);
    setIsBusy(true);

    engine.setStickerMap(baseStickerMapRef.current);
    for (let i = 0; i < target; i++) {
      const move = movesRef.current[i];
      if (!move) break;
      await engine.applyMove(move, false);
    }

    if (generation !== generationRef.current) return;

    stepRef.current = target;
    setCurrentStep(target);
    lastAppliedSignatureRef.current = baseSignatureRef.current;
    setIsBusy(false);
  }, []);

  const handleStepForward = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || playRef.current || isBusy) return;

    const step = stepRef.current;
    const move = movesRef.current[step];
    if (!move) return;

    const generation = generationRef.current;
    setIsBusy(true);
    await engine.applyMove(move, true, PLAYBACK_MOVE_DURATION_MS);
    if (generation !== generationRef.current) return;

    stepRef.current = step + 1;
    setCurrentStep(step + 1);
    setIsBusy(false);
  }, [isBusy]);

  const handleStepBack = useCallback(async () => {
    if (!engineRef.current || playRef.current || isBusy || stepRef.current <= 0) {
      return;
    }
    await resetToStep(stepRef.current - 1);
  }, [isBusy, resetToStep]);

  const handleJump = useCallback(
    async (target: number) => {
      if (!engineRef.current || playRef.current || isBusy) return;
      await resetToStep(target);
    },
    [isBusy, resetToStep]
  );

  const handleReset = useCallback(async () => {
    if (!engineRef.current || playRef.current || isBusy) return;
    await resetToStep(0);
  }, [isBusy, resetToStep]);

  const handlePlayPause = useCallback(async () => {
    if (playRef.current) {
      playRef.current = false;
      setIsPlaying(false);
      return;
    }

    if (!engineRef.current || movesRef.current.length === 0) return;

    if (stepRef.current >= movesRef.current.length) {
      await resetToStep(0);
    }

    if (!engineRef.current) return;

    playRef.current = true;
    setIsPlaying(true);
    const generation = generationRef.current;

    while (
      playRef.current &&
      generation === generationRef.current &&
      stepRef.current < movesRef.current.length
    ) {
      const move = movesRef.current[stepRef.current];
      setIsBusy(true);
      await engineRef.current?.applyMove(
        move,
        true,
        PLAYBACK_MOVE_DURATION_MS
      );
      if (generation !== generationRef.current || !engineRef.current) break;

      stepRef.current += 1;
      setCurrentStep(stepRef.current);

      if (stepRef.current >= movesRef.current.length) {
        playRef.current = false;
        setIsPlaying(false);
        break;
      }

      await new Promise<void>((resolve) =>
        setTimeout(resolve, PLAYBACK_MOVE_GAP_MS)
      );
    }

    if (generation === generationRef.current) {
      playRef.current = false;
      setIsPlaying(false);
      setIsBusy(false);
    }
  }, [resetToStep]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    engineRef.current?.rotateBy(dx, dy);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.pointerId !== event.pointerId) return;
    dragStateRef.current.active = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const scannedCount = FACE_ORDER.filter((face) => {
    const colors = scannedFaces[face];
    return (
      Array.isArray(colors) &&
      colors.length === 9 &&
      colors.every((color) => color && color !== 'unknown')
    );
  }).length;

  const cubeSolved = useMemo(() => isCubeSolved(scannedFaces), [scannedFaces]);

  useEffect(() => {
    updateCubePlayback({ moves, currentStep, isPlaying, isBusy, cubeSolved });
  }, [moves, currentStep, isPlaying, isBusy, cubeSolved]);

  useEffect(() => {
    registerCubePlaybackActions({
      reset: handleReset,
      back: handleStepBack,
      togglePlay: handlePlayPause,
      forward: handleStepForward,
      jump: handleJump,
    });
    return () => registerCubePlaybackActions(null);
  }, [
    handleReset,
    handleStepBack,
    handlePlayPause,
    handleStepForward,
    handleJump,
  ]);

  return (
    <div
      className="flex w-full flex-col overflow-hidden rounded-xl bg-white"
      style={{ height: previewHeight }}
    >
      <div className="relative min-h-0 flex-1">
        <div
          ref={containerRef}
          className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onLostPointerCapture={handlePointerUp}
        />
        <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/5 px-3 py-1 text-[11px] text-gray-500">
          Drag to rotate
        </div>
        <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => engineRef.current?.resetView()}
            className="rounded-lg border border-gray-200 bg-white/90 px-3 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-100"
          >
            Reset view
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => engineRef.current?.zoomBy(0.85)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white/90 text-base font-semibold text-gray-700 transition-colors hover:bg-gray-100"
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => engineRef.current?.zoomBy(1.18)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white/90 text-base font-semibold text-gray-700 transition-colors hover:bg-gray-100"
          >
            −
          </button>
        </div>
      </div>

      <div className="max-h-[50%] shrink-0 overflow-y-auto border-t border-gray-200 bg-white p-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-gray-900">
            Live detection
          </h3>
          {isLiveDetecting && (
            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
              LIVE
            </span>
          )}
        </div>

        <p className="text-xs text-gray-600">
          {showLivePreview && liveFace
            ? `Face ${liveFace} is being previewed on the 3D cube.`
            : solution
              ? 'Live preview is hidden while solve playback is loaded.'
              : isLiveDetecting
                ? Array.isArray(liveColors) && liveColors.length === 9
                  ? 'Waiting to identify the face from its center sticker.'
                  : 'Waiting for the cube to be detected...'
                : 'Start Live Detection to preview the face in real time.'}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-gray-600">
          <span className="mr-1">Scanned: {scannedCount}/6</span>
          {FACE_ORDER.map((face: Face) => {
            const colors = scannedFaces[face];
            const isScanned =
              Array.isArray(colors) &&
              colors.length === 9 &&
              colors.every((color) => color && color !== 'unknown');
            const isCurrent =
              (showLivePreview && liveFace ? liveFace : currentFace) === face;

            return (
              <button
                type="button"
                key={face}
                onClick={() => focusCubeFace(face)}
                title={`Rotate cube to show the ${face} face`}
                className={
                  'inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border text-[11px] font-bold transition-transform hover:scale-110 ' +
                  (isScanned
                    ? 'border-gray-300 bg-gray-900 text-white'
                    : 'border-dashed border-gray-300 bg-white text-gray-400') +
                  (isCurrent ? ' ring-2 ring-blue-400 ring-offset-1' : '')
                }
              >
                {face}
              </button>
            );
          })}
        </div>

        {scanStatus && (
          <p className="mt-1.5 break-words text-[11px] text-gray-600">
            {scanStatus}
          </p>
        )}

        <p className="mt-1.5 text-[11px] text-gray-500">
          Press U, R, F, D, L, or B to store the face currently being detected.
        </p>
      </div>
    </div>
  );
}
