import { getRegisteredModels } from './modelRegistry';
import type { ModelRegistryEntry, RawDetection } from './types';
import { computeLetterboxTransform, decodeDetectorOutputs } from './yoloPostprocess';

const ORT_VERSION = '1.31.1';
const ORT_CDN_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
const ORT_CDN_ESM_URL = `${ORT_CDN_BASE}ort.min.mjs`;

interface OrtTensor {
  readonly data: Float32Array | Int32Array | Uint8Array | BigInt64Array;
  readonly dims: readonly number[];
}

interface OrtInferenceSession {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
}

interface OrtModule {
  InferenceSession: {
    create(
      uri: string,
      options?: { executionProviders?: string[] }
    ): Promise<OrtInferenceSession>;
  };
  Tensor: new (
    type: 'float32' | 'int64' | 'uint8',
    data: Float32Array | BigInt64Array | Uint8Array,
    dims: readonly number[]
  ) => OrtTensor;
  env: {
    wasm: {
      wasmPaths?: string;
      numThreads?: number;
      proxy?: boolean;
    };
  };
}

let ortModulePromise: Promise<OrtModule> | null = null;

async function getOrtModule(): Promise<OrtModule> {
  if (!ortModulePromise) {
    ortModulePromise = (async () => {
      const mod = (await import(/* @vite-ignore */ ORT_CDN_ESM_URL)) as OrtModule;
      // Load WASM binaries from jsDelivr CDN and keep single-threaded in-thread execution
      // so cross-origin Worker restrictions never block iframe or PWA runtimes.
      mod.env.wasm.wasmPaths = ORT_CDN_BASE;
      mod.env.wasm.numThreads = 1;
      mod.env.wasm.proxy = false;
      return mod;
    })().catch((err) => {
      ortModulePromise = null;
      throw new Error(
        `Failed to load ONNX Runtime Web from CDN (${err instanceof Error ? err.message : String(err)}).`
      );
    });
  }
  return ortModulePromise;
}

export interface LoadedDetectorSession {
  entry: ModelRegistryEntry;
  session: OrtInferenceSession;
  executionProvider: 'webgpu' | 'wasm';
  loadTimeMs: number;
}

const sessionCache = new Map<string, Promise<LoadedDetectorSession>>();

