import type { ObjectCategory } from '../types/roomSense';

export const COCO_LABELS: string[] = [
  'person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat',
  'traffic light', 'fire hydrant', 'stop sign', 'parking meter', 'bench', 'bird', 'cat',
  'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe', 'backpack',
  'umbrella', 'handbag', 'tie', 'suitcase', 'frisbee', 'skis', 'snowboard', 'sports ball',
  'kite', 'baseball bat', 'baseball glove', 'skateboard', 'surfboard', 'tennis racket',
  'bottle', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple',
  'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair',
  'couch', 'potted plant', 'bed', 'dining table', 'toilet', 'tv', 'laptop', 'mouse',
  'remote', 'keyboard', 'cell phone', 'microwave', 'oven', 'toaster', 'sink',
  'refrigerator', 'book', 'clock', 'vase', 'scissors', 'teddy bear', 'hair drier',
  'toothbrush',
];

export const ROOMSENSE_CUSTOM_TAXONOMY: string[] = [
  'bed',
  'pillow',
  'blanket',
  'chair',
  'desk',
  'table',
  'laptop',
  'monitor',
  'keyboard',
  'mouse',
  'book',
  'notebook',
  'backpack',
  'bag',
  'shoes',
  'shoe rack',
  'folded clothes',
  'scattered clothes',
  'jacket',
  'tangled cables',
  'charger',
  'cup',
  'bottle',
  'bowl',
  'dustbin',
  'wrapper trash',
  'surface stain',
  'potted plant',
  'lamp',
  'bookshelf',
  'wardrobe',
];

export const OPEN_VOCAB_ROOM_PROMPTS: string[] = [
  'bed',
  'chair',
  'desk',
  'table',
  'laptop',
  'monitor',
  'book',
  'backpack',
  'shoes',
  'clothes on floor',
  'jacket',
  'tangled cable',
  'cup',
  'bottle',
  'potted plant',
  'lamp',
  'trash bin',
  'person',
];

const LABEL_SYNONYMS: Record<string, string> = {
  'dining table': 'desk',
  desk: 'desk',
  table: 'desk',
  tv: 'monitor',
  monitor: 'monitor',
  screen: 'monitor',
  couch: 'couch',
  sofa: 'couch',
  handbag: 'bag',
  suitcase: 'luggage bag',
  'clothes on floor': 'scattered clothes',
  'scattered laundry': 'scattered clothes',
  'tangled cable': 'tangled cables',
  'trash bin': 'dustbin',
};

export function normalizeClassLabel(label: string): string {
  const clean = label.toLowerCase().trim();
  return LABEL_SYNONYMS[clean] ?? clean;
}

export function mapLabelToRoomCategory(rawLabel: string): ObjectCategory {
  const s = rawLabel.toLowerCase().trim();
  if (
    s.includes('cloth') ||
    s.includes('laundry') ||
    s.includes('jacket') ||
    s.includes('shirt') ||
    s.includes('jeans') ||
    s === 'tie'
  ) {
    return 'clothing';
  }
  if (
    s.includes('book') ||
    s.includes('notebook') ||
    s.includes('laptop') ||
    s.includes('mouse') ||
    s.includes('keyboard') ||
    s.includes('tv') ||
    s.includes('monitor') ||
    s.includes('cable') ||
    s.includes('charger') ||
    s.includes('scissors')
  ) {
    return 'study_workspace';
  }
  if (
    s.includes('bed') ||
    s.includes('chair') ||
    s.includes('couch') ||
    s.includes('sofa') ||
    s.includes('table') ||
    s.includes('desk') ||
    s.includes('shelf') ||
    s.includes('wardrobe') ||
    s.includes('bench')
  ) {
    return 'furniture';
  }
  if (
    s.includes('trash') ||
    s.includes('bin') ||
    s.includes('wrapper') ||
    s.includes('stain') ||
    s.includes('dirt') ||
    s.includes('spill')
  ) {
    return 'waste_cleaning';
  }
  if (
    s.includes('backpack') ||
    s.includes('bag') ||
    s.includes('handbag') ||
    s.includes('suitcase') ||
    s.includes('shoe') ||
    s.includes('cell phone') ||
    s.includes('remote') ||
    s.includes('umbrella') ||
    s.includes('toothbrush') ||
    s.includes('hair drier')
  ) {
    return 'personal_belongings';
  }
  return 'household_other';
}

export function formatReadableObjectName(rawLabel: string): string {
  const mapped = normalizeClassLabel(rawLabel);
  return mapped
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
