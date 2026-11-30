import type { BoundingBox, VisibleIssuePayload } from '../types/roomSense';
import type {
  BedConditionSignals,
  ImageTelemetry,
  RawDetection,
  SurfaceAnomalyRegion,
  SurfaceCleanlinessSignals,
} from './types';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function pointInsideBox(nx: number, ny: number, b: BoundingBox): boolean {
  return nx >= b.xmin && nx <= b.xmax && ny >= b.ymin && ny <= b.ymax;
}

/**
 * Pure Computer Vision telemetry (no LLM):
 * Measures luminance histogram, contrast spread, highlight/shadow clipping, and Laplacian sharpness.
 */
export function analyzeImageTelemetry(imageData: ImageData): ImageTelemetry {
  const { width, height, data } = imageData;
  const totalPixels = Math.max(1, width * height);

  let sumLuma = 0;
  let sumLumaSq = 0;
  let clippedCount = 0;

  const lumaGrid = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumaGrid[i] = y;
    sumLuma += y;
    sumLumaSq += y * y;
    if (y < 14 || y > 245) {
      clippedCount += 1;
    }
  }

  const meanLuma = sumLuma / totalPixels;
  const variance = Math.max(0, sumLumaSq / totalPixels - meanLuma * meanLuma);
  const contrastStd = Math.sqrt(variance);
  const clippingRatio = clippedCount / totalPixels;

  // Discrete 3x3 Laplacian variance on a strided subsample for fast mobile execution
  const step = Math.max(1, Math.floor(Math.min(width, height) / 180));
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;

  for (let y = 1; y < height - 1; y += step) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x += step) {
      const idx = rowOff + x;
      const lap =
        lumaGrid[idx - width] +
        lumaGrid[idx + width] +
        lumaGrid[idx - 1] +
        lumaGrid[idx + 1] -
        4 * lumaGrid[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount += 1;
    }
  }

  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const laplacianSharpness = lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;
  const estimatedBlur = laplacianSharpness < 65;

  let lightingAndClarity: 'good' | 'moderate' | 'low' = 'good';
  if (meanLuma < 62 || laplacianSharpness < 45 || (contrastStd < 26 && clippingRatio > 0.35)) {
    lightingAndClarity = 'low';
  } else if (meanLuma < 95 || laplacianSharpness < 110 || clippingRatio > 0.22) {
    lightingAndClarity = 'moderate';
  }

  return {
    width,
    height,
    meanLuma: Number(meanLuma.toFixed(1)),
    contrastStd: Number(contrastStd.toFixed(1)),
    clippingRatio: Number(clippingRatio.toFixed(3)),
    laplacianSharpness: Number(laplacianSharpness.toFixed(1)),
    lightingAndClarity,
    estimatedBlur,
  };
}

/**
 * Specialized CV analyzer for visible floor/desk surface disorder, clutter patches,
 * and anomalous stain/spill variance outside furniture silhouettes.
 */
