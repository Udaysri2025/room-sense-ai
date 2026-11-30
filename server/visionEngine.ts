import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { z } from 'zod';
import type {
  AnalyzeRoomResponse,
  AnalyzedObjectPayload,
  CompareScansResponse,
  DimensionEvaluation,
  DimensionKey,
  DimensionScoresMap,
  ObjectCategory,
  PriorityLabel,
  RecommendedTaskPayload,
  RoomWeights,
  VisibleIssuePayload,
} from '../src/types/roomSense.ts';

const DEFAULT_WEIGHTS: RoomWeights = {
  floorOrganization: 15,
  bedArrangement: 15,
  objectPlacement: 20,
  workspaceOrganization: 10,
  surfaceCleanliness: 15,
  wasteManagement: 15,
  storageOrganization: 10,
};

export const RoomPreferenceInputSchema = z.object({
  objectName: z.string().min(1).max(80),
  category: z.enum([
    'clothing',
    'personal_belongings',
    'study_workspace',
    'furniture',
    'waste_cleaning',
    'household_other',
  ]),
  preferredLocation: z.string().min(1).max(160),
  clothingStatus: z.enum(['clean', 'laundry', 'not_applicable']).optional(),
  temporaryLocation: z.string().max(160).optional(),
  notes: z.string().max(300).optional(),
});

