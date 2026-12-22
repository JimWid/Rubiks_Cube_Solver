"use client"

import Webcam from 'react-webcam';
import { useRef, useState, useEffect} from 'react';
import { LoadModel } from './runModel';
import { InferenceSession, Tensor } from 'onnxruntime-web';
import CubePreview from './CubePreview';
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

  const [scanStatus, setScanStatus] = useState<string>('');
  const [previewHeight, setPreviewHeight] = useState<number>(300);
  const webcamRef = useRef<Webcam>(null);
  const webcamContainerRef = useRef<HTMLDivElement>(null);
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

  const drawVideoFrame = (
    context: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    canvasWidth: number,
    canvasHeight: number
  ) => {
    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;
    if (!videoWidth || !videoHeight) return;

    // Match the CSS object-cover crop so canvas overlays stay aligned.
    const canvasAspect = canvasWidth / canvasHeight;
    const videoAspect = videoWidth / videoHeight;
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = videoWidth;
    let sourceHeight = videoHeight;

    if (videoAspect > canvasAspect) {
      sourceWidth = videoHeight * canvasAspect;
      sourceX = (videoWidth - sourceWidth) / 2;
    } else if (videoAspect < canvasAspect) {
      sourceHeight = videoWidth / canvasAspect;
      sourceY = (videoHeight - sourceHeight) / 2;
    }

    context.drawImage(
      video,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      canvasWidth,
      canvasHeight
    );
  };

  const capture = () => {
    const canvas = videoCanvasRef.current!;
    const context = canvas.getContext('2d', {
      willReadFrequently: true,
    })!;

    if (facingMode === 'user') {
      context.setTransform(-1, 0, 0, 1, canvas.width, 0);
    }

    const video = webcamRef.current?.video;
    if (video) {
      drawVideoFrame(context, video, canvas.width, canvas.height);
    }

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
    const element = webcamRef.current?.video;
    if (!element) return;
    const w = element.offsetWidth;
    const h = element.offsetHeight;
    const cv = videoCanvasRef.current;
    if (!cv || w <= 0 || h <= 0) return;
    cv.width = w;
    cv.height = h;
  };

  useEffect(() => {
    window.addEventListener('resize', setWebcamCanvasOverlaySize);
    return () =>
      window.removeEventListener('resize', setWebcamCanvasOverlaySize);
  }, []);

  // Keep the cube preview the exact same size as the video + buttons panel.
  useEffect(() => {
    if (SSR) return;
    const element = webcamContainerRef.current;
    if (!element) return;

    const updatePreviewHeight = () => {
      const height = element.getBoundingClientRect().height;
      if (height > 0) setPreviewHeight(Math.round(height));
    };

    updatePreviewHeight();
    const observer = new ResizeObserver(updatePreviewHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, [SSR]);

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
    <div className="w-full">
      <div className="grid grid-cols-1 md:grid-cols-2 w-full gap-6 items-start">
      <div ref={webcamContainerRef} className="flex w-full flex-col">
        <div
          id="webcam-container"
          className="webcam-container relative flex w-full items-center justify-center overflow-hidden rounded-2xl"
        >
        <Webcam
          mirrored={facingMode === 'user'}
          audio={false}
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          imageSmoothing={true}
          className="h-auto w-full rounded-2xl"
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
          className="absolute inset-0 h-full w-full rounded-2xl"
          style={{
            zIndex: 10,
            backgroundColor: 'rgba(0,0,0,0)',
          }}
        ></canvas>
      </div>

      <div className="flex flex-col items-center justify-center w-full mt-4 p-4">
        <div className="flex flex-row flex-wrap items-center justify-center gap-1">
          <button
            onClick={async () => {
              stopLiveDetection();
              await processImage();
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

          <button
            onClick={props.onSolve}
            disabled={props.isSolving || !props.onSolve}
            className="py-3 px-6 text-sm border border-gray-300 rounded-lg shadow-xs bg-white font-semibold text-gray-900 transition-all duration-500 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.isSolving ? 'Solving...' : 'Solve Cube'}
          </button>
        </div>

        {props.solveError && (
          <p className="mt-2 max-w-md break-words text-center text-xs text-red-600">
            {props.solveError}
          </p>
        )}
      </div>
      </div>
      {/* RIGHT COLUMN */}
      <div className="flex flex-col w-full">
        <CubePreview scanStatus={scanStatus} previewHeight={previewHeight} />
      </div>
      </div>
    </div>
  );
};

export default ObjectDetectionCamera;