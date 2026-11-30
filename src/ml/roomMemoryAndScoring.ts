import type {
  AnalyzeRoomResponse,
  AnalyzedObjectPayload,
  BoundingBox,
  DimensionEvaluation,
  DimensionKey,
  DimensionScoresMap,
  PriorityLabel,
  RecommendedTaskPayload,
  RoomPreference,
  RoomType,
  RoomWeights,
  VisibleIssuePayload,
} from '../types/roomSense';
import { DEFAULT_ROOM_WEIGHTS } from '../types/roomSense';
import { formatReadableObjectName, normalizeClassLabel } from './cocoLabels';
import type {
  AnalysisProvenance,
  BedConditionSignals,
  ImageTelemetry,
  RawDetection,
  SurfaceCleanlinessSignals,
} from './types';

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function centerOf(b: BoundingBox): { cx: number; cy: number } {
  return { cx: (b.xmin + b.xmax) / 2, cy: (b.ymin + b.ymax) / 2 };
}

function pointInsideBox(x: number, y: number, b: BoundingBox): boolean {
  return x >= b.xmin && x <= b.xmax && y >= b.ymin && y <= b.ymax;
}

function describeZone(
  det: RawDetection,
  bedBox?: BoundingBox,
  deskBoxes: BoundingBox[] = []
): { zoneLabel: string; zoneKey: 'bed' | 'desk' | 'floor' | 'wall_shelf' | 'seating' | 'background' } {
  const { cx, cy } = centerOf(det.bbox);
  const lbl = det.label.toLowerCase();

  if (lbl === 'bed') return { zoneLabel: 'Primary bed area', zoneKey: 'bed' };
  if (lbl === 'dining table' || lbl === 'desk') return { zoneLabel: 'Desk / tabletop zone', zoneKey: 'desk' };

  if (bedBox && lbl !== 'bed' && pointInsideBox(cx, cy, bedBox)) {
    return { zoneLabel: 'On top of bed', zoneKey: 'bed' };
  }
  if (deskBoxes.some((d) => pointInsideBox(cx, cy, d))) {
    return { zoneLabel: 'On desk / table surface', zoneKey: 'desk' };
  }
  if (cy < 380) {
    return { zoneLabel: 'Upper wall hook / shelf area', zoneKey: 'wall_shelf' };
  }
  if (det.bbox.ymax > 780 || cy > 720) {
    return { zoneLabel: 'Lower floor / walkway zone', zoneKey: 'floor' };
  }
  if (lbl === 'chair' || lbl === 'couch') {
    return { zoneLabel: 'Seating area', zoneKey: 'seating' };
  }
  return { zoneLabel: 'Mid-room area', zoneKey: 'background' };
}

function matchPreference(
  det: RawDetection,
  preferences: Array<Pick<RoomPreference, 'objectName' | 'category' | 'preferredLocation' | 'clothingStatus' | 'temporaryLocation'>>
) {
  const norm = normalizeClassLabel(det.label);
  const raw = det.label.toLowerCase().trim();
  return preferences.find((p) => {
    const pName = p.objectName.toLowerCase().trim();
    return (
      pName === norm ||
      pName === raw ||
      pName.includes(norm) ||
      norm.includes(pName) ||
      (norm === 'bag' && (pName.includes('backpack') || pName.includes('bag'))) ||
      (norm === 'shoes' && pName.includes('shoe')) ||
      (norm === 'scattered clothes' && (pName.includes('cloth') || pName.includes('laundry')))
    );
  });
}