export const AnalyzeRoomInputSchema = z.object({
  imageBase64: z.string().min(60).max(12_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  roomName: z.string().min(1).max(80),
  roomType: z.enum([
    'bedroom',
    'living_room',
    'study_room',
    'kitchen',
    'bathroom',
    'workspace',
    'custom',
  ]),
  aiDetailLevel: z.enum(['concise', 'balanced', 'detailed']).optional().default('balanced'),
  weights: z
    .object({
      floorOrganization: z.number().min(0).max(100),
      bedArrangement: z.number().min(0).max(100),
      objectPlacement: z.number().min(0).max(100),
      workspaceOrganization: z.number().min(0).max(100),
      surfaceCleanliness: z.number().min(0).max(100),
      wasteManagement: z.number().min(0).max(100),
      storageOrganization: z.number().min(0).max(100),
    })
    .optional(),
  preferences: z.array(RoomPreferenceInputSchema).max(60).optional().default([]),
  localContext: z
    .object({
      detectorId: z.string().max(80),
      inferenceLatencyMs: z.number().min(0).max(60_000),
      lightingAndClarity: z.enum(['good', 'moderate', 'low']),
      bedState: z.enum(['neat', 'partially_rumpled', 'unmade', 'not_visible']),
      surfacePatchVariance: z.number().min(0).max(100),
      detections: z
        .array(
          z.object({
            label: z.string().max(80),
            confidence: z.number().min(0).max(1),
            bbox: z.object({
              ymin: z.number().min(0).max(1000),
              xmin: z.number().min(0).max(1000),
              ymax: z.number().min(0).max(1000),
              xmax: z.number().min(0).max(1000),
            }),
          })
        )
        .max(30),
    })
    .optional(),
});

export const CompareScansInputSchema = z.object({
  roomName: z.string().min(1).max(80),
  beforeScan: z.object({
    overallScore: z.number().min(0).max(100),
    cleanlinessScore: z.number().min(0).max(100),
    organizationScore: z.number().min(0).max(100),
    summary: z.string().max(1000),
    misplacedObjects: z.array(z.string().max(120)).max(50),
    imageBase64: z.string().max(4_000_000).optional(),
  }),
  afterScan: z.object({
    overallScore: z.number().min(0).max(100),
    cleanlinessScore: z.number().min(0).max(100),
    organizationScore: z.number().min(0).max(100),
    summary: z.string().max(1000),
    misplacedObjects: z.array(z.string().max(120)).max(50),
    remainingObjects: z.array(z.string().max(120)).max(50),
    imageBase64: z.string().max(4_000_000).optional(),
  }),
});

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function asStr(val: unknown, fallback = '', maxLen = 300): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function asNum(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asBool(val: unknown, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return fallback;
}

function stripDataUrlPrefix(input: string): string {
  const idx = input.indexOf('base64,');
  return idx !== -1 ? input.slice(idx + 7) : input;
}

function parseModelJson(rawText: string): unknown {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      try {
        return JSON.parse(fenceMatch[1].trim());
      } catch {
        // continue to brace extraction
      }
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('INVALID_MODEL_JSON');
  }
}

function normalizeLighting(val: unknown): 'good' | 'moderate' | 'low' {
  const s = asStr(val, 'moderate', 40).toLowerCase();
  if (s.includes('good') || s.includes('bright') || s.includes('clear') || s.includes('high')) {
    return 'good';
  }
  if (s.includes('low') || s.includes('dim') || s.includes('dark') || s.includes('blur') || s.includes('poor')) {
    return 'low';
  }
  return 'moderate';
}

function normalizeCategory(val: unknown): ObjectCategory {
  const s = asStr(val, 'household_other', 60).toLowerCase().replace(/[\s-]+/g, '_');
  if (
    s === 'clothing' ||
    s === 'personal_belongings' ||
    s === 'study_workspace' ||
    s === 'furniture' ||
    s === 'waste_cleaning' ||
    s === 'household_other'
  ) {
    return s;
  }
  if (s.includes('cloth') || s.includes('laundry') || s.includes('apparel') || s.includes('garment')) {
    return 'clothing';
  }
  if (
    s.includes('study') ||
    s.includes('work') ||
    s.includes('desk') ||
    s.includes('book') ||
    s.includes('electronic') ||
    s.includes('laptop') ||
    s.includes('cable')
  ) {
    return 'study_workspace';
  }
  if (
    s.includes('furniture') ||
    s.includes('bed') ||
    s.includes('chair') ||
    s.includes('table') ||
    s.includes('sofa') ||
    s.includes('shelf')
  ) {
    return 'furniture';
  }
  if (s.includes('waste') || s.includes('trash') || s.includes('clean') || s.includes('dirt')) {
    return 'waste_cleaning';
  }
  if (s.includes('personal') || s.includes('bag') || s.includes('shoe') || s.includes('accessory')) {
    return 'personal_belongings';
  }
  return 'household_other';
}

function normalizeSeverity(val: unknown): 'low' | 'medium' | 'high' {
  const s = asStr(val, 'low', 30).toLowerCase();
  if (s.includes('high') || s.includes('severe') || s.includes('critical')) return 'high';
  if (s.includes('med') || s.includes('mod')) return 'medium';
  return 'low';
}

function normalizePriorityLabel(val: unknown): PriorityLabel {
  const s = asStr(val, 'minor', 40).toLowerCase().replace(/[\s-]+/g, '_');
  if (
    s === 'hygiene' ||
    s === 'safety' ||
    s === 'misplaced' ||
    s === 'bed_clothes' ||
    s === 'workspace' ||
    s === 'minor'
  ) {
    return s;
  }
  if (s.includes('hyg') || s.includes('clean') || s.includes('waste') || s.includes('stain') || s.includes('dust')) {
    return 'hygiene';
  }
  if (s.includes('safe') || s.includes('hazard') || s.includes('floor') || s.includes('trip')) {
    return 'safety';
  }
  if (s.includes('misplac') || s.includes('relocat') || s.includes('mem')) {
    return 'misplaced';
  }
  if (s.includes('bed') || s.includes('cloth') || s.includes('laundry')) {
    return 'bed_clothes';
  }
  if (s.includes('work') || s.includes('desk') || s.includes('study')) {
    return 'workspace';
  }
  return 'minor';
}

function computeConfidenceWeightedDimension(raw: {
  applicable: boolean;
  rawScore: number;
  confidence: number;
  reason: string;
}): DimensionEvaluation {
  if (!raw.applicable) {
    return {
      applicable: false,
      rawScore: 0,
      confidence: 0,
      weightedScore: 0,
      reason: raw.reason || 'Not visible in this camera angle.',
    };
  }
  const c = clamp(raw.confidence, 0.2, 1);
  const s = clamp(raw.rawScore, 0, 100);
  // Confidence-weighted calibration: uncertain scores pull gently toward 75 rather than harsh false penalties
  const calibrated = Math.round(s * c + 75 * (1 - c));
  return {
    applicable: true,
    rawScore: Math.round(s),
    confidence: Number(c.toFixed(2)),
    weightedScore: clamp(calibrated, 0, 100),
    reason: raw.reason,
  };
}

function computeCategoryAverage(
  dims: DimensionScoresMap,
  keys: DimensionKey[],
  weights: RoomWeights
): number {
  let totalWeight = 0;
  let weightedSum = 0;
  for (const key of keys) {
    const evalItem = dims[key];
    const w = weights[key] ?? 0;
    if (evalItem.applicable && w > 0) {
      totalWeight += w;
      weightedSum += evalItem.weightedScore * w;
    }
  }
  if (totalWeight === 0) {
    // Fallback to simple average of any applicable dimensions in the group
    const fallbackItems = keys.map((k) => dims[k]).filter((d) => d.applicable);
    if (fallbackItems.length === 0) return 85;
    return Math.round(
      fallbackItems.reduce((acc, d) => acc + d.weightedScore, 0) / fallbackItems.length
    );
  }
  return Math.round(weightedSum / totalWeight);
}

const DIMENSION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    applicable: { type: Type.BOOLEAN },
    rawScore: { type: Type.NUMBER },
    confidence: { type: Type.NUMBER },
    reason: { type: Type.STRING },
  },
  required: ['applicable', 'rawScore', 'confidence', 'reason'],
};

const ANALYSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sceneOverview: { type: Type.STRING },
    lightingAndClarity: {
      type: Type.STRING,
      enum: ['good', 'moderate', 'low'],
    },
    uncertaintyNotes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    detectedObjects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: [
              'clothing',
              'personal_belongings',
              'study_workspace',
              'furniture',
              'waste_cleaning',
              'household_other',
            ],
          },
          locationInImage: { type: Type.STRING },
          bbox: {
            type: Type.OBJECT,
            properties: {
              ymin: { type: Type.NUMBER },
              xmin: { type: Type.NUMBER },
              ymax: { type: Type.NUMBER },
              xmax: { type: Type.NUMBER },
            },
            required: ['ymin', 'xmin', 'ymax', 'xmax'],
          },
          confidence: { type: Type.NUMBER },
          condition: { type: Type.STRING },
          isMisplaced: { type: Type.BOOLEAN },
          whyAttentionNeeded: { type: Type.STRING },
          recommendedAction: { type: Type.STRING },
          suggestedDestination: { type: Type.STRING },
          matchedMemoryItem: { type: Type.STRING },
          needsConfirmation: { type: Type.BOOLEAN },
        },
        required: [
          'name',
          'category',
          'locationInImage',
          'bbox',
          'confidence',
          'condition',
          'isMisplaced',
          'whyAttentionNeeded',
          'recommendedAction',
          'suggestedDestination',
          'matchedMemoryItem',
          'needsConfirmation',
        ],
      },
    },
    visibleCleanlinessIssues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          issue: { type: Type.STRING },
          location: { type: Type.STRING },
          severity: {
            type: Type.STRING,
            enum: ['low', 'medium', 'high'],
          },
          confidence: { type: Type.NUMBER },
          recommendedAction: { type: Type.STRING },
        },
        required: ['issue', 'location', 'severity', 'confidence', 'recommendedAction'],
      },
    },
    dimensionEvaluations: {
      type: Type.OBJECT,
      properties: {
        floorOrganization: DIMENSION_SCHEMA,
        bedArrangement: DIMENSION_SCHEMA,
        objectPlacement: DIMENSION_SCHEMA,
        workspaceOrganization: DIMENSION_SCHEMA,
        surfaceCleanliness: DIMENSION_SCHEMA,
        wasteManagement: DIMENSION_SCHEMA,
        storageOrganization: DIMENSION_SCHEMA,
      },
      required: [
        'floorOrganization',
        'bedArrangement',
        'objectPlacement',
        'workspaceOrganization',
        'surfaceCleanliness',
        'wasteManagement',
        'storageOrganization',
      ],
    },
    recommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          problem: { type: Type.STRING },
          location: { type: Type.STRING },
          reason: { type: Type.STRING },
          action: { type: Type.STRING },
          suggestedDestination: { type: Type.STRING },
          relatedObjectName: { type: Type.STRING },
          priority: { type: Type.INTEGER },
          priorityLabel: {
            type: Type.STRING,
            enum: ['hygiene', 'safety', 'misplaced', 'bed_clothes', 'workspace', 'minor'],
          },
          estimatedMinutes: { type: Type.INTEGER },
        },
        required: [
          'title',
          'problem',
          'location',
          'reason',
          'action',
          'suggestedDestination',
          'relatedObjectName',
          'priority',
          'priorityLabel',
          'estimatedMinutes',
        ],
      },
    },
  },
  required: [
    'sceneOverview',
    'lightingAndClarity',
    'uncertaintyNotes',
    'detectedObjects',
    'visibleCleanlinessIssues',
    'dimensionEvaluations',
    'recommendations',
  ],
};

const DEFAULT_QUOTA_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes cooldown after confirmed 429/RESOURCE_EXHAUSTED
let quotaCooldownUntil: number | null = null;

export class QuotaExhaustedError extends Error {
  public readonly cooldownUntil: number;
  constructor(cooldownUntil: number, message = 'GEMINI_QUOTA_EXHAUSTED') {
    super(message);
    this.name = 'QuotaExhaustedError';
    this.cooldownUntil = cooldownUntil;
  }
}

export function getQuotaStatus(): { active: boolean; quotaCooldownUntil: number | null } {
  if (quotaCooldownUntil && Date.now() < quotaCooldownUntil) {
    return { active: true, quotaCooldownUntil };
  }
  quotaCooldownUntil = null;
  return { active: false, quotaCooldownUntil: null };
}

export function markQuotaExhausted(retryAfterMs = DEFAULT_QUOTA_COOLDOWN_MS): number {
  const safeMs = clamp(retryAfterMs, 60_000, 60 * 60 * 1000);
  quotaCooldownUntil = Date.now() + safeMs;
  return quotaCooldownUntil;
}

export function clearQuotaCooldownForTest(): void {
  quotaCooldownUntil = null;
}

function isAuthOrKeyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg === 'GEMINI_API_KEY_MISSING' ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('API key not valid') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('403')
  );
}

function extractQuotaExhaustion(err: unknown): { exhausted: boolean; retryAfterMs?: number } {
  const anyErr = err as { status?: number; code?: number; message?: string; headers?: Record<string, string> };
  const msg = (err instanceof Error ? err.message : String(err)).toUpperCase();
  const status = anyErr?.status ?? anyErr?.code;
  const isQuota =
    status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QUOTA EXCEEDED') ||
    msg.includes('RATE LIMIT EXCEEDED');

  if (!isQuota) return { exhausted: false };

  // Parse optional Retry-After seconds or "retry in X s"
  const retryMatch = msg.match(/RETRY(?:_AFTER|\s+IN)?[\s:=]+(\d+(?:\.\d+)?)\s*S?/i);
  if (retryMatch?.[1]) {
    const secs = Number(retryMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return { exhausted: true, retryAfterMs: Math.round(secs * 1000) };
    }
  }
  return { exhausted: true, retryAfterMs: DEFAULT_QUOTA_COOLDOWN_MS };
}

