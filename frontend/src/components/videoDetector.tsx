"use client"

import Webcam from 'react-webcam';
import { useRef, useState, useEffect} from 'react';
import { LoadModel } from './runModel';
import { InferenceSession, Tensor } from 'onnxruntime-web';
import { updateCubePreview } from '../lib/cubePreviewStore';

type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

const KEY_TO_FACE: Record<string, Face> = {
  u: 'U',
  r: 'R',
  f: 'F',
  d: 'D',
  l: 'L',
  b: 'B',
};

const ObjectDetectionCamera = (props: {
  width: number;
  height: number;
  modelName: string;
  session: InferenceSession;
  preprocess: (ctx: CanvasRenderingContext2D) => Tensor;
  postprocess: (
    outputTensor: Tensor,
    inferenceTime: number,
    ctx: CanvasRenderingContext2D,
    modelName: string,
    sourceCtx?: CanvasRenderingContext2D
  ) => Promise<any> | any;
  currentModelResolution: number[];
  changeCurrentModelResolution: (width?: number, height?: number) => void;
  currentFace?: 'U' | 'D' | 'L' | 'R' | 'F' | 'B';
  setCurrentFace?: (face: 'U' | 'D' | 'L' | 'R' | 'F' | 'B') => void;
  onClearScans?: () => void;
  onFaceScanned?: (face: 'U'|'R'|'F'|'D'|'L'|'B', colors: string[]) => void;
  scannedFaces?: Record<string, string[]>;
  kociembaString?: string;
  solution?: string;
  solveError?: string;
  isSolving?: boolean;
  onSolve?: () => void;
}) => {

  const [inferenceTime, setInferenceTime] = useState<number>(0);
  const [totalTime, setTotalTime] = useState<number>(0);
  const [scanStatus, setScanStatus] = useState<string>('');
  const webcamRef = useRef<Webcam>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveDetection = useRef<boolean>(false);
  const latestDetection = useRef<{ colors: string[] } | null>(null);
  const snapshotCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const storeFaceRef = useRef<(face: Face) => void>(() => {});
  const [lastCaptureColors, setLastCaptureColors] = useState<string[] | null>(
    null
  );

  const [facingMode, setFacingMode] = useState<string>('environment');
  const originalSize = useRef<number[]>([0, 0]);

  const [modelResolution, setModelResolution] = useState<number[]>(
    props.currentModelResolution
  );

  useEffect(() => {
    setModelResolution(props.currentModelResolution);
  }, [props.currentModelResolution]);

  const capture = () => {
    const canvas = videoCanvasRef.current!;
    const context = canvas.getContext('2d', {
      willReadFrequently: true,
    })!;

    if (facingMode === 'user') {
      context.setTransform(-1, 0, 0, 1, canvas.width, 0);
    }

    context.drawImage(
      webcamRef.current!.video!,
      0,
      0,
      canvas.width,
      canvas.height
    );

    if (facingMode === 'user') {
      context.setTransform(1, 0, 0, 1, 0, 0);
    }
    return context;
  };
  
  const runModel = async (ctx: CanvasRenderingContext2D) => {
    // Keep an untouched copy of the current frame for sticker color sampling.
    if (!snapshotCanvasRef.current) {
      snapshotCanvasRef.current = document.createElement('canvas');
    }
    const snapshotCanvas = snapshotCanvasRef.current;
    if (
      snapshotCanvas.width !== ctx.canvas.width ||
      snapshotCanvas.height !== ctx.canvas.height
    ) {
      snapshotCanvas.width = ctx.canvas.width;
      snapshotCanvas.height = ctx.canvas.height;
    }
    const sourceCtx = snapshotCanvas.getContext('2d', {
      willReadFrequently: true,
    })!;
    sourceCtx.drawImage(ctx.canvas, 0, 0);

    const data = props.preprocess(ctx);
    const [outputTensor, inferenceTime] = await LoadModel(
      props.session,
      data
    );
    let result: { colors?: string[] } | null = null;
    if (props.postprocess) {
      try {
        result = await props.postprocess(
          outputTensor,
          inferenceTime,
          ctx,
          props.modelName,
          sourceCtx
        );
      } catch (e) {
        console.error('postprocess error', e);
      }
    }
    latestDetection.current =
      result && Array.isArray(result.colors) && result.colors.length > 0
        ? { colors: result.colors }
        : null;
    setInferenceTime(inferenceTime);
    return result;
  };

  const stopLiveDetection = () => {
    liveDetection.current = false;
    updateCubePreview({ isLiveDetecting: false, liveColors: null });
  };

  const runLiveDetection = async () => {
    if (liveDetection.current) {
      stopLiveDetection();
      return;
    }
    liveDetection.current = true;
    latestDetection.current = null;
    updateCubePreview({ isLiveDetecting: true, liveColors: null });
    while (liveDetection.current) {
      const startTime = Date.now();
      const ctx = capture();
      if (!ctx) {
        stopLiveDetection();
        return;
      }
      const result = await runModel(ctx);
      if (!liveDetection.current) break;
      updateCubePreview({
        liveColors:
          result && Array.isArray(result.colors) && result.colors.length > 0
            ? result.colors
            : null,
      });
      setTotalTime(Date.now() - startTime);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve())
      );
    }
    updateCubePreview({ isLiveDetecting: false, liveColors: null });
  };

  const processImage = async () => {
    const ctx = capture();
    if (!ctx) return null;

    // create a copy of the canvas
    const boxCtx = document
      .createElement('canvas')
      .getContext('2d') as CanvasRenderingContext2D;
    boxCtx.canvas.width = ctx.canvas.width;
    boxCtx.canvas.height = ctx.canvas.height;
    boxCtx.drawImage(ctx.canvas, 0, 0);

    const result = await runModel(boxCtx);
    ctx.drawImage(boxCtx.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);

    const colors =
      result && Array.isArray(result.colors) && result.colors.length === 9
        ? result.colors
        : null;

    // Store the detected colors from this capture so face buttons and
    // keyboard shortcuts can store this exact detection later.
    setLastCaptureColors(colors);

    return colors ? { colors } : null;
  };

  const reset = async () => {
    const context = videoCanvasRef.current?.getContext('2d');
    if (context) {
      context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    }
    liveDetection.current = false;
    latestDetection.current = null;
    setLastCaptureColors(null);
    setScanStatus('');
    updateCubePreview({ isLiveDetecting: false, liveColors: null });
    props.onClearScans?.();
  };

  const hasValidColors = (colors: unknown): colors is string[] =>
    Array.isArray(colors) &&
    colors.length === 9 &&
    colors.every((c) => typeof c === 'string' && c.length > 0 && c !== 'unknown');

  const storeFace = (face: Face) => {
    props.setCurrentFace?.(face);

    // While live detection is running, use its latest frame. Otherwise use
    // the colors from the last captured photo.
    const colors = liveDetection.current
      ? latestDetection.current?.colors ?? null
      : lastCaptureColors;

    if (!hasValidColors(colors)) {
      if (liveDetection.current) {
        setScanStatus(
          `Could not recognize all 9 stickers for face ${face}. Hold the cube steady and try again.`
        );
      } else if (!lastCaptureColors) {
        setScanStatus(
          `Capture a photo first (or start Live Detection), then press ${face} or click the ${face} button.`
        );
      } else {
        setScanStatus(
          `The last capture did not recognize all 9 sticker colors. Capture another photo and try again.`
        );
      }
      return;
    }

    props.onFaceScanned?.(face, colors);
    setScanStatus(`Stored face ${face}: ${colors.join(', ')}`);
  };

  useEffect(() => {
    storeFaceRef.current = storeFace;
  });

  // Allow storing the last capture using the U/R/F/D/L/B keys.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const face = KEY_TO_FACE[event.key.toLowerCase()];
      if (!face) return;

      event.preventDefault();
      storeFaceRef.current(face);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [SSR, setSSR] = useState<boolean>(true);

  const setWebcamCanvasOverlaySize = () => {
    const element = webcamRef.current!.video!;
    if (!element) return;
    const w = element.offsetWidth;
    const h = element.offsetHeight;
    const cv = videoCanvasRef.current;
    if (!cv) return;
    cv.width = w;
    cv.height = h;
  };

  // close camera when browser tab is minimized
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLiveDetection();
      }
      // set SSR to true to prevent webcam from loading when tab is not active
      setSSR(document.hidden);
    };
    setSSR(document.hidden);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  if (SSR) {
    return <div>Loading...</div>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 w-full gap-6 items-start">
      <div className='flex flex-col'>
        <div
          id="webcam-container"
          className="flex items-center justify-center webcam-container relative overflow-hidden rounded-2xl"
        >
        <Webcam
          mirrored={facingMode === 'user'}
          audio={false}
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          imageSmoothing={true}
          videoConstraints={{
            facingMode: facingMode,
            // width: props.width,
            // height: props.height,
          }}
          onLoadedMetadata={() => {
            setWebcamCanvasOverlaySize();
            originalSize.current = [
              webcamRef.current!.video!.offsetWidth,
              webcamRef.current!.video!.offsetHeight,
            ] as number[];
          }}
          forceScreenshotSourceSize={true}
        />

        <canvas
          id="cv1"
          ref={videoCanvasRef}
          style={{
            position: 'absolute',
            zIndex: 10,
            backgroundColor: 'rgba(0,0,0,0)',
          }}
        ></canvas>
      </div>

      <div className="flex flex-col items-center justify-center w-full mt-4 p-4">
        <div className="flex flex-row flex-wrap items-center justify-center gap-1">
          <div className="flex items-center justify-center gap-1">
            <button
              onClick={async () => {
                stopLiveDetection();
                const startTime = Date.now();
                await processImage();
                setTotalTime(Date.now() - startTime);
              }}
              className="py-3 px-6 text-sm border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-500 hover:bg-gray-200"
            >
              Capture Photo
            </button>
            <button
              onClick={() => {
                runLiveDetection();
              }}
              className="py-3 px-6 text-sm border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-500 hover:bg-gray-200"
            >
              Live Detection
            </button>
          </div>
          <div className="flex items-center justify-center gap-1">
            <button
              onClick={() => {
                reset();
                setFacingMode(facingMode === 'user' ? 'environment' : 'user');
              }}
              className="py-3 px-6 text-sm border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-500 hover:bg-gray-200"
            >
              Switch Camera
            </button>

            <button
              onClick={reset}
              className="py-3 px-6 text-sm border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-500 hover:bg-gray-200"
            >
              Reset
            </button>
          </div>

          <div className="flex items-center justify-between w-3/4 p-5">
            <div>Model: {props.modelName}</div>
            <div>{'FPS: ' + (1000 / totalTime).toFixed(2)}</div>
          </div>
        </div> 
      </div>
      </div>
      {/* RIGHT COLUMN */}
      <div className="flex flex-col p-5 w-full">
        <p className="text-xs text-gray-600 mb-2">
          Click Capture Photo or Live Detection.
        </p>
        <p className="text-xs text-gray-600 mb-2">
          Click face buttom or keyboard with face letter to store it.
        </p>
          {' '}U = white, R = red, F = green, D = yellow, L = orange, B = blue.
        
        <div className="mt-2 flex flex-col gap-5 items-start">
          {(['U','R','F','D','L','B'] as const).map((f) => (
            <div key={f} className="flex items-center gap-2 w-full">
            <button
              onClick={() => storeFace(f)}

              className={
                "py-3 px-6 text-sm border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-500 hover:bg-gray-200 " +
                (props.currentFace === f ? 'bg-blue-200' : '')
              }
            >
              {f}
            </button>

            <div className="text-sm text-gray-800">
              {props.scannedFaces && props.scannedFaces[f] && props.scannedFaces[f].length ? (
                <span>{props.scannedFaces[f].join(', ')}</span>
              ) : (
                <span className="text-gray-400">empty</span>
              )}
            </div>
            </div>
          ))}
        </div>
        {scanStatus && (
          <div className="mt-4 text-xs text-gray-600">{scanStatus}</div>
        )}
        <div className="mt-6 flex flex-col gap-6 items-center text-sm text-gray-900">
          <button
              onClick={props.onSolve}
              disabled={props.isSolving}
              className="py-3 px-6 text-sm border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-500 hover:bg-gray-200 disabled:opacity-50">
            {props.isSolving ? 'Solving...' : 'Solve!'}
          </button>
        </div>
        <div className="mt-6 flex flex-col gap-3 items-start text-sm text-gray-900 w-full">
          <span className="w-full whitespace-pre-wrap break-all">
            Kociemba String: {props.kociembaString || ''}
          </span>
          <span className="w-full whitespace-pre-wrap wrap-break-words">
            Steps To Follow: {props.solution || ''}
          </span>
          {props.solveError && (
            <span className="w-full text-red-600 wrap-break-words">
              {props.solveError}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default ObjectDetectionCamera;