function isZoneAlignedWithPreference(
  zoneKey: string,
  zoneLabel: string,
  preferredLocation: string,
  temporaryLocation?: string
): boolean {
  const targets = [preferredLocation, temporaryLocation || '']
    .map((s) => s.toLowerCase().trim())
    .filter(Boolean);

  for (const target of targets) {
    if (zoneKey === 'wall_shelf' && (target.includes('hook') || target.includes('wall') || target.includes('shelf') || target.includes('rack'))) {
      return true;
    }
    if (zoneKey === 'desk' && (target.includes('desk') || target.includes('table') || target.includes('study') || target.includes('organizer'))) {
      return true;
    }
    if (zoneKey === 'bed' && target.includes('bed')) {
      return true;
    }
    if (zoneKey === 'floor' && (target.includes('shoe rack') || target.includes('under bed') || target.includes('corner') || target.includes('floor'))) {
      return true;
    }
    if (zoneLabel.toLowerCase().includes(target)) {
      return true;
    }
  }
  return false;
}

function computeCalibratedDimension(
  applicable: boolean,
  rawScore: number,
  confidence: number,
  reason: string
): DimensionEvaluation {
  if (!applicable) {
    return {
      applicable: false,
      rawScore: 0,
      confidence: 0,
      weightedScore: 0,
      reason,
    };
  }
  const c = clamp(confidence, 0.25, 0.98);
  const s = clamp(rawScore, 0, 100);
  const weightedScore = clamp(Math.round(s * c + 75 * (1 - c)), 0, 100);
  return {
    applicable: true,
    rawScore: Math.round(s),
    confidence: Number(c.toFixed(2)),
    weightedScore,
    reason,
  };
}

function weightedGroupScore(
  dims: DimensionScoresMap,
  keys: DimensionKey[],
  weights: RoomWeights
): number {
  let totalW = 0;
  let sum = 0;
  for (const k of keys) {
    const d = dims[k];
    const w = weights[k] ?? 0;
    if (d.applicable && w > 0) {
      totalW += w;
      sum += d.weightedScore * w;
    }
  }
  if (totalW === 0) {
    const valid = keys.map((k) => dims[k]).filter((d) => d.applicable);
    if (valid.length === 0) return 82;
    return Math.round(valid.reduce((acc, d) => acc + d.weightedScore, 0) / valid.length);
  }
  return Math.round(sum / totalW);
}

export interface LocalAnalysisParams {
  roomName: string;
  roomType: RoomType;
  weights?: RoomWeights;
  preferences: Array<
    Pick<
      RoomPreference,
      'objectName' | 'category' | 'preferredLocation' | 'clothingStatus' | 'temporaryLocation'
    >
  >;
  detections: RawDetection[];
  telemetry: ImageTelemetry;
  surfaceSignals: SurfaceCleanlinessSignals;
  surfaceIssues?: VisibleIssuePayload[];
  bedSignals: BedConditionSignals;
  provenance: AnalysisProvenance;
}