function isTransientRetryableError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toUpperCase();
  return (
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('FETCH FAILED') ||
    msg.includes('EMPTY_MODEL_RESPONSE') ||
    msg.includes('INVALID_MODEL_JSON')
  );
}

async function generateVisionJsonWithResilience(params: {
  ai: GoogleGenAI;
  mimeType: string;
  base64Data: string;
  systemInstruction: string;
  prompt: string;
}): Promise<unknown> {
  const { ai, mimeType, base64Data, systemInstruction, prompt } = params;

  const quota = getQuotaStatus();
  if (quota.active && quota.quotaCooldownUntil) {
    throw new QuotaExhaustedError(quota.quotaCooldownUntil);
  }

  const attempts: Array<{ model: string; useSchema: boolean }> = [
    { model: 'gemini-4-hydrogen', useSchema: true },
    { model: 'gemini-3.1-flash-lite', useSchema: true },
    { model: 'gemini-3.1-flash-lite', useSchema: false },
  ];

  let lastError: unknown = new Error('AI_VISION_UNAVAILABLE');
  const backoffDelaysMs = [0, 500, 1500];

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (i > 0) {
      await new Promise((r) => setTimeout(r, backoffDelaysMs[i] ?? 1500));
    }

    try {
      const config: Record<string, unknown> = {
        systemInstruction,
        responseMimeType: 'application/json',
      };
      if (attempt.useSchema) {
        config.responseSchema = ANALYSIS_RESPONSE_SCHEMA;
      }
      if (attempt.model === 'gemini-4-hydrogen') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text: attempt.useSchema
                ? prompt
                : `${prompt}\n\nReturn strictly valid JSON with keys: sceneOverview, lightingAndClarity ("good"|"moderate"|"low"), uncertaintyNotes (string[]), detectedObjects, visibleCleanlinessIssues, dimensionEvaluations (floorOrganization, bedArrangement, objectPlacement, workspaceOrganization, surfaceCleanliness, wasteManagement, storageOrganization), recommendations.`,
            },
          ],
        },
        config,
      });

      const rawText = response.text;
      if (!rawText || !rawText.trim()) {
        throw new Error('EMPTY_MODEL_RESPONSE');
      }
      return parseModelJson(rawText);
    } catch (err) {
      lastError = err;
      if (isAuthOrKeyError(err)) {
        throw err;
      }
      const quotaCheck = extractQuotaExhaustion(err);
      if (quotaCheck.exhausted) {
        const until = markQuotaExhausted(quotaCheck.retryAfterMs);
        console.warn(
          `Gemini quota exhausted (429/RESOURCE_EXHAUSTED). Entering cooldown until ${new Date(until).toISOString()} with zero further retries.`
        );
        throw new QuotaExhaustedError(until);
      }
      console.warn(
        `Vision attempt ${i + 1}/${attempts.length} (${attempt.model}, schema=${attempt.useSchema}) failed:`,
        err instanceof Error ? err.message : err
      );
      if (!isTransientRetryableError(err)) {
        throw err;
      }
    }
  }

  throw lastError;
}

function buildMaintenanceFallbackSuggestions(
  roomName: string,
  roomType: string,
  existingTitles: Set<string>,
  preferences: Array<{ objectName: string; preferredLocation: string }>
): RecommendedTaskPayload[] {
  const pool: RecommendedTaskPayload[] = [
    {
      title: 'Two-Minute Daily Surface & Dust Reset',
      problem: 'Prevent light dust and micro-clutter accumulation on visible surfaces',
      location: `${roomName} tabletops and ledges`,
      reason:
        'A quick daily microfiber wipe keeps visible surfaces spotless and preserves a high cleanliness score.',
      action: 'Wipe primary flat surfaces with a dry or lightly dampened microfiber cloth.',
      suggestedDestination: 'Clean open surfaces',
      relatedObjectName: '',
      priority: 6,
      priorityLabel: 'minor',
      estimatedMinutes: 2,
    },
    {
      title: 'Keep Floor Perimeter & Walkways Clear',
      problem: 'Maintain unobstructed floor flow and dust-free corners',
      location: 'Main floor walkway',
      reason:
        'Keeping items off the floor makes sweeping/vacuuming effortless and maximizes room calmness.',
      action: 'Scan the floor perimeter and return any loose items to shelves, racks, or bins.',
      suggestedDestination: 'Assigned shelves or storage',
      relatedObjectName: '',
      priority: 5,
      priorityLabel: 'safety',
      estimatedMinutes: 3,
    },
    {
      title:
        roomType === 'bedroom'
          ? 'Fresh Linen & Morning Bed Alignment'
          : 'End-of-Day Zone & Cable Reset',
      problem: 'Preserve tidy visual anchor points for a consistently organized space',
      location: roomType === 'bedroom' ? 'Bed & nightstand' : 'Primary desk or seating zone',
      reason:
        'Resetting your largest visual anchor each day keeps the entire room looking structured.',
      action:
        roomType === 'bedroom'
          ? 'Smooth out duvet and pillows, and clear nightstand items except essentials.'
          : 'Coil loose cords, stack notebooks neatly, and clear cups or wrappers.',
      suggestedDestination: roomType === 'bedroom' ? 'Bed & nightstand tray' : 'Desk organizer',
      relatedObjectName: '',
      priority: 6,
      priorityLabel: roomType === 'bedroom' ? 'bed_clothes' : 'workspace',
      estimatedMinutes: 3,
    },
  ];

  if (preferences.length > 0) {
    const firstPref = preferences[0];
    pool.unshift({
      title: `Verify "${firstPref.objectName}" Alignment`,
      problem: 'Keep high-use belongings matched to your saved Room Memory',
      location: firstPref.preferredLocation,
      reason: `Keeping ${firstPref.objectName} at ${firstPref.preferredLocation} builds effortless daily organization.`,
      action: `Confirm ${firstPref.objectName} is neatly placed in ${firstPref.preferredLocation}.`,
      suggestedDestination: firstPref.preferredLocation,
      relatedObjectName: firstPref.objectName,
      priority: 6,
      priorityLabel: 'misplaced',
      estimatedMinutes: 2,
    });
  }

  return pool.filter((item) => !existingTitles.has(item.title.toLowerCase()));
}

