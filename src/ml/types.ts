import type { BoundingBox, ObjectCategory } from '../types/roomSense';

export type ModelHeadType =
  | 'yolo-e2e-logits'
  | 'yolo-transposed-nms'
  | 'detr-logits-boxes'
  | 'yolo-world-open-vocab';

export type ModelLicenseTag = 'Apache-2.0' | 'AGPL-3.0' | 'GPL-3.0';

export type ModelRuntimeTarget =
  | 'browser-onnx'
  | 'server-onnx'
  | 'external-export-required';

export interface ModelRegistryEntry {
  id: string;
  displayName: string;
  family: 'yolo26' | 'yolo12' | 'yolov13' | 'yoloe' | 'yolo-world' | 'dfine' | 'custom';
  version: string;
  runtimeTarget: ModelRuntimeTarget;
  browserCompatible: boolean;
  modelUrl: string;
  sizeMb: number;
  license: ModelLicenseTag;
  commercialNote: string;
  headType: ModelHeadType;
  inputName: string;
  inputSize: number;
  normalization: 'rescale-01' | 'imagenet';
  letterbox: boolean;
  defaultConfidence: number;
  defaultNmsIoU: number;
  labels: string[];
  isCustomTrained: boolean;
  trainingDatasetNote: string;
  outputSchemaNote: string;
}

export interface RawDetection {
  label: string;
  classId: number;
  category: ObjectCategory;
  bbox: BoundingBox;
  confidence: number;
  sourceModelId: string;
}

export interface ImageTelemetry {
  width: number;
  height: number;
  meanLuma: number;
  contrastStd: number;
  clippingRatio: number;
  laplacianSharpness: number;
  lightingAndClarity: 'good' | 'moderate' | 'low';
  estimatedBlur: boolean;
}

export interface SurfaceAnomalyRegion {
  zoneName: string;
  bbox: BoundingBox;
  varianceScore: number;
  severity: 'low' | 'medium' | 'high';
  description: string;
}

export interface SurfaceCleanlinessSignals {
  floorZoneClutterRatio: number;
  deskZoneClutterRatio: number;
  surfacePatchVariance: number;
  anomalyRegions: SurfaceAnomalyRegion[];
}

export interface BedConditionSignals {
  bedDetected: boolean;
  bedBbox?: BoundingBox;
  edgeEntropy: number;
  textureChaos: number;
  state: 'neat' | 'partially_rumpled' | 'unmade' | 'not_visible';
  confidence: number;
  reason: string;
}

export type InferencePrivacyMode = 'hybrid' | 'local-only';

export interface AnalysisProvenance {
  engineMode: 'local-edge' | 'hybrid-edge-gemini';
  primaryDetectorId: string;
  primaryDetectorName: string;
  primaryDetectorLicense: ModelLicenseTag;
  executionProvider: 'webgpu' | 'wasm' | 'node-cpu' | 'fallback';
  geminiUsed: boolean;
  geminiSkippedReason?: string;
  quotaCooldownUntil?: number | null;
  inferenceLatencyMs: number;
  cvAnalysisMs: number;
  cloudReasoningMs?: number;
}

export interface GroundTruthBox {
  id: string;
  label: string;
  category: ObjectCategory;
  bbox: BoundingBox;
  isCustomRoomClass: boolean;
}

export interface IndependentGroundTruthSample {
  id: string;
  title: string;
  imageUrl: string;
  roomType: 'bedroom' | 'study_room' | 'living_room' | 'workspace';
  lighting: 'good' | 'moderate' | 'low';
  cameraAngle: 'wide' | 'desk_closeup' | 'eye_level';
  boxes: GroundTruthBox[];
  notes: string;
}

export interface StratifiedMetricBucket {
  sampleCount: number;
  precision: number;
  recall: number;
  map50: number;
  tp: number;
  fp: number;
  fn: number;
}

export interface ModelBenchmarkMetrics {
  modelId: string;
  displayName: string;
  license: ModelLicenseTag;
  sizeMb: number;
  runtime: string;
  feasible: boolean;
  feasibilityNote: string;
  resolution: number;
  confidenceThreshold: number;
  iouThreshold: number;
  precision: number;
  recall: number;
  f1: number;
  map50: number;
  cocoClassRecall: number;
  customRoomClassRecall: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  coldLoadMs: number;
  meanLatencyMs: number;
  p95LatencyMs: number;
  peakHeapMb: number;
  byLighting: Record<string, StratifiedMetricBucket>;
  byAngle: Record<string, StratifiedMetricBucket>;
  measuredAt: string;
}

export interface BenchmarkReportDocument {
  generatedAt: string;
  hardwareProfile: string;
  datasetSummary: {
    sampleCount: number;
    totalGroundTruthBoxes: number;
    cocoAlignedBoxes: number;
    customRoomBoxes: number;
  };
  evaluationSettings: {
    resolution: number;
    confidenceThreshold: number;
    nmsIoUThreshold: number;
    matchIoUThreshold: number;
    warmupRunsPerModel: number;
    timedRunsPerImage: number;
  };
  results: ModelBenchmarkMetrics[];
  recommendedModelId: string;
  recommendationRationale: string;
}
