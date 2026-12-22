"use client";

import {
  requestPlaybackBack,
  requestPlaybackForward,
  requestPlaybackJump,
  requestPlaybackReset,
  requestPlaybackTogglePlay,
  useCubePlaybackState,
} from '../lib/cubePlaybackStore';

const controlButtonClass =
  'py-2 px-3 text-xs border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-300 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40';

export default function SolvePlayback() {
  const { moves, currentStep, isPlaying, isBusy, cubeSolved } =
    useCubePlaybackState();
  const hasMoves = moves.length > 0;

  return (
    <div className="flex h-full w-full flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-gray-900">Solve Playback</h2>
        {hasMoves && (
          <span className="text-xs text-gray-500">
            Step {currentStep} / {moves.length}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={requestPlaybackReset}
          disabled={!hasMoves || isBusy || isPlaying || currentStep === 0}
          className={controlButtonClass}
        >
          Reset
        </button>
        <button
          type="button"
          onClick={requestPlaybackBack}
          disabled={!hasMoves || isBusy || isPlaying || currentStep === 0}
          className={controlButtonClass}
        >
          Back
        </button>
        <button
          type="button"
          onClick={requestPlaybackTogglePlay}
          disabled={!hasMoves || (isBusy && !isPlaying)}
          className={controlButtonClass}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          onClick={requestPlaybackForward}
          disabled={!hasMoves || isBusy || isPlaying || currentStep >= moves.length}
          className={controlButtonClass}
        >
          Forward
        </button>
      </div>

      {hasMoves ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {moves.map((move, index) => {
            const applied = index < currentStep;
            const isNext = index === currentStep;
            return (
              <button
                key={`${move.raw}-${index}`}
                type="button"
                onClick={() => requestPlaybackJump(index + 1)}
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
      ) : (
        <p className="mt-3 text-xs text-gray-500">
          {cubeSolved
            ? 'No moves needed — the cube is already solved.'
            : 'Solve the cube to load the move-by-move playback.'}
        </p>
      )}
    </div>
  );
}