function normalizeAndSanitizeAnalysis(
  rawInput: unknown,
  input: z.infer<typeof AnalyzeRoomInputSchema>
): AnalyzeRoomResponse {
  const root = (typeof rawInput === 'object' && rawInput !== null ? rawInput : {}) as Record<
    string,
    unknown
  >;
  const weights = input.weights ?? DEFAULT_WEIGHTS;

  const lightingAndClarity = normalizeLighting(root.lightingAndClarity);
  const sceneOverview = asStr(
    root.sceneOverview,
    `Visual assessment completed for ${input.roomName}. Review surface cleanliness accuracy, object placement, and maintenance actions below.`,
    950
  );

  const uncertaintyNotes = Array.isArray(root.uncertaintyNotes)
    ? root.uncertaintyNotes
        .map((n) => asStr(n, '', 235))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  if (lightingAndClarity === 'low' && uncertaintyNotes.length === 0) {
    uncertaintyNotes.push(
      'Low lighting or soft focus reduced fine detail visibility; scores reflect calibrated visual confidence.'
    );
  }

  const rawObjects = Array.isArray(root.detectedObjects) ? root.detectedObjects : [];
  const detectedObjects: AnalyzedObjectPayload[] = rawObjects
    .slice(0, 40)
    .map((item) => {
      const obj = (typeof item === 'object' && item !== null ? item : {}) as Record<
        string,
        unknown
      >;
      const rawBox = (typeof obj.bbox === 'object' && obj.bbox !== null
        ? obj.bbox
        : {}) as Record<string, unknown>;
      const ymin = clamp(Math.round(asNum(rawBox.ymin, 150)), 0, 985);
      const xmin = clamp(Math.round(asNum(rawBox.xmin, 150)), 0, 985);
      const ymax = clamp(Math.round(asNum(rawBox.ymax, ymin + 180)), ymin + 12, 1000);
      const xmax = clamp(Math.round(asNum(rawBox.xmax, xmin + 180)), xmin + 12, 1000);

      return {
        name: asStr(obj.name, 'Room Item', 95),
        category: normalizeCategory(obj.category),
        locationInImage: asStr(obj.locationInImage, 'Visible in frame', 155),
        bbox: { ymin, xmin, ymax, xmax },
        confidence: Number(clamp(asNum(obj.confidence, 0.72), 0.1, 1).toFixed(2)),
        condition: asStr(obj.condition, 'Visible', 115),
        isMisplaced: asBool(obj.isMisplaced, false),
        whyAttentionNeeded: asStr(obj.whyAttentionNeeded, '', 290),
        recommendedAction: asStr(obj.recommendedAction, '', 290),
        suggestedDestination: asStr(obj.suggestedDestination, '', 155),
        matchedMemoryItem: asStr(obj.matchedMemoryItem, '', 95),
        needsConfirmation: asBool(obj.needsConfirmation, false),
      };
    });

  const rawIssues = Array.isArray(root.visibleCleanlinessIssues)
    ? root.visibleCleanlinessIssues
    : [];
  const visibleCleanlinessIssues: VisibleIssuePayload[] = rawIssues
    .slice(0, 20)
    .map((item) => {
      const iss = (typeof item === 'object' && item !== null ? item : {}) as Record<
        string,
        unknown
      >;
      return {
        issue: asStr(iss.issue, 'Surface check', 195),
        location: asStr(iss.location, 'Room surface', 155),
        severity: normalizeSeverity(iss.severity),
        confidence: Number(clamp(asNum(iss.confidence, 0.7), 0.1, 1).toFixed(2)),
        recommendedAction: asStr(
          iss.recommendedAction,
          'Wipe and tidy this area to maintain cleanliness.',
          255
        ),
      };
    });

  const rawDims = (typeof root.dimensionEvaluations === 'object' &&
  root.dimensionEvaluations !== null
    ? root.dimensionEvaluations
    : {}) as Record<string, unknown>;

  const parseDim = (key: DimensionKey, defaultApplicable: boolean): DimensionEvaluation => {
    const item = (typeof rawDims[key] === 'object' && rawDims[key] !== null
      ? rawDims[key]
      : {}) as Record<string, unknown>;
    const applicable = asBool(item.applicable, defaultApplicable);
    const rawScore = asNum(item.rawScore, 80);
    const confidence = asNum(item.confidence, lightingAndClarity === 'low' ? 0.55 : 0.8);
    const reason = asStr(
      item.reason,
      applicable ? 'Evaluated from visible room details.' : 'Not clearly visible in this frame.',
      250
    );
    return computeConfidenceWeightedDimension({ applicable, rawScore, confidence, reason });
  };

  const dimensionScores: DimensionScoresMap = {
    floorOrganization: parseDim('floorOrganization', true),
    bedArrangement: parseDim('bedArrangement', input.roomType === 'bedroom'),
    objectPlacement: parseDim('objectPlacement', true),
    workspaceOrganization: parseDim(
      'workspaceOrganization',
      input.roomType === 'study_room' || input.roomType === 'workspace'
    ),
    surfaceCleanliness: parseDim('surfaceCleanliness', true),
    wasteManagement: parseDim('wasteManagement', true),
    storageOrganization: parseDim('storageOrganization', false),
  };

  // Guarantee at least cleanliness & organization dimensions are applicable even on unusual/blurry angles
  if (!dimensionScores.surfaceCleanliness.applicable && !dimensionScores.wasteManagement.applicable) {
    dimensionScores.surfaceCleanliness = computeConfidenceWeightedDimension({
      applicable: true,
      rawScore: visibleCleanlinessIssues.length > 0 ? 68 : 84,
      confidence: lightingAndClarity === 'low' ? 0.5 : 0.72,
      reason: 'Estimated from overall visible surface conditions in this frame.',
    });
  }
  if (
    !dimensionScores.floorOrganization.applicable &&
    !dimensionScores.objectPlacement.applicable &&
    !dimensionScores.bedArrangement.applicable &&
    !dimensionScores.workspaceOrganization.applicable
  ) {
    const misplacedCount = detectedObjects.filter((o) => o.isMisplaced).length;
    dimensionScores.objectPlacement = computeConfidenceWeightedDimension({
      applicable: true,
      rawScore: Math.max(55, 88 - misplacedCount * 8),
      confidence: lightingAndClarity === 'low' ? 0.5 : 0.72,
      reason: 'Estimated from visible item alignment in this frame.',
    });
  }

  const cleanlinessScore = computeCategoryAverage(
    dimensionScores,
    ['surfaceCleanliness', 'wasteManagement'],
    weights
  );
  const organizationScore = computeCategoryAverage(
    dimensionScores,
    [
      'floorOrganization',
      'bedArrangement',
      'objectPlacement',
      'workspaceOrganization',
      'storageOrganization',
    ],
    weights
  );
  const overallScore = computeCategoryAverage(
    dimensionScores,
    [
      'floorOrganization',
      'bedArrangement',
      'objectPlacement',
      'workspaceOrganization',
      'surfaceCleanliness',
      'wasteManagement',
      'storageOrganization',
    ],
    weights
  );

  const applicableDims = Object.values(dimensionScores).filter((d) => d.applicable);
  const avgConfidence =
    applicableDims.length > 0
      ? Number(
          (
            applicableDims.reduce((acc, d) => acc + d.confidence, 0) / applicableDims.length
          ).toFixed(2)
        )
      : 0.75;

  const rawRecs = Array.isArray(root.recommendations) ? root.recommendations : [];
  const recommendations: RecommendedTaskPayload[] = rawRecs
    .slice(0, 20)
    .map((item) => {
      const rec = (typeof item === 'object' && item !== null ? item : {}) as Record<
        string,
        unknown
      >;
      return {
        title: asStr(rec.title, 'Maintain Room Organization', 135),
        problem: asStr(rec.problem, 'Routine upkeep for clean living space', 235),
        location: asStr(rec.location, input.roomName, 155),
        reason: asStr(
          rec.reason,
          'Helps keep surfaces clean and belongings properly organized.',
          290
        ),
        action: asStr(rec.action, 'Organize and wipe down this zone.', 290),
        suggestedDestination: asStr(rec.suggestedDestination, '', 155),
        relatedObjectName: asStr(rec.relatedObjectName, '', 95),
        priority: clamp(Math.round(asNum(rec.priority, 5)), 1, 6),
        priorityLabel: normalizePriorityLabel(rec.priorityLabel),
        estimatedMinutes: clamp(Math.round(asNum(rec.estimatedMinutes, 5)), 1, 240),
      };
    });

  // Always ensure helpful maintenance & perfection suggestions are present even if the room is already spotless
  if (recommendations.length < 3) {
    const existingTitles = new Set(recommendations.map((r) => r.title.toLowerCase()));
    const extras = buildMaintenanceFallbackSuggestions(
      input.roomName,
      input.roomType,
      existingTitles,
      input.preferences
    );
    for (const extra of extras) {
      if (recommendations.length >= 3) break;
      recommendations.push(extra);
    }
  }

  recommendations.sort((a, b) => a.priority - b.priority);

  return {
    summary: sceneOverview,
    lightingAndClarity,
    uncertaintyNotes,
    overallScore,
    cleanlinessScore,
    organizationScore,
    confidence: avgConfidence,
    dimensionScores,
    detectedObjects,
    visibleCleanlinessIssues,
    recommendations,
  };
}