export function analyzeSurfaceCleanliness(
  imageData: ImageData,
  detections: RawDetection[]
): { signals: SurfaceCleanlinessSignals; visibleIssues: VisibleIssuePayload[] } {
  const { width, height, data } = imageData;
  const gridCols = 16;
  const gridRows = 16;
  const cellW = Math.max(1, Math.floor(width / gridCols));
  const cellH = Math.max(1, Math.floor(height / gridRows));

  const largeFurniture = detections.filter((d) =>
    ['bed', 'chair', 'couch', 'dining table', 'desk', 'person'].includes(d.label.toLowerCase())
  );
  const deskBoxes = detections.filter((d) =>
    ['dining table', 'desk'].includes(d.label.toLowerCase())
  );
  const smallFloorClutter = detections.filter((d) => {
    const centerY = (d.bbox.ymin + d.bbox.ymax) / 2;
    const isSmallOrBelonging =
      d.category === 'personal_belongings' ||
      d.category === 'clothing' ||
      d.category === 'waste_cleaning' ||
      ['backpack', 'handbag', 'suitcase', 'bottle', 'cup', 'book'].includes(d.label.toLowerCase());
    return isSmallOrBelonging && centerY > 640;
  });

  const deskClutterItems = detections.filter((d) => {
    const cx = (d.bbox.xmin + d.bbox.xmax) / 2;
    const cy = (d.bbox.ymin + d.bbox.ymax) / 2;
    const isDeskSurfaceItem = ['cup', 'bottle', 'bowl', 'book', 'cell phone'].includes(
      d.label.toLowerCase()
    );
    return isDeskSurfaceItem && deskBoxes.some((desk) => pointInsideBox(cx, cy, desk.bbox));
  });

  const patchVariances: number[] = [];
  const anomalyRegions: SurfaceAnomalyRegion[] = [];

  // Examine lower-half floor & exposed surface cells not occluded by large furniture
  for (let r = 8; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const nx = ((c + 0.5) / gridCols) * 1000;
      const ny = ((r + 0.5) / gridRows) * 1000;

      const insideFurniture = largeFurniture.some((f) => pointInsideBox(nx, ny, f.bbox));
      if (insideFurniture) continue;

      const startX = c * cellW;
      const startY = r * cellH;
      let sumY = 0;
      let sumYSq = 0;
      let sumSat = 0;
      let n = 0;

      for (let py = startY; py < Math.min(height, startY + cellH); py += 2) {
        for (let px = startX; px < Math.min(width, startX + cellW); px += 2) {
          const i = (py * width + px) * 4;
          const R = data[i];
          const G = data[i + 1];
          const B = data[i + 2];
          const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
          const maxC = Math.max(R, G, B);
          const minC = Math.min(R, G, B);
          const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
          sumY += Y;
          sumYSq += Y * Y;
          sumSat += sat;
          n += 1;
        }
      }

      if (n === 0) continue;
      const meanY = sumY / n;
      const stdY = Math.sqrt(Math.max(0, sumYSq / n - meanY * meanY));
      const meanSat = sumSat / n;
      const patchScore = stdY * (1 + meanSat * 0.45);
      patchVariances.push(patchScore);

      // Flag high-texture floor clutter/stain anomalies only when markedly above baseline floor texture
      if (patchScore > 46 && anomalyRegions.length < 4) {
        const bbox: BoundingBox = {
          ymin: Math.round((r / gridRows) * 1000),
          xmin: Math.round((c / gridCols) * 1000),
          ymax: Math.min(1000, Math.round(((r + 1) / gridRows) * 1000)),
          xmax: Math.min(1000, Math.round(((c + 1) / gridCols) * 1000)),
        };
        const severity: 'low' | 'medium' | 'high' =
          patchScore > 68 ? 'high' : patchScore > 55 ? 'medium' : 'low';

        anomalyRegions.push({
          zoneName: r >= 12 ? 'Lower floor foreground' : 'Mid-floor walkway',
          bbox,
          varianceScore: Number(patchScore.toFixed(1)),
          severity,
          description:
            severity === 'high'
              ? 'High pixel texture contrast on open floor (possible scattered items, cables, or stain patch).'
              : 'Elevated visual irregularity on visible floor surface.',
        });
      }
    }
  }

  const surfacePatchVariance =
    patchVariances.length > 0
      ? Number((patchVariances.reduce((a, b) => a + b, 0) / patchVariances.length).toFixed(1))
      : 18;

  const floorZoneClutterRatio = clamp(
    Number(((smallFloorClutter.length * 0.22) + (anomalyRegions.length * 0.14)).toFixed(2)),
    0,
    1
  );
  const deskZoneClutterRatio = clamp(
    Number((deskClutterItems.length * 0.2).toFixed(2)),
    0,
    1
  );

  const visibleIssues: VisibleIssuePayload[] = [];
  for (const reg of anomalyRegions.slice(0, 2)) {
    visibleIssues.push({
      issue: reg.description,
      location: reg.zoneName,
      severity: reg.severity,
      confidence: reg.severity === 'high' ? 0.72 : 0.61,
      recommendedAction: 'Inspect this floor zone, clear loose items, and spot-wipe any marks or dust.',
    });
  }

  const trashOrDrinkDetections = detections.filter((d) =>
    ['bottle', 'cup', 'wine glass', 'bowl'].includes(d.label.toLowerCase())
  );
  if (trashOrDrinkDetections.length >= 2) {
    visibleIssues.push({
      issue: `${trashOrDrinkDetections.length} open drinkware/container items detected across surfaces`,
      location: 'Tabletop / room surfaces',
      severity: trashOrDrinkDetections.length >= 3 ? 'medium' : 'low',
      confidence: 0.78,
      recommendedAction: 'Clear empty cups/bottles to the kitchen or recycling bin and wipe underneath.',
    });
  }

  return {
    signals: {
      floorZoneClutterRatio,
      deskZoneClutterRatio,
      surfacePatchVariance,
      anomalyRegions,
    },
    visibleIssues,
  };
}

