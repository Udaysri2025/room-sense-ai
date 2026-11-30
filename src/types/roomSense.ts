export type RoomType =
  | 'bedroom'
  | 'living_room'
  | 'study_room'
  | 'kitchen'
  | 'bathroom'
  | 'workspace'
  | 'custom';

export type ObjectCategory =
  | 'clothing'
  | 'personal_belongings'
  | 'study_workspace'
  | 'furniture'
  | 'waste_cleaning'
  | 'household_other';

export type DimensionKey =
  | 'floorOrganization'
  | 'bedArrangement'
  | 'objectPlacement'
  | 'workspaceOrganization'
  | 'surfaceCleanliness'
  | 'wasteManagement'
  | 'storageOrganization';

export type PriorityLabel =
  | 'hygiene'
  | 'safety'
  | 'misplaced'
  | 'bed_clothes'
  | 'workspace'
  | 'minor';

export type TaskStatus =
  | 'pending'
  | 'completed'
  | 'skipped'
  | 'not_applicable'
  | 'incorrect';

export type ObjectFeedback = 'none' | 'confirmed' | 'incorrect' | 'temporary';

export interface RoomWeights {
  floorOrganization: number;
  bedArrangement: number;
  objectPlacement: number;
  workspaceOrganization: number;
  surfaceCleanliness: number;
  wasteManagement: number;
  storageOrganization: number;
}

export const DEFAULT_ROOM_WEIGHTS: RoomWeights = {
  floorOrganization: 15,
  bedArrangement: 15,
  objectPlacement: 20,
  workspaceOrganization: 10,
  surfaceCleanliness: 15,
  wasteManagement: 15,
  storageOrganization: 10,
};

export const DIMENSION_LABELS: Record<DimensionKey, { label: string; group: 'cleanliness' | 'organization' }> = {
  floorOrganization: { label: 'Floor Organization', group: 'organization' },
  bedArrangement: { label: 'Bed Arrangement', group: 'organization' },
  objectPlacement: { label: 'Object Placement', group: 'organization' },
  workspaceOrganization: { label: 'Workspace Organization', group: 'organization' },
  surfaceCleanliness: { label: 'Surface Cleanliness', group: 'cleanliness' },
  wasteManagement: { label: 'Waste Management', group: 'cleanliness' },
  storageOrganization: { label: 'Storage Organization', group: 'organization' },
};

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  bedroom: 'Bedroom',
  living_room: 'Living Room',
  study_room: 'Study Room',
  kitchen: 'Kitchen',
  bathroom: 'Bathroom',
  workspace: 'Workspace',
  custom: 'Custom Space',
};

export const CATEGORY_LABELS: Record<ObjectCategory, string> = {
  clothing: 'Clothing',
  personal_belongings: 'Personal Belongings',
  study_workspace: 'Study & Workspace',
  furniture: 'Furniture',
  waste_cleaning: 'Waste & Cleaning',
  household_other: 'Household Items',
};

export const PRIORITY_LABELS: Record<PriorityLabel, { label: string; rank: number }> = {
  hygiene: { label: 'Hygiene & Waste', rank: 1 },
  safety: { label: 'Safety & Obstruction', rank: 2 },
  misplaced: { label: 'Misplaced Item', rank: 3 },
  bed_clothes: { label: 'Bed & Clothing', rank: 4 },
  workspace: { label: 'Workspace', rank: 5 },
  minor: { label: 'Visual Polish', rank: 6 },
};

export const FIELD_LIMITS = {
  displayNameMax: 100,
  roomNameMax: 80,
  roomDescMax: 300,
  objectNameMax: 100,
  locationMax: 160,
  notesMax: 300,
  summaryMax: 1000,
  taskTitleMax: 140,
  taskActionMax: 300,
  thumbnailMax: 450000,
} as const;

export interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

export interface DimensionEvaluation {
  applicable: boolean;
  rawScore: number;
  confidence: number;
  weightedScore: number;
  reason: string;
}

