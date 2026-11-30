import { GoogleGenAI, Type } from '@google/genai';
import { OPEN_VOCAB_ROOM_PROMPTS, mapLabelToRoomCategory } from '../src/ml/cocoLabels.ts';
import type { RawDetection } from '../src/ml/types.ts';
import {
  QuotaExhaustedError,
  getQuotaStatus,
  markQuotaExhausted,
} from './visionEngine.ts';

export function isOpenVocabAvailable(): boolean {
  return (
    Boolean(process.env.GEMINI_API_KEY) &&
    process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
}

/**
 * Lightweight server open-vocabulary object probing powered by Gemini multimodal vision.
 * Avoids bundling 400+ MB native C++ runtime & CLIP weights in the production deployment
 * while supporting arbitrary custom room clutter prompts.
 */
export async function runServerOpenVocabDetection(params: {
  imageBase64: string;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  prompts?: string[];
  confidenceThreshold?: number;
}): Promise<{ detections: RawDetection[]; latencyMs: number; promptsUsed: string[] }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }

  const quota = getQuotaStatus();
  if (quota.active && quota.quotaCooldownUntil) {
    throw new QuotaExhaustedError(quota.quotaCooldownUntil);
  }

  const promptsUsed =
    params.prompts && params.prompts.length > 0
      ? params.prompts.slice(0, 32)
      : OPEN_VOCAB_ROOM_PROMPTS;
  const confThresh = params.confidenceThreshold ?? 0.22;

  const idx = params.imageBase64.indexOf('base64,');
  const rawBase64 = idx !== -1 ? params.imageBase64.slice(idx + 7) : params.imageBase64;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const t0 = performance.now();
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType ?? 'image/jpeg',
              data: rawBase64,
            },
          },
          {
            text: `Perform open-vocabulary object detection on this room photograph using ONLY labels from this list: ${promptsUsed.join(', ')}. Return bounding boxes on [0..1000] integer coordinates (ymin, xmin, ymax, xmax) and confidence [0..1]. Only report clearly visible items.`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                  ymin: { type: Type.INTEGER },
                  xmin: { type: Type.INTEGER },
                  ymax: { type: Type.INTEGER },
                  xmax: { type: Type.INTEGER },
                },
                required: ['label', 'confidence', 'ymin', 'xmin', 'ymax', 'xmax'],
              },
            },
          },
          required: ['detections'],
        },
      },
    });

    const latencyMs = Number((performance.now() - t0).toFixed(2));
    const parsed = JSON.parse(response.text || '{"detections":[]}') as {
      detections?: Array<{
        label?: string;
        confidence?: number;
        ymin?: number;
        xmin?: number;
        ymax?: number;
        xmax?: number;
      }>;
    };

    const rawList = Array.isArray(parsed.detections) ? parsed.detections : [];
    const detections: RawDetection[] = rawList
      .filter((d) => typeof d.label === 'string' && (d.confidence ?? 0) >= confThresh)
      .slice(0, 40)
      .map((d) => {
        const label = String(d.label).trim().slice(0, 60);
        const promptIndex = promptsUsed.findIndex(
          (p) => p.toLowerCase() === label.toLowerCase()
        );
        const ymin = Math.max(0, Math.min(990, Math.round(d.ymin ?? 100)));
        const xmin = Math.max(0, Math.min(990, Math.round(d.xmin ?? 100)));
        const ymax = Math.max(ymin + 10, Math.min(1000, Math.round(d.ymax ?? ymin + 120)));
        const xmax = Math.max(xmin + 10, Math.min(1000, Math.round(d.xmax ?? xmin + 120)));

        return {
          label,
          classId: promptIndex >= 0 ? promptIndex : 0,
          category: mapLabelToRoomCategory(label),
          bbox: { ymin, xmin, ymax, xmax },
          confidence: Number(Math.max(0.1, Math.min(1, d.confidence ?? 0.65)).toFixed(3)),
          sourceModelId: 'open-vocab-prompted-vision',
        };
      });

    return { detections, latencyMs, promptsUsed };
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).toUpperCase();
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      const until = markQuotaExhausted();
      throw new QuotaExhaustedError(until);
    }
    throw err;
  }
}
