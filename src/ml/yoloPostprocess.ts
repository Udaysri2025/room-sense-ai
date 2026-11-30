import type { BoundingBox } from '../types/roomSense';
import { mapLabelToRoomCategory } from './cocoLabels';
import type { ModelHeadType, RawDetection } from './types';

export interface LetterboxTransform {
  inputSize: number;
  srcWidth: number;
  srcHeight: number;
  scale: number;
  padX: number;
  padY: number;
  resizedWidth: number;
  resizedHeight: number;
}

export function computeLetterboxTransform(
  srcWidth: number,
  srcHeight: number,
  inputSize = 640
): LetterboxTransform {
  const scale = Math.min(inputSize / Math.max(1, srcWidth), inputSize / Math.max(1, srcHeight));
  const resizedWidth = Math.max(1, Math.round(srcWidth * scale));
  const resizedHeight = Math.max(1, Math.round(srcHeight * scale));
  const padX = Math.floor((inputSize - resizedWidth) / 2);
  const padY = Math.floor((inputSize - resizedHeight) / 2);
  return {
    inputSize,
    srcWidth,
    srcHeight,
    scale,
    padX,
    padY,
    resizedWidth,
    resizedHeight,
  };
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

/**
 * Converts a [x1, y1, x2, y2] box in 0..inputSize space back into original image [0..1000] BoundingBox.
 */
function inputPixelsToNormalized1000(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  lb: LetterboxTransform
): BoundingBox | null {
  const origX1 = (x1 - lb.padX) / lb.scale;
  const origY1 = (y1 - lb.padY) / lb.scale;
  const origX2 = (x2 - lb.padX) / lb.scale;
  const origY2 = (y2 - lb.padY) / lb.scale;

  const xmin = clamp(Math.round((origX1 / lb.srcWidth) * 1000), 0, 998);
  const ymin = clamp(Math.round((origY1 / lb.srcHeight) * 1000), 0, 998);
  const xmax = clamp(Math.round((origX2 / lb.srcWidth) * 1000), xmin + 2, 1000);
  const ymax = clamp(Math.round((origY2 / lb.srcHeight) * 1000), ymin + 2, 1000);

  if (xmax - xmin < 8 || ymax - ymin < 8) return null;
  return { ymin, xmin, ymax, xmax };
}

export function computeIoU(a: BoundingBox, b: BoundingBox): number {
  const interX1 = Math.max(a.xmin, b.xmin);
  const interY1 = Math.max(a.ymin, b.ymin);
  const interX2 = Math.min(a.xmax, b.xmax);
  const interY2 = Math.min(a.ymax, b.ymax);
  const interW = Math.max(0, interX2 - interX1);
  const interH = Math.max(0, interY2 - interY1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;
  const areaA = Math.max(1, (a.xmax - a.xmin) * (a.ymax - a.ymin));
  const areaB = Math.max(1, (b.xmax - b.xmin) * (b.ymax - b.ymin));
  return interArea / (areaA + areaB - interArea);
}

export function applyClassAwareNms(
  detections: RawDetection[],
  iouThreshold: number,
  maxDetections = 60
): RawDetection[] {
  const sorted = [...detections].sort((a, b) => b.confidence - a.confidence);
  const kept: RawDetection[] = [];

  for (const cand of sorted) {
    let suppressed = false;
    for (const prev of kept) {
      if (prev.classId === cand.classId && computeIoU(prev.bbox, cand.bbox) > iouThreshold) {
        suppressed = true;
        break;
      }
    }
    if (!suppressed) {
      kept.push(cand);
      if (kept.length >= maxDetections) break;
    }
  }
  return kept;
}

export interface DecodeOutputParams {
  headType: ModelHeadType;
  outputs: Record<string, { data: Float32Array | number[]; dims: readonly number[] }>;
  labels: string[];
  modelId: string;
  letterbox: LetterboxTransform;
  confidenceThreshold: number;
  nmsIoUThreshold: number;
}

/**
 * Decodes onnxruntime tensor outputs across all supported detector heads:
 *  - yolo-e2e-logits: logits [1, Q, C] + pred_boxes [1, Q, 4] (cx, cy, w, h in [0..1])
 *  - detr-logits-boxes: logits [1, Q, C] + pred_boxes [1, Q, 4] (cx, cy, w, h in [0..1])
 *  - yolo-transposed-nms: output0 [1, 4+C, N] (cx, cy, w, h in 0..inputSize + class probs/logits)
 *  - yolo-world-open-vocab: output0 [1, 4+C, N] (cx, cy, w, h in 0..inputSize + class probs)
 */
export function decodeDetectorOutputs(params: DecodeOutputParams): RawDetection[] {
  const { headType, outputs, labels, modelId, letterbox, confidenceThreshold, nmsIoUThreshold } = params;

  if (headType === 'yolo-e2e-logits' || headType === 'detr-logits-boxes') {
    const logitsTensor = outputs.logits ?? Object.values(outputs)[0];
    const boxesTensor = outputs.pred_boxes ?? Object.values(outputs)[1];
    if (!logitsTensor || !boxesTensor) {
      throw new Error(`Model ${modelId} did not return expected logits and pred_boxes outputs.`);
    }

    const logits = logitsTensor.data;
    const boxes = boxesTensor.data;
    const numQueries = logitsTensor.dims[1] ?? 300;
    const numClasses = logitsTensor.dims[2] ?? labels.length;

    // Detect if scores are already probabilities [0..1] vs raw logits
    let hasNegativeOrGtOne = false;
    for (let i = 0; i < Math.min(logits.length, 400); i++) {
      if (logits[i] < 0 || logits[i] > 1) {
        hasNegativeOrGtOne = true;
        break;
      }
    }

    const raw: RawDetection[] = [];
    for (let q = 0; q < numQueries; q++) {
      let bestClass = 0;
      let bestVal = -Infinity;
      const offset = q * numClasses;
      for (let c = 0; c < numClasses; c++) {
        const val = logits[offset + c];
        if (val > bestVal) {
          bestVal = val;
          bestClass = c;
        }
      }
      const prob = hasNegativeOrGtOne ? sigmoid(bestVal) : bestVal;
      if (prob < confidenceThreshold) continue;

      const bOff = q * 4;
      const cx = boxes[bOff] * letterbox.inputSize;
      const cy = boxes[bOff + 1] * letterbox.inputSize;
      const w = boxes[bOff + 2] * letterbox.inputSize;
      const h = boxes[bOff + 3] * letterbox.inputSize;
      const bbox = inputPixelsToNormalized1000(
        cx - w / 2,
        cy - h / 2,
        cx + w / 2,
        cy + h / 2,
        letterbox
      );
      if (!bbox) continue;

      const label = labels[bestClass] ?? `object_${bestClass}`;
      raw.push({
        label,
        classId: bestClass,
        category: mapLabelToRoomCategory(label),
        bbox,
        confidence: Number(clamp(prob, 0, 1).toFixed(3)),
        sourceModelId: modelId,
      });
    }

    // Apply light class-aware NMS even on query-based models to suppress duplicate query boxes on dense scenes
    return applyClassAwareNms(raw, Math.max(0.55, nmsIoUThreshold), 45);
  }

  // Standard YOLO transposed [1, 4+C, N] (YOLO12n, YOLOv8, YOLO-World)
  const outTensor = outputs.output0 ?? Object.values(outputs)[0];
  if (!outTensor) {
    throw new Error(`Model ${modelId} returned no output tensor.`);
  }
  const data = outTensor.data;
  const dims = outTensor.dims;
  const channels = dims[1] ?? 4 + labels.length;
  const numAnchors = dims[2] ?? 8400;
  const numClasses = Math.min(labels.length, channels - 4);

  // Detect if class channels are probabilities [0..1] or logits
  let needsSigmoid = false;
  for (let a = 0; a < Math.min(numAnchors, 200); a++) {
    const v = data[4 * numAnchors + a];
    if (v < 0 || v > 1.0001) {
      needsSigmoid = true;
      break;
    }
  }

  const raw: RawDetection[] = [];
  for (let a = 0; a < numAnchors; a++) {
    let bestClass = 0;
    let bestScore = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      const val = data[(4 + c) * numAnchors + a];
      if (val > bestScore) {
        bestScore = val;
        bestClass = c;
      }
    }
    const prob = needsSigmoid ? sigmoid(bestScore) : bestScore;
    if (prob < confidenceThreshold) continue;

    let cx = data[a];
    let cy = data[numAnchors + a];
    let w = data[2 * numAnchors + a];
    let h = data[3 * numAnchors + a];

    // If exported normalized [0..1], scale up to inputSize
    if (cx <= 1.2 && cy <= 1.2 && w <= 1.2 && h <= 1.2) {
      cx *= letterbox.inputSize;
      cy *= letterbox.inputSize;
      w *= letterbox.inputSize;
      h *= letterbox.inputSize;
    }

    const bbox = inputPixelsToNormalized1000(
      cx - w / 2,
      cy - h / 2,
      cx + w / 2,
      cy + h / 2,
      letterbox
    );
    if (!bbox) continue;

    const label = labels[bestClass] ?? `object_${bestClass}`;
    raw.push({
      label,
      classId: bestClass,
      category: mapLabelToRoomCategory(label),
      bbox,
      confidence: Number(clamp(prob, 0, 1).toFixed(3)),
      sourceModelId: modelId,
    });
  }

  return applyClassAwareNms(raw, nmsIoUThreshold, 50);
}