async function hasWebGpuSupport(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
    if (!nav.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

export async function loadDetectorSession(modelId: string): Promise<LoadedDetectorSession> {
  const existing = sessionCache.get(modelId);
  if (existing) return existing;

  const promise = (async () => {
    const entry = getRegisteredModels().find((m) => m.id === modelId);
    if (!entry) {
      throw new Error(`Model "${modelId}" was not found in the RoomSense Model Registry.`);
    }
    if (!entry.browserCompatible || !entry.modelUrl) {
      throw new Error(
        `Model "${entry.displayName}" is not marked browser-compatible for direct client inference.`
      );
    }

    const ort = await getOrtModule();
    const t0 = performance.now();
    const useWebGpu = await hasWebGpuSupport();
    let session: OrtInferenceSession;
    let executionProvider: 'webgpu' | 'wasm' = 'wasm';

    if (useWebGpu) {
      try {
        session = await ort.InferenceSession.create(entry.modelUrl, {
          executionProviders: ['webgpu', 'wasm'],
        });
        executionProvider = 'webgpu';
      } catch {
        session = await ort.InferenceSession.create(entry.modelUrl, {
          executionProviders: ['wasm'],
        });
        executionProvider = 'wasm';
      }
    } else {
      session = await ort.InferenceSession.create(entry.modelUrl, {
        executionProviders: ['wasm'],
      });
    }

    const loadTimeMs = Number((performance.now() - t0).toFixed(1));
    return { entry, session, executionProvider, loadTimeMs };
  })();

  sessionCache.set(modelId, promise);
  promise.catch(() => {
    sessionCache.delete(modelId);
  });
  return promise;
}

/**
 * Converts an HTMLImageElement or HTMLCanvasElement into a letterboxed 640x640 NCHW Float32Array
 * matching exact preprocessing verified against Hugging Face model configs.
 */
export async function prepareCanvasTensorInput(
  source: HTMLImageElement | HTMLCanvasElement,
  inputSize = 640,
  normalization: 'rescale-01' | 'imagenet' = 'rescale-01'
): Promise<{
  tensor: OrtTensor;
  letterbox: ReturnType<typeof computeLetterboxTransform>;
  origImageData: ImageData;
  preprocessingMs: number;
}> {
  const ort = await getOrtModule();
  const t0 = performance.now();
  const srcWidth =
    source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const srcHeight =
    source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

  // 1. Extract reasonably scaled ImageData for fast specialized CV analyzers (max 480px wide)
  const cvScale = Math.min(1, 480 / Math.max(1, srcWidth, srcHeight));
  const cvW = Math.max(64, Math.round(srcWidth * cvScale));
  const cvH = Math.max(64, Math.round(srcHeight * cvScale));
  const cvCanvas = document.createElement('canvas');
  cvCanvas.width = cvW;
  cvCanvas.height = cvH;
  const cvCtx = cvCanvas.getContext('2d');
  if (!cvCtx) throw new Error('Canvas 2D context unavailable.');
  cvCtx.drawImage(source, 0, 0, cvW, cvH);
  const origImageData = cvCtx.getImageData(0, 0, cvW, cvH);

  // 2. Letterboxed input tensor for ONNX detector
  const lb = computeLetterboxTransform(srcWidth, srcHeight, inputSize);
  const canvas = document.createElement('canvas');
  canvas.width = inputSize;
  canvas.height = inputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.fillStyle = 'rgb(114, 114, 114)';
  ctx.fillRect(0, 0, inputSize, inputSize);
  ctx.drawImage(source, lb.padX, lb.padY, lb.resizedWidth, lb.resizedHeight);

  const imgData = ctx.getImageData(0, 0, inputSize, inputSize).data;
  const hw = inputSize * inputSize;
  const nchw = new Float32Array(3 * hw);

  if (normalization === 'imagenet') {
    const mean = [0.485, 0.456, 0.406];
    const std = [0.229, 0.224, 0.225];
    for (let i = 0; i < hw; i++) {
      nchw[i] = (imgData[i * 4] / 255 - mean[0]) / std[0];
      nchw[hw + i] = (imgData[i * 4 + 1] / 255 - mean[1]) / std[1];
      nchw[2 * hw + i] = (imgData[i * 4 + 2] / 255 - mean[2]) / std[2];
    }
  } else {
    for (let i = 0; i < hw; i++) {
      nchw[i] = imgData[i * 4] / 255;
      nchw[hw + i] = imgData[i * 4 + 1] / 255;
      nchw[2 * hw + i] = imgData[i * 4 + 2] / 255;
    }
  }

  return {
    tensor: new ort.Tensor('float32', nchw, [1, 3, inputSize, inputSize]),
    letterbox: lb,
    origImageData,
    preprocessingMs: Number((performance.now() - t0).toFixed(1)),
  };
}

export async function detectWithBrowserOnnx(params: {
  source: HTMLImageElement | HTMLCanvasElement;
  modelId: string;
  confidenceOverride?: number;
  nmsIoUOverride?: number;
}): Promise<{
  detections: RawDetection[];
  origImageData: ImageData;
  executionProvider: 'webgpu' | 'wasm';
  loadTimeMs: number;
  preprocessingMs: number;
  inferenceLatencyMs: number;
}> {
  const loaded = await loadDetectorSession(params.modelId);
  const { entry, session, executionProvider, loadTimeMs } = loaded;

  const prep = await prepareCanvasTensorInput(
    params.source,
    entry.inputSize,
    entry.normalization
  );

  const t0 = performance.now();
  const inputName = session.inputNames.includes(entry.inputName)
    ? entry.inputName
    : session.inputNames[0];
  const outputs = await session.run({ [inputName]: prep.tensor });
  const inferenceLatencyMs = Number((performance.now() - t0).toFixed(1));

  const mappedOutputs: Record<string, { data: Float32Array; dims: readonly number[] }> = {};
  for (const [k, v] of Object.entries(outputs)) {
    mappedOutputs[k] = {
      data: v.data as Float32Array,
      dims: v.dims,
    };
  }

  const detections = decodeDetectorOutputs({
    headType: entry.headType,
    outputs: mappedOutputs,
    labels: entry.labels,
    modelId: entry.id,
    letterbox: prep.letterbox,
    confidenceThreshold: params.confidenceOverride ?? entry.defaultConfidence,
    nmsIoUThreshold: params.nmsIoUOverride ?? entry.defaultNmsIoU,
  });

  return {
    detections,
    origImageData: prep.origImageData,
    executionProvider,
    loadTimeMs,
    preprocessingMs: prep.preprocessingMs,
    inferenceLatencyMs,
  };
}
