import { COCO_LABELS, OPEN_VOCAB_ROOM_PROMPTS } from './cocoLabels';
import type { ModelRegistryEntry } from './types';

export const BUILTIN_MODEL_REGISTRY: ModelRegistryEntry[] = [
  {
    id: 'yolo26n-coco-onnx',
    displayName: 'YOLO26n (Nano End-to-End ONNX)',
    family: 'yolo26',
    version: '26n-coco',
    runtimeTarget: 'browser-onnx',
    browserCompatible: true,
    modelUrl: '/models/yolo26n.onnx',
    sizeMb: 9.43,
    license: 'AGPL-3.0',
    commercialNote: 'AGPL-3.0 copyleft (requires open-sourcing app OR Ultralytics Enterprise license for proprietary commercial SaaS).',
    headType: 'yolo-e2e-logits',
    inputName: 'pixel_values',
    inputSize: 640,
    normalization: 'rescale-01',
    letterbox: true,
    defaultConfidence: 0.28,
    defaultNmsIoU: 0.5,
    labels: COCO_LABELS,
    isCustomTrained: false,
    trainingDatasetNote: 'Pretrained COCO 80 classes (not fine-tuned on RoomSense clutter/stains).',
    outputSchemaNote: 'Verified ONNX: pixel_values [1,3,640,640] -> logits [1,300,80] + pred_boxes [1,300,4] (NMS-free E2E queries).',
  },
  {
    id: 'yolo12n-coco-onnx',
    displayName: 'YOLO12n (Area-Attention ONNX)',
    family: 'yolo12',
    version: '12n-coco',
    runtimeTarget: 'browser-onnx',
    browserCompatible: true,
    modelUrl: 'https://huggingface.co/CuginoDan/yolo12n/resolve/main/onnx/yolo12n.onnx',
    sizeMb: 10.18,
    license: 'AGPL-3.0',
    commercialNote: 'AGPL-3.0 copyleft (requires open-sourcing app OR Ultralytics Enterprise license).',
    headType: 'yolo-transposed-nms',
    inputName: 'images',
    inputSize: 640,
    normalization: 'rescale-01',
    letterbox: true,
    defaultConfidence: 0.25,
    defaultNmsIoU: 0.45,
    labels: COCO_LABELS,
    isCustomTrained: false,
    trainingDatasetNote: 'Pretrained COCO 80 classes with Area Attention + R-ELAN blocks (loaded on demand from Hugging Face CDN).',
    outputSchemaNote: 'Verified ONNX: images [1,3,640,640] -> output0 [1,84,8400] (requires class-aware NMS).',
  },
  {
    id: 'dfine-n-coco-onnx',
    displayName: 'D-FINE-n (Permissive Apache-2.0 DETR)',
    family: 'dfine',
    version: 'n-coco',
    runtimeTarget: 'browser-onnx',
    browserCompatible: true,
    modelUrl: 'https://huggingface.co/onnx-community/dfine_n_coco-ONNX/resolve/main/onnx/model.onnx',
    sizeMb: 14.55,
    license: 'Apache-2.0',
    commercialNote: 'Permissive Apache-2.0 commercial license — safe for proprietary SaaS & PWA distribution without copyleft disclosure.',
    headType: 'detr-logits-boxes',
    inputName: 'pixel_values',
    inputSize: 640,
    normalization: 'rescale-01',
    letterbox: true,
    defaultConfidence: 0.25,
    defaultNmsIoU: 0.55,
    labels: COCO_LABELS,
    isCustomTrained: false,
    trainingDatasetNote: 'Pretrained COCO 80 classes (HGNetV2 + Fine-grained Distribution Refinement decoder).',
    outputSchemaNote: 'Verified ONNX: pixel_values [1,3,640,640] -> logits [1,300,80] + pred_boxes [1,300,4].',
  },
  {
    id: 'yolo-world-v2-server',
    displayName: 'YOLO-World v2 Small (Open-Vocab Prompted)',
    family: 'yolo-world',
    version: 'v8s-worldv2',
    runtimeTarget: 'server-onnx',
    browserCompatible: false,
    modelUrl: '/api/open-vocab-detect',
    sizeMb: 111.0,
    license: 'GPL-3.0',
    commercialNote: 'GPL-3.0 / AGPL-3.0 copyleft; combined 49 MB detector + 62 MB CLIP text encoder prevents mobile browser deployment.',
    headType: 'yolo-world-open-vocab',
    inputName: 'images',
    inputSize: 640,
    normalization: 'rescale-01',
    letterbox: true,
    defaultConfidence: 0.22,
    defaultNmsIoU: 0.45,
    labels: OPEN_VOCAB_ROOM_PROMPTS,
    isCustomTrained: false,
    trainingDatasetNote: 'Zero-shot open-vocabulary prompting via CLIP ViT-B/32 text embeddings (detects shoes, cables, laundry, dustbins without retraining).',
    outputSchemaNote: 'Verified ONNX: images [1,3,640,640] + txt_feats [1,C,512] -> output0 [1,4+C,8400].',
  },
  {
    id: 'yolov13n-unexported',
    displayName: 'YOLOv13n (HyperACE — PyTorch Export Required)',
    family: 'yolov13',
    version: '13n-coco',
    runtimeTarget: 'external-export-required',
    browserCompatible: false,
    modelUrl: '',
    sizeMb: 10.5,
    license: 'AGPL-3.0',
    commercialNote: 'AGPL-3.0 copyleft; upstream repository provides PyTorch .pt weights without pre-exported web ONNX.',
    headType: 'yolo-transposed-nms',
    inputName: 'images',
    inputSize: 640,
    normalization: 'rescale-01',
    letterbox: true,
    defaultConfidence: 0.25,
    defaultNmsIoU: 0.45,
    labels: COCO_LABELS,
    isCustomTrained: false,
    trainingDatasetNote: 'Requires offline Python/PyTorch/Ultralytics CLI export (`model.export(format="onnx")`) before browser/Node deployment.',
    outputSchemaNote: 'Blocked in browser/Node without PyTorch ONNX export + HyperACE operator check.',
  },
  {
    id: 'yoloe-11l-seg-pf',
    displayName: 'YOLOE (Open-Vocab Prompt-Free — 125 MB)',
    family: 'yoloe',
    version: '11l-seg-pf',
    runtimeTarget: 'external-export-required',
    browserCompatible: false,
    modelUrl: '',
    sizeMb: 124.96,
    license: 'AGPL-3.0',
    commercialNote: 'AGPL-3.0 copyleft; 125 MB pre-exported prompt-free ONNX exceeds mobile PWA budgets and smaller nano ONNX exports require PyTorch CLI.',
    headType: 'yolo-transposed-nms',
    inputName: 'images',
    inputSize: 640,
    normalization: 'rescale-01',
    letterbox: true,
    defaultConfidence: 0.25,
    defaultNmsIoU: 0.45,
    labels: OPEN_VOCAB_ROOM_PROMPTS,
    isCustomTrained: false,
    trainingDatasetNote: 'Open-vocabulary visual/text prompt architecture; requires PyTorch export for lightweight custom fixed-vocab RoomSense graph.',
    outputSchemaNote: 'Infeasible for direct mobile browser inference at 125 MB; suitable only for server GPU or future distilled fixed-vocab export.',
  },
];