/**
 * Specialized CV analyzer for bed arrangement:
 * Crops inside the highest-confidence detected `bed` bounding box and measures
 * Sobel edge density and high-frequency fold entropy to distinguish smooth/made linen
 * from rumpled/unmade bedding. Never triggers if no bed is detected.
 */
export function analyzeBedCondition(
  imageData: ImageData,
  detections: RawDetection[]
): BedConditionSignals {
  const bedDet = [...detections]
    .filter((d) => d.label.toLowerCase() === 'bed')
    .sort((a, b) => b.confidence - a.confidence)[0];

  if (!bedDet) {
    return {
      bedDetected: false,
      edgeEntropy: 0,
      textureChaos: 0,
      state: 'not_visible',
      confidence: 0,
      reason: 'No bed clearly visible in this frame.',
    };
  }

  const { width, height, data } = imageData;
  const x0 = clamp(Math.floor((bedDet.bbox.xmin / 1000) * width), 1, width - 2);
  const y0 = clamp(Math.floor((bedDet.bbox.ymin / 1000) * height), 1, height - 2);
  const x1 = clamp(Math.ceil((bedDet.bbox.xmax / 1000) * width), x0 + 4, width - 1);
  const y1 = clamp(Math.ceil((bedDet.bbox.ymax / 1000) * height), y0 + 4, height - 1);

  const luma = (px: number, py: number) => {
    const i = (py * width + px) * 4;
    return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  };

  let edgeMagSum = 0;
  let strongEdgeCount = 0;
  let totalSampled = 0;
  const step = Math.max(1, Math.floor(Math.min(x1 - x0, y1 - y0) / 80));

  for (let py = y0 + 1; py < y1 - 1; py += step) {
    for (let px = x0 + 1; px < x1 - 1; px += step) {
      const gx = luma(px + 1, py) - luma(px - 1, py);
      const gy = luma(px, py + 1) - luma(px, py - 1);
      const mag = Math.sqrt(gx * gx + gy * gy);
      edgeMagSum += mag;
      if (mag > 28) strongEdgeCount += 1;
      totalSampled += 1;
    }
  }

  const meanEdge = totalSampled > 0 ? edgeMagSum / totalSampled : 0;
  const strongRatio = totalSampled > 0 ? strongEdgeCount / totalSampled : 0;

  // Check if non-furniture clutter objects overlap on top of the bed (e.g., backpack/clothes)
  const itemsOnBed = detections.filter((d) => {
    if (d.label.toLowerCase() === 'bed') return false;
    const cx = (d.bbox.xmin + d.bbox.xmax) / 2;
    const cy = (d.bbox.ymin + d.bbox.ymax) / 2;
    return pointInsideBox(cx, cy, bedDet.bbox);
  });

  const textureChaos = Number((meanEdge * 0.65 + strongRatio * 100 * 1.4).toFixed(1));
  const edgeEntropy = Number(strongRatio.toFixed(3));

  if (itemsOnBed.length > 0 || textureChaos > 28) {
    return {
      bedDetected: true,
      bedBbox: bedDet.bbox,
      edgeEntropy,
      textureChaos,
      state: 'unmade',
      confidence: clamp(Number((bedDet.confidence * 0.85).toFixed(2)), 0.45, 0.92),
      reason:
        itemsOnBed.length > 0
          ? `Bed surface has ${itemsOnBed.map((o) => o.label).join(', ')} resting on top with folded linen contours.`
          : 'High bedding fold-edge density indicates blankets or pillows could be smoothed out.',
    };
  }

  if (textureChaos > 19) {
    return {
      bedDetected: true,
      bedBbox: bedDet.bbox,
      edgeEntropy,
      textureChaos,
      state: 'partially_rumpled',
      confidence: clamp(Number((bedDet.confidence * 0.8).toFixed(2)), 0.4, 0.88),
      reason: 'Bed looks mostly arranged with light surface creases along the duvet.',
    };
  }

  return {
    bedDetected: true,
    bedBbox: bedDet.bbox,
    edgeEntropy,
    textureChaos,
    state: 'neat',
    confidence: clamp(Number((bedDet.confidence * 0.9).toFixed(2)), 0.5, 0.95),
    reason: 'Bed linen shows uniform low-entropy surface contours consistent with a neatly made bed.',
  };
}