export type DimensionScoresMap = Record<DimensionKey, DimensionEvaluation>;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  theme: 'light' | 'dark';
  language: string;
  aiDetailLevel: 'concise' | 'balanced' | 'detailed';
  autoSavePhotos: boolean;
  notificationsEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Room {
  id: string;
  userId: string;
  name: string;
  type: RoomType;
  description: string;
  latestOverallScore?: number;
  latestCleanlinessScore?: number;
  latestOrganizationScore?: number;
  scanCount: number;
  weights: RoomWeights;
  lastScannedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomPreference {
  id: string;
  userId: string;
  roomId: string;
  objectName: string;
  category: ObjectCategory;
  preferredLocation: string;
  storageType?: string;
  frequency: 'daily' | 'occasional' | 'seasonal';
  clothingStatus: 'clean' | 'laundry' | 'not_applicable';
  temporaryLocation?: string;
  notes?: string;
  confirmedByUser: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomScan {
  id: string;
  userId: string;
  roomId: string;
  roomName: string;
  sourceType: 'camera' | 'upload';
  photoSaved: boolean;
  thumbnailDataUrl?: string;
  summary: string;
  lightingAndClarity: 'good' | 'moderate' | 'low';
  overallScore: number;
  cleanlinessScore: number;
  organizationScore: number;
  confidence: number;
  detectedObjectsCount: number;
  misplacedCount: number;
  issueCount: number;
  dimensionScores: DimensionScoresMap;
  uncertaintyNotes?: string[];
  createdAt?: unknown;
}

export interface DetectedObjectRecord {
  id: string;
  userId: string;
  roomId: string;
  scanId: string;
  name: string;
  category: ObjectCategory;
  locationInImage: string;
  bbox: BoundingBox;
  confidence: number;
  condition: string;
  isMisplaced: boolean;
  whyAttentionNeeded: string;
  recommendedAction: string;
  suggestedDestination: string;
  needsConfirmation: boolean;
  userFeedback: ObjectFeedback;
  createdAt?: unknown;
}

export interface CleaningTask {
  id: string;
  userId: string;
  roomId: string;
  scanId: string;
  title: string;
  problem: string;
  location: string;
  reason: string;
  action: string;
  suggestedDestination: string;
  relatedObjectName?: string;
  priority: number;
  priorityLabel: PriorityLabel;
  estimatedMinutes: number;
  status: TaskStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProgressRecord {
  id: string;
  userId: string;
  roomId: string;
  dateKey: string;
  overallScore: number;
  cleanlinessScore: number;
  organizationScore: number;
  tasksCompleted: number;
  scansCompleted: number;
  createdAt?: unknown;
}

export interface AnalyzedObjectPayload {
  name: string;
  category: ObjectCategory;
  locationInImage: string;
  bbox: BoundingBox;
  confidence: number;
  condition: string;
  isMisplaced: boolean;
  whyAttentionNeeded: string;
  recommendedAction: string;
  suggestedDestination: string;
  matchedMemoryItem: string;
  needsConfirmation: boolean;
}

export interface VisibleIssuePayload {
  issue: string;
  location: string;
  severity: 'low' | 'medium' | 'high';
  confidence: number;
  recommendedAction: string;
}

export interface RecommendedTaskPayload {
  title: string;
  problem: string;
  location: string;
  reason: string;
  action: string;
  suggestedDestination: string;
  relatedObjectName: string;
  priority: number;
  priorityLabel: PriorityLabel;
  estimatedMinutes: number;
}

export interface AnalyzeRoomResponse {
  summary: string;
  lightingAndClarity: 'good' | 'moderate' | 'low';
  uncertaintyNotes: string[];
  overallScore: number;
  cleanlinessScore: number;
  organizationScore: number;
  confidence: number;
  dimensionScores: DimensionScoresMap;
  detectedObjects: AnalyzedObjectPayload[];
  visibleCleanlinessIssues: VisibleIssuePayload[];
  recommendations: RecommendedTaskPayload[];
}

export interface CompareScansResponse {
  initialOverallScore: number;
  updatedOverallScore: number;
  overallDelta: number;
  cleanlinessDelta: number;
  organizationDelta: number;
  improvementPercentage: number;
  relocatedItems: string[];
  remainingIssues: string[];
  perspectiveWarning: string | null;
  comparisonSummary: string;
}
