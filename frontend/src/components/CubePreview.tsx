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
  COLOR_HEX,
  FACE_ORDER,
  buildStickerMap,
  getFaceFromColors,
  isCubeSolved,
  parseSolution,
  type Face,
} from '../lib/cubeModel';
import { useCubePreviewState } from '../lib/cubePreviewStore';

const controlButtonClass =
  'py-2 px-3 text-xs border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-300 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40';

export default function CubePreview() {
  const { scannedFaces, currentFace, liveColors, isLiveDetecting, solution } =
    useCubePreviewState();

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
    engine.resize(container.clientWidth || 480, container.clientHeight || 360);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      engine.resize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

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
    await engine.applyMove(move, true);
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
      await engineRef.current?.applyMove(move, true, 240);
      if (generation !== generationRef.current || !engineRef.current) break;

      stepRef.current += 1;
      setCurrentStep(stepRef.current);

      if (stepRef.current >= movesRef.current.length) {
        playRef.current = false;
        setIsPlaying(false);
        break;
      }

      await new Promise<void>((resolve) => setTimeout(resolve, 110));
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
  const showLiveGrid =
    isLiveDetecting && Array.isArray(liveColors) && liveColors.length === 9;

  return (
    <section className="mt-10 mb-16 w-full max-w-6xl px-6">
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-1">
          <h2 className="text-lg font-bold text-gray-900">
            3D Cube Preview &amp; Solve Playback
          </h2>
          <p className="text-xs text-gray-600">
            Drag the cube to rotate it. Unscanned stickers stay white; live
            detection previews the face currently in front of the camera, and
            stored faces fill the cube in real time.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
          <div className="relative h-[360px] w-full overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div
              ref={containerRef}
              className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onLostPointerCapture={handlePointerUp}
            />
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/5 px-3 py-1 text-[11px] text-gray-500">
              Drag to rotate
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.resetView()}
              className="absolute right-3 top-3 rounded-lg border border-gray-200 bg-white/90 px-3 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-100"
            >
              Reset view
            </button>
          </div>

          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-gray-200 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-gray-900">
                  Live detection
                </h3>
                {isLiveDetecting && (
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                    LIVE
                  </span>
                )}
              </div>

              {showLiveGrid && liveColors ? (
                <>
                  <p className="mb-2 text-xs text-gray-600">
                    {showLivePreview && liveFace
                      ? `Face ${liveFace} is being previewed on the 3D cube.`
                      : solution
                        ? 'Live preview is hidden while solve playback is loaded.'
                        : 'Waiting to identify the face from its center sticker.'}
                  </p>
                  <div className="mx-auto grid w-32 grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
                    {liveColors.map((color, index) => (
                      <div
                        key={index}
                        className="aspect-square rounded-[3px] border border-black/10"
                        style={{
                          backgroundColor:
                            color === 'unknown'
                              ? '#e5e7eb'
                              : COLOR_HEX[color] ?? '#e5e7eb',
                        }}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-gray-500">
                  {isLiveDetecting
                    ? 'Waiting for the cube to be detected...'
                    : 'Start Live Detection to preview the face in real time.'}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-gray-600">
                <span className="mr-1">Scanned: {scannedCount}/6</span>
                {FACE_ORDER.map((face: Face) => {
                  const isScanned = (() => {
                    const colors = scannedFaces[face];
                    return (
                      Array.isArray(colors) &&
                      colors.length === 9 &&
                      colors.every(
                        (color) => color && color !== 'unknown'
                      )
                    );
                  })();

                  const isCurrent =
                    (showLivePreview && liveFace ? liveFace : currentFace) === face;
                  return (
                    <span
                      key={face}
                      className={
                        'inline-flex h-6 w-6 items-center justify-center rounded-md border text-[11px] font-bold ' +
                        (isScanned
                          ? 'border-gray-300 bg-gray-900 text-white'
                          : 'border-dashed border-gray-300 bg-white text-gray-400') +
                        (isCurrent ? ' ring-2 ring-blue-400 ring-offset-1' : '')
                      }
                    >
                      {face}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-gray-900">
                  Solve playback
                </h3>
                {moves.length > 0 && (
                  <span className="text-xs text-gray-500">
                    Step {currentStep} / {moves.length}
                  </span>
                )}
              </div>

              {moves.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={isBusy || isPlaying || currentStep === 0}
                      className={controlButtonClass}
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={handleStepBack}
                      disabled={isBusy || isPlaying || currentStep === 0}
                      className={controlButtonClass}
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handlePlayPause}
                      disabled={isBusy && !isPlaying}
                      className={controlButtonClass}
                    >
                      {isPlaying ? 'Pause' : 'Play'}
                    </button>
                    <button
                      type="button"
                      onClick={handleStepForward}
                      disabled={isBusy || isPlaying || currentStep >= moves.length}
                      className={controlButtonClass}
                    >
                      Forward
                    </button>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-gray-700">
                    <div>
                      Current move:{' '}
                      <span className="font-semibold text-gray-900">
                        {currentStep > 0 ? moves[currentStep - 1].raw : '—'}
                      </span>
                    </div>
                    <div>
                      Next move:{' '}
                      <span className="font-semibold text-gray-900">
                        {currentStep < moves.length
                          ? moves[currentStep].raw
                          : 'Solved!'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {moves.map((move, index) => {
                      const applied = index < currentStep;
                      const isNext = index === currentStep;
                      return (
                        <button
                          key={`${move.raw}-${index}`}
                          type="button"
                          onClick={() => handleJump(index + 1)}
                          disabled={isBusy || isPlaying}
                          title={`Jump to after ${move.raw}`}
                          className={
                            'rounded-md border px-2 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ' +
                            (applied
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : isNext
                                ? 'border-blue-300 bg-blue-50 text-blue-700'
                                : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-100')
                          }
                        >
                          {move.raw}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-xs text-gray-500">
                  {cubeSolved
                    ? 'No moves needed — the cube is already solved.'
                    : 'Solve the cube to load the move-by-move playback.'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