export function buildLocalAnalysisResult(params: LocalAnalysisParams): AnalyzeRoomResponse {
  const {
    roomName,
    roomType,
    weights = DEFAULT_ROOM_WEIGHTS,
    preferences,
    detections,
    telemetry,
    surfaceSignals,
    surfaceIssues = [],
    bedSignals,
    provenance,
  } = params;

  const bedBox = detections.find((d) => d.label.toLowerCase() === 'bed')?.bbox;
  const deskBoxes = detections
    .filter((d) => ['dining table', 'desk'].includes(d.label.toLowerCase()))
    .map((d) => d.bbox);

  const analyzedObjects: AnalyzedObjectPayload[] = detections.slice(0, 35).map((det) => {
    const readableName = formatReadableObjectName(det.label);
    const norm = normalizeClassLabel(det.label);
    const { zoneLabel, zoneKey } = describeZone(det, bedBox, deskBoxes);
    const pref = matchPreference(det, preferences);

    let isMisplaced = false;
    let whyAttentionNeeded = '';
    let recommendedAction = '';
    let suggestedDestination = '';
    let matchedMemoryItem = '';
    let needsConfirmation = false;
    let condition = 'Detected cleanly';

    if (det.label.toLowerCase() === 'bed') {
      if (bedSignals.state === 'unmade') {
        isMisplaced = true;
        condition = 'Rumpled / items on bedding';
        whyAttentionNeeded = bedSignals.reason;
        recommendedAction = 'Clear any items from the bed and smooth out pillows and duvet.';
        suggestedDestination = 'Arranged bed zone';
      } else if (bedSignals.state === 'partially_rumpled') {
        condition = 'Mostly tidy, slight folds';
      } else {
        condition = 'Neatly arranged';
      }
    } else if (pref) {
      matchedMemoryItem = pref.objectName;
      suggestedDestination = pref.preferredLocation;
      const aligned = isZoneAlignedWithPreference(
        zoneKey,
        zoneLabel,
        pref.preferredLocation,
        pref.temporaryLocation
      );
      if (!aligned) {
        isMisplaced = true;
        condition = `Currently in ${zoneLabel}`;
        whyAttentionNeeded = `Room Memory assigns ${pref.objectName} to "${pref.preferredLocation}", not ${zoneLabel}.`;
        recommendedAction = `Relocate ${readableName.toLowerCase()} to ${pref.preferredLocation}.`;
      } else {
        condition = 'Aligned with Room Memory';
      }
    } else {
      // Evidence-backed placement heuristics when no Room Memory entry exists yet
      if (zoneKey === 'bed' && ['backpack', 'bag', 'shoes', 'laptop', 'cup', 'bottle', 'tangled cables'].includes(norm)) {
        isMisplaced = true;
        needsConfirmation = true;
        condition = 'Resting on bed';
        whyAttentionNeeded = `${readableName} is sitting on top of the bed instead of a dedicated hook, rack, or desk.`;
        suggestedDestination = norm === 'shoes' ? 'Shoe rack' : norm === 'backpack' || norm === 'bag' ? 'Wall hook or shelf' : 'Desk organizer';
        recommendedAction = `Move ${readableName.toLowerCase()} off the bed to ${suggestedDestination}.`;
      } else if (zoneKey === 'floor' && ['backpack', 'bag', 'shoes', 'scattered clothes', 'jacket', 'bottle', 'cup', 'book'].includes(norm)) {
        isMisplaced = true;
        needsConfirmation = true;
        condition = 'On floor walkway';
        whyAttentionNeeded = `${readableName} is on the floor and can clutter walkways.`;
        suggestedDestination =
          norm === 'shoes'
            ? 'Designated shoe rack'
            : norm.includes('cloth') || norm === 'jacket'
              ? 'Wardrobe or laundry basket'
              : norm === 'book'
                ? 'Bookshelf'
                : 'Wall hook or storage bin';
        recommendedAction = `Pick up ${readableName.toLowerCase()} from floor and place in ${suggestedDestination}.`;
      } else if (norm === 'tangled cables') {
        isMisplaced = true;
        condition = 'Loose / tangled cords';
        whyAttentionNeeded = 'Unbundled cables create visual desk clutter.';
        suggestedDestination = 'Cable organizer or charger drawer';
        recommendedAction = 'Coil and secure loose cables inside a drawer or cable clip.';
      }
    }

    return {
      name: readableName,
      category: det.category,
      locationInImage: zoneLabel,
      bbox: det.bbox,
      confidence: Number(clamp(det.confidence, 0.1, 1).toFixed(2)),
      condition,
      isMisplaced,
      whyAttentionNeeded,
      recommendedAction,
      suggestedDestination,
      matchedMemoryItem,
      needsConfirmation,
    };
  });

  const visibleCleanlinessIssues: VisibleIssuePayload[] = [...surfaceIssues];
  if (telemetry.estimatedBlur) {
    visibleCleanlinessIssues.push({
      issue: 'Soft focus reduced fine dust/stain visibility',
      location: 'Full frame',
      severity: 'low',
      confidence: 0.72,
      recommendedAction: 'Hold steady or increase room lighting on next scan for sharper surface inspection.',
    });
  }

  // Calibrate confidence based on lighting & blur telemetry
  const lightConfMultiplier =
    telemetry.lightingAndClarity === 'good' ? 0.92 : telemetry.lightingAndClarity === 'moderate' ? 0.8 : 0.62;
  const detAvgConf =
    detections.length > 0
      ? detections.reduce((s, d) => s + d.confidence, 0) / detections.length
      : 0.68;
  const baseConfidence = clamp(Number((detAvgConf * 0.55 + lightConfMultiplier * 0.45).toFixed(2)), 0.35, 0.95);

  const misplacedObjs = analyzedObjects.filter((o) => o.isMisplaced);
  const floorItemsCount = analyzedObjects.filter((o) =>
    o.locationInImage.toLowerCase().includes('floor')
  ).length;

  const floorRaw = clamp(
    94 - floorItemsCount * 12 - surfaceSignals.anomalyRegions.length * 9 - surfaceSignals.floorZoneClutterRatio * 20,
    25,
    98
  );
  const bedRaw = !bedSignals.bedDetected
    ? 0
    : bedSignals.state === 'neat'
      ? 92
      : bedSignals.state === 'partially_rumpled'
        ? 75
        : 48;
  const placementRaw = clamp(
    93 - misplacedObjs.length * 10 + (analyzedObjects.length > 0 ? Math.min(5, (analyzedObjects.length - misplacedObjs.length) * 1.5) : 0),
    30,
    97
  );
  const hasDesk = deskBoxes.length > 0 || roomType === 'study_room' || roomType === 'workspace';
  const deskClutterCount = analyzedObjects.filter(
    (o) =>
      o.locationInImage.toLowerCase().includes('desk') &&
      (o.isMisplaced || ['Cup', 'Bottle', 'Bowl', 'Tangled Cables'].includes(o.name))
  ).length;
  const workspaceRaw = clamp(92 - deskClutterCount * 11 - surfaceSignals.deskZoneClutterRatio * 18, 30, 97);

  const highSeverityIssues = visibleCleanlinessIssues.filter((i) => i.severity === 'high').length;
  const medSeverityIssues = visibleCleanlinessIssues.filter((i) => i.severity === 'medium').length;
  const surfaceRaw = clamp(
    93 -
      highSeverityIssues * 16 -
      medSeverityIssues * 10 -
      Math.max(0, surfaceSignals.surfacePatchVariance - 26) * 0.45,
    30,
    97
  );
  const wasteItems = analyzedObjects.filter(
    (o) => o.category === 'waste_cleaning' || ['Bottle', 'Cup'].includes(o.name)
  ).length;
  const wasteRaw = clamp(94 - wasteItems * 9 - highSeverityIssues * 10, 35, 97);
  const hasStorageCues = analyzedObjects.some((o) => ['Book', 'Shoes', 'Backpack'].includes(o.name));
  const storageRaw = clamp(
    90 - analyzedObjects.filter((o) => ['Book', 'Shoes', 'Backpack'].includes(o.name) && o.isMisplaced).length * 14,
    35,
    96
  );

  const dimensionScores: DimensionScoresMap = {
    floorOrganization: computeCalibratedDimension(
      true,
      floorRaw,
      baseConfidence,
      floorItemsCount > 0 || surfaceSignals.anomalyRegions.length > 0
        ? `Detected ${floorItemsCount} floor items and ${surfaceSignals.anomalyRegions.length} floor texture anomalies.`
        : 'Visible floor walkway appears open with low clutter variance.'
    ),
    bedArrangement: computeCalibratedDimension(
      bedSignals.bedDetected,
      bedRaw,
      bedSignals.bedDetected ? bedSignals.confidence : 0,
      bedSignals.reason
    ),
    objectPlacement: computeCalibratedDimension(
      true,
      placementRaw,
      baseConfidence,
      analyzedObjects.length > 0
        ? `${analyzedObjects.length - misplacedObjs.length} of ${analyzedObjects.length} detected items appear properly placed.`
        : 'Few distinct items stood out in this angle; verify placement visually.'
    ),
    workspaceOrganization: computeCalibratedDimension(
      hasDesk,
      workspaceRaw,
      hasDesk ? baseConfidence : 0,
      hasDesk
        ? deskClutterCount > 0
          ? `${deskClutterCount} desk items or drinkware pieces could be tidied.`
          : 'Desk and workspace surfaces look well ordered.'
        : 'No primary study desk visible in this frame.'
    ),
    surfaceCleanliness: computeCalibratedDimension(
      true,
      surfaceRaw,
      baseConfidence * 0.92,
      visibleCleanlinessIssues.length > 0
        ? `Surface scan flagged ${visibleCleanlinessIssues.length} spot${visibleCleanlinessIssues.length === 1 ? '' : 's'} worth checking.`
        : 'Exposed floor and tabletop surfaces look neat and clear.'
    ),
    wasteManagement: computeCalibratedDimension(
      true,
      wasteRaw,
      baseConfidence * 0.9,
      wasteItems > 0
        ? `${wasteItems} bottle/cup containers visible; verify none belong in trash or kitchen.`
        : 'No visible overflowing waste or stray bottles/trash items detected.'
    ),
    storageOrganization: computeCalibratedDimension(
      hasStorageCues,
      storageRaw,
      hasStorageCues ? baseConfidence * 0.88 : 0,
      hasStorageCues
        ? 'Evaluated visible books, bags, or footwear alignment against storage zones.'
        : 'Primary shelves and wardrobes are outside or closed in this camera frame.'
    ),
  };

  const cleanlinessScore = weightedGroupScore(
    dimensionScores,
    ['surfaceCleanliness', 'wasteManagement'],
    weights
  );
  const organizationScore = weightedGroupScore(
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
  const overallScore = weightedGroupScore(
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

  // Build prioritized deterministic recommendations (3 to 7)
  const recommendations: RecommendedTaskPayload[] = [];
  const seenTitles = new Set<string>();
  const pushRec = (rec: RecommendedTaskPayload) => {
    const key = rec.title.toLowerCase();
    if (!seenTitles.has(key) && recommendations.length < 7) {
      seenTitles.add(key);
      recommendations.push(rec);
    }
  };

  for (const iss of visibleCleanlinessIssues.filter((i) => i.severity !== 'low')) {
    pushRec({
      title: `Surface Check: ${iss.location}`,
      problem: iss.issue,
      location: iss.location,
      reason: 'Maintaining clear, stain-free surfaces keeps cleanliness high and dust low.',
      action: iss.recommendedAction,
      suggestedDestination: 'Kitchen / waste bin / clean wipe',
      relatedObjectName: '',
      priority: 1,
      priorityLabel: 'hygiene',
      estimatedMinutes: 3,
    });
  }

  for (const obj of misplacedObjs) {
    const pLabel: PriorityLabel =
      obj.locationInImage.toLowerCase().includes('floor')
        ? 'safety'
        : obj.name === 'Bed' || obj.category === 'clothing'
          ? 'bed_clothes'
          : obj.locationInImage.toLowerCase().includes('desk')
            ? 'workspace'
            : 'misplaced';
    const rank = pLabel === 'safety' ? 2 : pLabel === 'misplaced' ? 3 : pLabel === 'bed_clothes' ? 4 : 5;

    pushRec({
      title:
        obj.name === 'Bed'
          ? 'Arrange Bedding & Clear Bed Surface'
          : `Relocate ${obj.name}${obj.suggestedDestination ? ` to ${obj.suggestedDestination}` : ''}`,
      problem: obj.whyAttentionNeeded || `${obj.name} is outside its expected zone.`,
      location: obj.locationInImage,
      reason: obj.matchedMemoryItem
        ? `Matches your saved Room Memory for ${obj.matchedMemoryItem}.`
        : 'Returning items to designated zones keeps floors and furniture clear.',
      action: obj.recommendedAction || `Place ${obj.name.toLowerCase()} neatly in ${obj.suggestedDestination || 'storage'}.`,
      suggestedDestination: obj.suggestedDestination || 'Assigned storage spot',
      relatedObjectName: obj.name,
      priority: rank,
      priorityLabel: pLabel,
      estimatedMinutes: obj.name === 'Bed' ? 4 : 2,
    });
  }

  // Always include practical maintenance suggestions if under 3 items
  const maintenancePool: RecommendedTaskPayload[] = [
    {
      title: 'Quick Daily Surface Wipe & Dust Check',
      problem: 'Routine prevention of dust on visible desks and ledges',
      location: `${roomName} tabletops`,
      reason: 'A 2-minute daily wipe keeps visible surface cleanliness consistently above 90%.',
      action: 'Wipe primary flat surfaces with a microfiber cloth.',
      suggestedDestination: 'Clean clear surface',
      relatedObjectName: '',
      priority: 6,
      priorityLabel: 'minor',
      estimatedMinutes: 2,
    },
    {
      title: 'Floor Perimeter & Walkway Verification',
      problem: 'Keep pathways free of shoes, cords, or bags',
      location: 'Main floor walkway',
      reason: 'Keeping the floor clear prevents clutter buildup and simplifies vacuuming.',
      action: 'Verify shoes, bags, and loose cords stay on racks or shelves.',
      suggestedDestination: 'Assigned racks & hooks',
      relatedObjectName: '',
      priority: 6,
      priorityLabel: 'minor',
      estimatedMinutes: 2,
    },
    {
      title:
        roomType === 'bedroom'
          ? 'Morning Linen & Pillow Reset'
          : 'End-of-Session Desk & Cord Reset',
      problem: 'Preserve tidy visual anchor points across scans',
      location: roomType === 'bedroom' ? 'Bed & nightstand' : 'Primary desk',
      reason: 'Tidying the largest focal furniture piece lifts overall room order immediately.',
      action:
        roomType === 'bedroom'
          ? 'Smooth duvet folds and align pillows neatly.'
          : 'Stack notebooks, clear mugs, and bundle charging cables.',
      suggestedDestination: roomType === 'bedroom' ? 'Bed zone' : 'Desk organizer',
      relatedObjectName: '',
      priority: 6,
      priorityLabel: roomType === 'bedroom' ? 'bed_clothes' : 'workspace',
      estimatedMinutes: 3,
    },
  ];
  for (const extra of maintenancePool) {
    if (recommendations.length >= 3) break;
    pushRec(extra);
  }

  recommendations.sort((a, b) => a.priority - b.priority);

  const uncertaintyNotes: string[] = [];
  if (provenance.geminiSkippedReason) {
    uncertaintyNotes.push(provenance.geminiSkippedReason);
  }
  if (telemetry.lightingAndClarity === 'low') {
    uncertaintyNotes.push(
      'Low lighting or soft focus reduced fine surface visibility; brighter light will improve scan detail.'
    );
  }

  const summary =
    `RoomSense inspected ${roomName} (${analyzedObjects.length} item${analyzedObjects.length === 1 ? '' : 's'} detected, ${misplacedObjs.length} placement check${misplacedObjs.length === 1 ? '' : 's'}). ` +
    `Cleanliness score ${cleanlinessScore}/100 and Organization score ${organizationScore}/100 based on visible floor/desk zones, ${bedSignals.bedDetected ? `bed state (${bedSignals.state.replace('_', ' ')}), ` : ''}and your Room Memory rules.`;

  return {
    summary,
    lightingAndClarity: telemetry.lightingAndClarity,
    uncertaintyNotes,
    overallScore,
    cleanlinessScore,
    organizationScore,
    confidence: baseConfidence,
    dimensionScores,
    detectedObjects: analyzedObjects,
    visibleCleanlinessIssues,
    recommendations,
  };
}