export async function analyzeRoomImage(
  input: z.infer<typeof AnalyzeRoomInputSchema>
): Promise<AnalyzeRoomResponse> {
  const ai = createAiClient();
  const base64Data = stripDataUrlPrefix(input.imageBase64);

  const memoryContext =
    input.preferences.length > 0
      ? input.preferences
          .map(
            (p) =>
              `- ${p.objectName} (${p.category}): preferred location is "${p.preferredLocation}"` +
              (p.clothingStatus && p.clothingStatus !== 'not_applicable'
                ? ` [status: ${p.clothingStatus}]`
                : '') +
              (p.temporaryLocation ? ` [temporarily allowed at: ${p.temporaryLocation}]` : '')
          )
          .join('\n')
      : 'No saved user room memory items yet for this space.';

  const detailGuidance =
    input.aiDetailLevel === 'concise'
      ? 'Keep descriptions brief and direct (1 short sentence each).'
      : input.aiDetailLevel === 'detailed'
        ? 'Provide thorough spatial observations and clear practical reasons.'
        : 'Provide balanced, clear, practical descriptions.';

  const systemInstruction = `You are RoomSense AI, an accurate computer-vision spatial organization and cleanliness analyst.
Strictly follow these rules:
1. ALWAYS analyze the provided photograph — NEVER refuse or fail because of dim lighting, slight blur, close-up framing, unusual angle, extreme messiness, or extreme tidiness. Evaluate everything visible, adjust confidence honestly (0.35-0.98), and record any visibility limits in uncertaintyNotes.
2. Ground observations ONLY in what is visibly present in the photograph. Do not invent stains or objects that are not visible.
3. Distinguish CLEANLINESS (visible dirt, spills, stains, trash, waste, dust) from ORGANIZATION (object placement, clutter, bed arrangement, desk order, floor order, storage).
4. Do NOT penalize personal wall art, framed photos, plants, or intentional decor as clutter.
5. For bounding boxes (bbox), return normalized [0..1000] integer coordinates (ymin, xmin, ymax, xmax) framing each visible object.
6. Check the user's Personalized Room Memory below. If an object matches a saved preference and is already at its preferred (or temporary) location, mark isMisplaced = false. If it is elsewhere, mark isMisplaced = true and set suggestedDestination to the user's preferred location and matchedMemoryItem to that preference name.
7. Mark surfaceCleanliness and objectPlacement applicable=true whenever room surfaces or items are visible. Set other dimensionEvaluations.<key>.applicable = false ONLY when that feature is completely outside the frame (for example, bedArrangement.applicable = false if no bed is visible).
8. ALWAYS generate 3 to 7 helpful recommendations:
   - Prioritize visible issues first: 1=hygiene (waste/spills/stains), 2=safety (floor hazards/obstructions), 3=misplaced (items away from memory/home), 4=bed_clothes (unmade bed/scattered clothes), 5=workspace (desk/cables).
   - Even if the room already looks very clean and organized, ALWAYS include practical maintenance & perfection tips (priority 6, minor) for keeping the space spotless and organized long-term.
9. Allowed categories: clothing, personal_belongings, study_workspace, furniture, waste_cleaning, household_other.
10. Allowed lightingAndClarity: good, moderate, low. Allowed severity: low, medium, high.
11. ${detailGuidance}`;

  const edgeSummaryContext = input.localContext
    ? `\nOn-Device Edge Vision Signals (pre-extracted locally via ${input.localContext.detectorId} in ${input.localContext.inferenceLatencyMs}ms):
- Camera Lighting/Clarity Telemetry: ${input.localContext.lightingAndClarity}
- Bed Texture/Fold Analysis: ${input.localContext.bedState}
- Surface Patch Clutter Variance: ${input.localContext.surfacePatchVariance}/100
- Pre-detected COCO objects: ${
        input.localContext.detections.length > 0
          ? input.localContext.detections
              .map(
                (d) =>
                  `${d.label} (${Math.round(d.confidence * 100)}%, box [${d.bbox.ymin},${d.bbox.xmin},${d.bbox.ymax},${d.bbox.xmax}])`
              )
              .join('; ')
          : 'none above edge threshold'
      }
Use these edge signals as helpful anchors, verify them visually against the image, and also identify non-COCO room clutter (shoes, tangled cables, scattered laundry, food wrappers, surface stains/spills) if visible.`
    : '';

  const prompt = `Analyze this ${input.roomType.replace('_', ' ')} named "${input.roomName}".

User's Saved Room Memory for "${input.roomName}":
${memoryContext}${edgeSummaryContext}

Identify visible objects with bounding boxes (0-1000 scale), detect visible cleanliness issues (waste, spills, stains, dust), score each visible dimension accurately to produce Cleanliness Accuracy and Organization scores, and ALWAYS return 3 to 7 actionable suggestions (both immediate fixes and maintenance habits to keep the room spotless and perfectly organized).`;

  const parsedJson = await generateVisionJsonWithResilience({
    ai,
    mimeType: input.mimeType,
    base64Data,
    systemInstruction,
    prompt,
  });

  return normalizeAndSanitizeAnalysis(parsedJson, input);
}

