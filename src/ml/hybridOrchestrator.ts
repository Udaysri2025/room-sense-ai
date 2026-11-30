import type {
  AnalyzeRoomResponse,
  Room,
  RoomPreference,
} from '../types/roomSense';
import {
  analyzeBedCondition,
  analyzeImageTelemetry,
  analyzeSurfaceCleanliness,
} from './cvAnalyzers';
import { getActiveModelId, getRegisteredModels } from './modelRegistry';
import { detectWithBrowserOnnx } from './onnxDetectorAdapter';
import { buildLocalAnalysisResult } from './roomMemoryAndScoring';
import type {
  AnalysisProvenance,
  InferencePrivacyMode,
  RawDetection,
} from './types';

export type ScanStage =
  | 'loading_image'
  | 'edge_detection'
  | 'cv_analyzers'
  | 'memory_scoring'
  | 'cloud_reasoning'
  | 'complete';

export interface HybridAnalyzeResult {
  analysis: AnalyzeRoomResponse;
  provenance: AnalysisProvenance;
}

const PRIVACY_MODE_KEY = 'roomsense_inference_privacy_mode_v1';

export function getSavedPrivacyMode(): InferencePrivacyMode {
  try {
    const val = typeof localStorage !== 'undefined' ? localStorage.getItem(PRIVACY_MODE_KEY) : null;
    if (val === 'local-only' || val === 'hybrid') return val;
  } catch {
    // ignore
  }
  return 'hybrid';
}

export function setSavedPrivacyMode(mode: InferencePrivacyMode): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(PRIVACY_MODE_KEY, mode);
  }
}

function loadHtmlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode captured image in browser.'));
    img.src = dataUrl;
  });
}

async function fetchServerHealthStatus(): Promise<{
  aiConfigured: boolean;
  quotaCooldownUntil: number | null;
  openVocabAvailable: boolean;
}> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { aiConfigured: false, quotaCooldownUntil: null, openVocabAvailable: false };
    }
    const json = await res.json();
    return {
      aiConfigured: Boolean(json?.aiConfigured),
      quotaCooldownUntil: typeof json?.quotaCooldownUntil === 'number' ? json.quotaCooldownUntil : null,
      openVocabAvailable: Boolean(json?.openVocabAvailable),
    };
  } catch {
    return { aiConfigured: false, quotaCooldownUntil: null, openVocabAvailable: false };
  }
}