const CUSTOM_REGISTRY_STORAGE_KEY = 'roomsense_custom_models_v1';
const ACTIVE_MODEL_STORAGE_KEY = 'roomsense_active_model_id_v1';

export function getRegisteredModels(): ModelRegistryEntry[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_REGISTRY_STORAGE_KEY) : null;
    if (!raw) return BUILTIN_MODEL_REGISTRY;
    const custom = JSON.parse(raw) as ModelRegistryEntry[];
    if (!Array.isArray(custom)) return BUILTIN_MODEL_REGISTRY;
    return [...BUILTIN_MODEL_REGISTRY, ...custom];
  } catch {
    return BUILTIN_MODEL_REGISTRY;
  }
}

export function registerCustomModelManifest(entry: ModelRegistryEntry): ModelRegistryEntry[] {
  const existingCustomRaw =
    typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_REGISTRY_STORAGE_KEY) : null;
  const customList: ModelRegistryEntry[] = existingCustomRaw ? JSON.parse(existingCustomRaw) : [];
  const filtered = customList.filter((m) => m.id !== entry.id);
  filtered.push(entry);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(CUSTOM_REGISTRY_STORAGE_KEY, JSON.stringify(filtered));
  }
  return getRegisteredModels();
}

export function getActiveModelId(defaultRecommendedId = 'yolo26n-coco-onnx'): string {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_MODEL_STORAGE_KEY) : null;
    const all = getRegisteredModels();
    if (saved && all.some((m) => m.id === saved && m.browserCompatible)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return defaultRecommendedId;
}

export function setActiveModelId(modelId: string): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(ACTIVE_MODEL_STORAGE_KEY, modelId);
  }
}