export async function compareRoomScans(
  input: z.infer<typeof CompareScansInputSchema>
): Promise<CompareScansResponse> {
  const initialOverall = Math.round(input.beforeScan.overallScore);
  const updatedOverall = Math.round(input.afterScan.overallScore);
  const overallDelta = updatedOverall - initialOverall;
  const cleanlinessDelta = Math.round(
    input.afterScan.cleanlinessScore - input.beforeScan.cleanlinessScore
  );
  const organizationDelta = Math.round(
    input.afterScan.organizationScore - input.beforeScan.organizationScore
  );
  const improvementPercentage =
    initialOverall > 0
      ? Math.round(((updatedOverall - initialOverall) / Math.max(1, 100 - initialOverall)) * 100)
      : 0;

  const afterMisplacedSet = new Set(
    input.afterScan.misplacedObjects.map((s) => s.toLowerCase().trim())
  );
  const deterministicRelocated = input.beforeScan.misplacedObjects.filter(
    (item) => !afterMisplacedSet.has(item.toLowerCase().trim())
  );

  const hasBothImages =
    Boolean(input.beforeScan.imageBase64) && Boolean(input.afterScan.imageBase64);

  const quota = getQuotaStatus();
  if (
    hasBothImages &&
    !quota.active &&
    process.env.GEMINI_API_KEY &&
    process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  ) {
    try {
      const ai = createAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: stripDataUrlPrefix(input.beforeScan.imageBase64!),
              },
            },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: stripDataUrlPrefix(input.afterScan.imageBase64!),
              },
            },
            {
              text: `Compare these BEFORE (image 1) and AFTER (image 2) photos of "${input.roomName}".
Before misplaced items: ${input.beforeScan.misplacedObjects.join(', ') || 'none'}.
After misplaced items: ${input.afterScan.misplacedObjects.join(', ') || 'none'}.
Only report items as relocated if visual evidence in image 2 supports that the clutter was cleared or moved. If the camera angle is completely different, note that in perspectiveWarning.`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              relocatedItems: { type: Type.ARRAY, items: { type: Type.STRING } },
              remainingIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
              perspectiveWarning: { type: Type.STRING },
              comparisonSummary: { type: Type.STRING },
            },
            required: ['relocatedItems', 'remainingIssues', 'perspectiveWarning', 'comparisonSummary'],
          },
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      if (response.text) {
        const parsed = parseModelJson(response.text) as Record<string, unknown>;
        const relocatedItems = Array.isArray(parsed.relocatedItems)
          ? parsed.relocatedItems.map((x) => asStr(x, '', 120)).filter(Boolean).slice(0, 25)
          : deterministicRelocated;
        const remainingIssues = Array.isArray(parsed.remainingIssues)
          ? parsed.remainingIssues.map((x) => asStr(x, '', 160)).filter(Boolean).slice(0, 25)
          : input.afterScan.misplacedObjects;
        const perspectiveWarning = asStr(parsed.perspectiveWarning, '', 240) || null;
        const comparisonSummary = asStr(
          parsed.comparisonSummary,
          `Overall score changed by ${overallDelta >= 0 ? `+${overallDelta}` : overallDelta} points.`,
          500
        );

        return {
          initialOverallScore: initialOverall,
          updatedOverallScore: updatedOverall,
          overallDelta,
          cleanlinessDelta,
          organizationDelta,
          improvementPercentage,
          relocatedItems,
          remainingIssues,
          perspectiveWarning,
          comparisonSummary,
        };
      }
    } catch (err) {
      const quotaCheck = extractQuotaExhaustion(err);
      if (quotaCheck.exhausted) {
        markQuotaExhausted(quotaCheck.retryAfterMs);
      }
      // Fall through to deterministic comparison if side-by-side vision comparison fails
    }
  }

  return {
    initialOverallScore: initialOverall,
    updatedOverallScore: updatedOverall,
    overallDelta,
    cleanlinessDelta,
    organizationDelta,
    improvementPercentage,
    relocatedItems: deterministicRelocated,
    remainingIssues: input.afterScan.misplacedObjects,
    perspectiveWarning: hasBothImages
      ? null
      : 'Comparison is based on structured scan records because one or both scan photos were not saved.',
    comparisonSummary:
      overallDelta > 0
        ? `Overall score improved by +${overallDelta} points (Cleanliness ${cleanlinessDelta >= 0 ? '+' : ''}${cleanlinessDelta}, Organization ${organizationDelta >= 0 ? '+' : ''}${organizationDelta}).`
        : overallDelta === 0
          ? 'Overall score stayed steady between the two selected scans.'
          : `Overall score changed by ${overallDelta} points between the selected scans.`,
  };
}