export async function runHybridRoomAnalysis(params: {
  imageDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  room: Room;
  preferences: RoomPreference[];
  aiDetailLevel: 'concise' | 'balanced' | 'detailed';
  privacyMode: InferencePrivacyMode;
  modelIdOverride?: string;
  signal?: AbortSignal;
  onStage?: (stage: ScanStage) => void;
}): Promise<HybridAnalyzeResult> {
  const {
    imageDataUrl,
    mimeType,
    room,
    preferences,
    aiDetailLevel,
    privacyMode,
    modelIdOverride,
    signal,
    onStage,
  } = params;

  onStage?.('loading_image');
  const img = await loadHtmlImage(imageDataUrl);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const activeModelId = modelIdOverride || getActiveModelId('yolo26n-coco-onnx');
  const modelMeta =
    getRegisteredModels().find((m) => m.id === activeModelId) ?? getRegisteredModels()[0];

  onStage?.('edge_detection');
  const edgeRes = await detectWithBrowserOnnx({
    source: img,
    modelId: activeModelId,
  });
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  onStage?.('cv_analyzers');
  const tCv0 = performance.now();
  const telemetry = analyzeImageTelemetry(edgeRes.origImageData);
  const { signals: surfaceSignals, visibleIssues: surfaceIssues } = analyzeSurfaceCleanliness(
    edgeRes.origImageData,
    edgeRes.detections
  );
  const bedSignals = analyzeBedCondition(edgeRes.origImageData, edgeRes.detections);
  const cvAnalysisMs = Number((performance.now() - tCv0).toFixed(1));

  const roomPrefs = preferences
    .filter((p) => p.roomId === room.id)
    .map((p) => ({
      objectName: p.objectName,
      category: p.category,
      preferredLocation: p.preferredLocation,
      clothingStatus: p.clothingStatus,
      temporaryLocation: p.temporaryLocation,
      notes: p.notes,
    }));

  const localProvenance: AnalysisProvenance = {
    engineMode: 'local-edge',
    primaryDetectorId: modelMeta.id,
    primaryDetectorName: modelMeta.displayName,
    primaryDetectorLicense: modelMeta.license,
    executionProvider: edgeRes.executionProvider,
    geminiUsed: false,
    inferenceLatencyMs: edgeRes.inferenceLatencyMs,
    cvAnalysisMs,
  };

  onStage?.('memory_scoring');
  const localAnalysis = buildLocalAnalysisResult({
    roomName: room.name,
    roomType: room.type,
    weights: room.weights,
    preferences: roomPrefs,
    detections: edgeRes.detections,
    telemetry,
    surfaceSignals,
    surfaceIssues,
    bedSignals,
    provenance: localProvenance,
  });

  if (privacyMode === 'local-only') {
    localProvenance.geminiSkippedReason =
      'Analyzed privately on your device with no photo upload.';
    onStage?.('complete');
    return {
      analysis: {
        ...localAnalysis,
        uncertaintyNotes: [
          ...localAnalysis.uncertaintyNotes,
          localProvenance.geminiSkippedReason,
        ],
      },
      provenance: localProvenance,
    };
  }

  // Check cloud readiness & quota circuit-breaker BEFORE sending image over the wire
  const health = await fetchServerHealthStatus();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  if (!health.aiConfigured) {
    localProvenance.geminiSkippedReason =
      'Completed using on-device room analysis.';
    onStage?.('complete');
    return { analysis: localAnalysis, provenance: localProvenance };
  }

  if (health.quotaCooldownUntil && health.quotaCooldownUntil > Date.now()) {
    localProvenance.geminiSkippedReason =
      'Completed using on-device room analysis while cloud insights refresh.';
    localProvenance.quotaCooldownUntil = health.quotaCooldownUntil;
    onStage?.('complete');
    return {
      analysis: buildLocalAnalysisResult({
        roomName: room.name,
        roomType: room.type,
        weights: room.weights,
        preferences: roomPrefs,
        detections: edgeRes.detections,
        telemetry,
        surfaceSignals,
        surfaceIssues,
        bedSignals,
        provenance: localProvenance,
      }),
      provenance: localProvenance,
    };
  }

  // Optional Multimodal Gemini Reasoning Layer (enriched with already-computed edge detections)
  onStage?.('cloud_reasoning');
  const tCloud0 = performance.now();
  try {
    const res = await fetch('/api/analyze-room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        imageBase64: imageDataUrl,
        mimeType,
        roomName: room.name,
        roomType: room.type,
        aiDetailLevel,
        weights: room.weights,
        preferences: roomPrefs,
        localContext: {
          detectorId: modelMeta.id,
          inferenceLatencyMs: edgeRes.inferenceLatencyMs,
          lightingAndClarity: telemetry.lightingAndClarity,
          bedState: bedSignals.state,
          surfacePatchVariance: surfaceSignals.surfacePatchVariance,
          detections: edgeRes.detections.slice(0, 25).map((d: RawDetection) => ({
            label: d.label,
            confidence: d.confidence,
            bbox: d.bbox,
          })),
        },
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      if (res.status === 429 || json?.quotaExhausted) {
        localProvenance.geminiSkippedReason =
          'Completed using on-device room analysis while cloud capacity refreshes.';
        localProvenance.quotaCooldownUntil =
          typeof json?.cooldownUntil === 'number' ? json.cooldownUntil : Date.now() + 600_000;
      } else {
        localProvenance.geminiSkippedReason =
          'Completed using on-device room analysis.';
      }
      onStage?.('complete');
      return {
        analysis: buildLocalAnalysisResult({
          roomName: room.name,
          roomType: room.type,
          weights: room.weights,
          preferences: roomPrefs,
          detections: edgeRes.detections,
          telemetry,
          surfaceSignals,
          surfaceIssues,
          bedSignals,
          provenance: localProvenance,
        }),
        provenance: localProvenance,
      };
    }

    const cloudAnalysis = json as AnalyzeRoomResponse;
    const cloudReasoningMs = Number((performance.now() - tCloud0).toFixed(1));
    const hybridProvenance: AnalysisProvenance = {
      engineMode: 'hybrid-edge-gemini',
      primaryDetectorId: modelMeta.id,
      primaryDetectorName: modelMeta.displayName,
      primaryDetectorLicense: modelMeta.license,
      executionProvider: edgeRes.executionProvider,
      geminiUsed: true,
      inferenceLatencyMs: edgeRes.inferenceLatencyMs,
      cvAnalysisMs,
      cloudReasoningMs,
    };

    onStage?.('complete');
    return {
      analysis: cloudAnalysis,
      provenance: hybridProvenance,
    };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    localProvenance.geminiSkippedReason =
      'Completed using on-device room analysis.';
    onStage?.('complete');
    return {
      analysis: buildLocalAnalysisResult({
        roomName: room.name,
        roomType: room.type,
        weights: room.weights,
        preferences: roomPrefs,
        detections: edgeRes.detections,
        telemetry,
        surfaceSignals,
        surfaceIssues,
        bedSignals,
        provenance: localProvenance,
      }),
      provenance: localProvenance,
    };
  }
}
