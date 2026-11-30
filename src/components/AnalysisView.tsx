import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkPlus,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  HelpCircle,
  MapPin,
  Pencil,
  ThumbsDown,
  Trash2,
  X,
} from 'lucide-react';
import { useRoomSenseData } from '../hooks/useRoomSenseData';
import { formatTimestamp } from '../lib/imageUtils';
import {
  CATEGORY_LABELS,
  DIMENSION_LABELS,
  DetectedObjectRecord,
  DimensionKey,
  PRIORITY_LABELS,
  RoomScan,
  TaskStatus,
} from '../types/roomSense';

interface AnalysisViewProps {
  scanId: string;
  ephemeralImageUrl?: string | null;
  onBack: () => void;
  onRescanRoom: (roomId: string) => void;
  onOpenMemory: (roomId: string) => void;
}

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  scanId,
  ephemeralImageUrl,
  onBack,
  onRescanRoom,
  onOpenMemory,
}) => {
  const {
    scans,
    detectedObjects,
    tasks,
    preferences,
    updateDetectedObjectFeedback,
    addPreference,
    updateTaskStatus,
    editTaskDetails,
    deleteScanPhoto,
  } = useRoomSenseData();

  const scan: RoomScan | undefined = useMemo(
    () => scans.find((s) => s.id === scanId),
    [scans, scanId]
  );

  const scanObjects = useMemo(
    () => detectedObjects.filter((o) => o.scanId === scanId),
    [detectedObjects, scanId]
  );

  const scanTasks = useMemo(
    () => tasks.filter((t) => t.scanId === scanId).sort((a, b) => a.priority - b.priority),
    [tasks, scanId]
  );

  const [selectedObjId, setSelectedObjId] = useState<string | null>(null);
  const [memoryPromptObj, setMemoryPromptObj] = useState<DetectedObjectRecord | null>(null);
  const [memoryLocationInput, setMemoryLocationInput] = useState('');
  const [savingMemory, setSavingMemory] = useState(false);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAction, setEditAction] = useState('');
  const [editDest, setEditDest] = useState('');
  const [showBoxes, setShowBoxes] = useState(true);

  if (!scan) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Loading scan analysis...
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] text-sm font-medium cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const displayImage = scan.thumbnailDataUrl || ephemeralImageUrl || null;
  const selectedObj = scanObjects.find((o) => o.id === selectedObjId) || scanObjects[0] || null;
  const userVisibleNotes = (scan.uncertaintyNotes || []).filter(
    (note) =>
      !note.startsWith('Engine:') &&
      !note.includes('Pretrained COCO') &&
      !note.includes('luma=') &&
      !note.includes('ONNX')
  );

  const openSaveToMemoryModal = (obj: DetectedObjectRecord) => {
    setMemoryPromptObj(obj);
    setMemoryLocationInput(obj.suggestedDestination || obj.locationInImage || '');
  };

  const confirmSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memoryPromptObj || !memoryLocationInput.trim()) return;
    setSavingMemory(true);
    try {
      await addPreference({
        roomId: scan.roomId,
        objectName: memoryPromptObj.name,
        category: memoryPromptObj.category,
        preferredLocation: memoryLocationInput.trim(),
        confirmedByUser: true,
      });
      await updateDetectedObjectFeedback(memoryPromptObj.id, {
        userFeedback: 'confirmed',
        suggestedDestination: memoryLocationInput.trim(),
        needsConfirmation: false,
      });
      setMemoryPromptObj(null);
    } finally {
      setSavingMemory(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-8">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] hover:bg-slate-50 dark:hover:bg-[#161F33] shrink-0 cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold text-[#080E20] dark:text-white truncate">
              {scan.roomName} · Scan Report
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
              {formatTimestamp(scan.createdAt)} · Lighting: {scan.lightingAndClarity} · Confidence{' '}
              <span className="font-mono-tabular">{Math.round(scan.confidence * 100)}%</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenMemory(scan.roomId)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer"
          >
            Room Memory ({preferences.filter((p) => p.roomId === scan.roomId).length})
          </button>
          <button
            type="button"
            onClick={() => onRescanRoom(scan.roomId)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Rescan to Compare</span>
          </button>
        </div>
      </div>

      {/* Separated Scores Banner */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Overall Room Score</div>
          <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono-tabular text-[#080E20] dark:text-white">
            {scan.overallScore}
            <span className="text-sm font-normal text-slate-400">/100</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Visible room score
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Cleanliness Accuracy</div>
          <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono-tabular text-[#06B6D4] dark:text-[#22D3EE]">
            {scan.cleanlinessScore}
            <span className="text-sm font-normal text-slate-400">%</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {scan.issueCount} surface {scan.issueCount === 1 ? 'issue' : 'issues'}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Organization Score</div>
          <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono-tabular roomsense-gradient-text">
            {scan.organizationScore}
            <span className="text-sm font-normal text-slate-400">%</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {scan.misplacedCount} misplaced of {scan.detectedObjectsCount}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Action Progress</div>
          <div className="mt-1 text-2xl sm:text-3xl font-bold font-mono-tabular text-[#080E20] dark:text-white">
            {scanTasks.filter((t) => t.status === 'completed').length}
            <span className="text-sm font-normal text-slate-400">/{scanTasks.length}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Completed actions
          </div>
        </div>
      </div>

      {/* Main Image + Bounding Boxes + Selected Object Inspector */}
      <div className="grid lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-7 min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">Detected Objects &amp; Spatial Map</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBoxes((prev) => !prev)}
                className="px-3 py-1 rounded-lg bg-[#F5F7FB] dark:bg-[#070B14] text-xs font-medium cursor-pointer"
              >
                {showBoxes ? 'Hide Boxes' : 'Show Boxes'}
              </button>
              {scan.photoSaved && scan.thumbnailDataUrl && (
                <button
                  type="button"
                  onClick={() => deleteScanPhoto(scan.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Photo</span>
                </button>
              )}
            </div>
          </div>

          {displayImage ? (
            <div className="relative bg-[#080E20] flex items-center justify-center overflow-hidden">
              <div className="relative inline-block w-full overflow-hidden">
                <img
                  src={displayImage}
                  alt={`Analyzed view of ${scan.roomName}`}
                  className="w-full h-auto block max-h-[520px] object-contain mx-auto"
                />
                {showBoxes &&
                  scanObjects.map((obj) => {
                    const top = obj.bbox.ymin / 10;
                    const left = obj.bbox.xmin / 10;
                    const height = Math.max(2, (obj.bbox.ymax - obj.bbox.ymin) / 10);
                    const width = Math.max(2, (obj.bbox.xmax - obj.bbox.xmin) / 10);
                    const isSelected = selectedObj?.id === obj.id;
                    const labelInsideTop = top < 8;
                    const alignRight = left > 62;
                    const boxColor =
                      obj.userFeedback === 'incorrect'
                        ? 'border-slate-400/60'
                        : obj.isMisplaced
                          ? 'border-[#F5B942]'
                          : 'border-[#06B6D4]';

                    return (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => setSelectedObjId(obj.id)}
                        style={{
                          top: `${top}%`,
                          left: `${left}%`,
                          width: `${width}%`,
                          height: `${height}%`,
                        }}
                        className={`absolute border-2 rounded-md transition-all cursor-pointer ${boxColor} ${
                          isSelected ? 'ring-2 ring-[#2563EB] bg-[#2563EB]/20 z-20' : 'hover:bg-white/10 z-10'
                        }`}
                        title={`${obj.name} (${Math.round(obj.confidence * 100)}%)`}
                      >
                        <span
                          className={`absolute ${labelInsideTop ? 'top-0.5' : '-top-5'} ${
                            alignRight ? 'right-0' : 'left-0'
                          } max-w-[130px] truncate px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap shadow ${
                            obj.isMisplaced
                              ? 'bg-[#F5B942] text-[#080E20]'
                              : 'bg-[#080E20]/90 text-white'
                          }`}
                        >
                          {obj.name}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ) : (
            <div className="p-8 sm:p-10 text-center bg-[#F5F7FB] dark:bg-[#070B14]">
              <p className="text-sm font-medium text-[#080E20] dark:text-white">
                Photo-free scan record
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                The image was not stored per your privacy choice. Scores, object metadata, and cleaning tasks remain available below.
              </p>
            </div>
          )}

          <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-[#1E293B] space-y-3">
            <p className="text-sm text-[#080E20] dark:text-slate-200 leading-relaxed break-words">
              {scan.summary}
            </p>
            {userVisibleNotes.length > 0 && (
              <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#070B14] p-3.5 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <div className="font-medium text-[#080E20] dark:text-white flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <span>Scan Tips &amp; Visibility</span>
                </div>
                {userVisibleNotes.map((note) => (
                  <p key={note} className="break-words">· {note}</p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Selected Object Inspector + Object Selector List */}
        <div className="lg:col-span-5 min-w-0 space-y-5">
          {selectedObj && (
            <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {CATEGORY_LABELS[selectedObj.category]} · {Math.round(selectedObj.confidence * 100)}% confidence
                  </div>
                  <h2 className="text-lg font-bold text-[#080E20] dark:text-white mt-0.5 break-words">
                    {selectedObj.name}
                  </h2>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 ${
                    selectedObj.isMisplaced
                      ? 'bg-[#F5B942]/15 text-amber-700 dark:text-[#F5B942]'
                      : 'bg-[#06B6D4]/15 text-cyan-700 dark:text-[#22D3EE]'
                  }`}
                >
                  {selectedObj.isMisplaced ? 'Needs Placement' : 'Aligned'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="min-w-0 rounded-xl bg-[#F5F7FB] dark:bg-[#070B14] p-3">
                  <div className="text-slate-400">Detected Location</div>
                  <div className="font-medium mt-0.5 break-words">{selectedObj.locationInImage}</div>
                </div>
                <div className="min-w-0 rounded-xl bg-[#F5F7FB] dark:bg-[#070B14] p-3">
                  <div className="text-slate-400">Observed Condition</div>
                  <div className="font-medium mt-0.5 break-words">{selectedObj.condition}</div>
                </div>
              </div>

              {selectedObj.whyAttentionNeeded && (
                <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  <span className="font-semibold text-[#080E20] dark:text-white">Observation: </span>
                  {selectedObj.whyAttentionNeeded}
                </div>
              )}

              {selectedObj.suggestedDestination && (
                <div className="rounded-xl bg-[#2563EB]/8 dark:bg-[#2563EB]/15 border border-[#2563EB]/20 p-3.5 text-xs">
                  <div className="font-semibold text-[#4F46E5] dark:text-[#67E8F9] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Suggested Destination: {selectedObj.suggestedDestination}</span>
                  </div>
                  <p className="mt-1 text-[#080E20] dark:text-slate-200">
                    {selectedObj.recommendedAction}
                  </p>
                </div>
              )}

              {/* Feedback & Room Memory Confirmation Controls */}
              <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openSaveToMemoryModal(selectedObj)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save to Room Memory</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDetectedObjectFeedback(selectedObj.id, {
                      userFeedback: 'temporary',
                      isMisplaced: false,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Temporary Spot</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDetectedObjectFeedback(selectedObj.id, {
                      userFeedback: 'incorrect',
                      isMisplaced: false,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                  <span>Challenge / Incorrect</span>
                </button>
              </div>
            </div>
          )}

          {/* Detected Objects List */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E293B] text-sm font-semibold">
              All Recognized Items ({scanObjects.length})
            </div>
            <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E293B]">
              {scanObjects.map((obj) => (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => setSelectedObjId(obj.id)}
                  className={`w-full px-5 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#161F33] transition-colors cursor-pointer ${
                    selectedObj?.id === obj.id ? 'bg-[#2563EB]/8 dark:bg-[#2563EB]/15' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#080E20] dark:text-white truncate">
                      {obj.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {CATEGORY_LABELS[obj.category]} · {obj.locationInImage}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      obj.userFeedback === 'incorrect'
                        ? 'text-slate-400 line-through'
                        : obj.isMisplaced
                          ? 'text-amber-600 dark:text-[#F5B942]'
                          : 'text-[#06B6D4] dark:text-[#22D3EE]'
                    }`}
                  >
                    {obj.userFeedback === 'incorrect'
                      ? 'Dismissed'
                      : obj.isMisplaced
                        ? 'Misplaced'
                        : 'Organized'}
                  </span>
                </button>
              ))}
              {scanObjects.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No individual objects recorded for this scan.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 7-Dimension Breakdown + Generated Cleaning Plan */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* 7 Dimensions */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#080E20] dark:text-white">
              7-Dimension Evaluation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Non-visible areas are ignored rather than penalized.
            </p>
          </div>

          <div className="space-y-3.5">
            {(Object.keys(DIMENSION_LABELS) as DimensionKey[]).map((key) => {
              const meta = DIMENSION_LABELS[key];
              const dim = scan.dimensionScores[key];
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#080E20] dark:text-white">
                      {meta.label}{' '}
                      <span className="text-slate-400 font-normal">· {meta.group}</span>
                    </span>
                    <span className="font-mono-tabular font-semibold">
                      {dim?.applicable ? `${dim.weightedScore}/100` : 'Not visible'}
                    </span>
                  </div>
                  {dim?.applicable && (
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#070B14] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          dim.weightedScore >= 80
                            ? 'roomsense-arc-line'
                            : dim.weightedScore >= 55
                              ? 'bg-[#F5B942]'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${dim.weightedScore}%` }}
                      />
                    </div>
                  )}
                  <p className="text-xs text-slate-500 dark:text-slate-400">{dim?.reason}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Prioritized Cleaning Actions */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#080E20] dark:text-white">
                Suggestions &amp; Maintenance Plan ({scanTasks.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Prioritized actions and habits to achieve and maintain a spotless, organized room.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
            {scanTasks.map((task) => {
              const isEditing = editingTaskId === task.id;
              return (
                <div key={task.id} className="p-5 space-y-2.5">
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm"
                      />
                      <input
                        type="text"
                        value={editAction}
                        onChange={(e) => setEditAction(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm"
                      />
                      <input
                        type="text"
                        value={editDest}
                        onChange={(e) => setEditDest(e.target.value)}
                        placeholder="Suggested destination"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await editTaskDetails(task.id, {
                              title: editTitle,
                              action: editAction,
                              suggestedDestination: editDest,
                            });
                            setEditingTaskId(null);
                          }}
                          className="px-3.5 py-1.5 rounded-lg roomsense-gradient-bg text-white text-xs font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTaskId(null)}
                          className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {PRIORITY_LABELS[task.priorityLabel]?.label || 'Action'} · {task.location} · ~{task.estimatedMinutes} min
                          </div>
                          <h3
                            className={`text-sm font-semibold mt-0.5 ${
                              task.status === 'completed'
                                ? 'line-through text-slate-400'
                                : 'text-[#080E20] dark:text-white'
                            }`}
                          >
                            {task.title}
                          </h3>
                        </div>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 capitalize shrink-0">
                          {task.status.replace('_', ' ')}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {task.reason} {task.suggestedDestination ? `→ Destination: ${task.suggestedDestination}` : ''}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateTaskStatus(
                              task.id,
                              task.status === 'completed' ? 'pending' : 'completed',
                              scan.roomId
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                            task.status === 'completed'
                              ? 'bg-[#06B6D4]/20 text-cyan-700 dark:text-[#22D3EE]'
                              : 'bg-[#080E20] dark:bg-white text-white dark:text-[#080E20]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{task.status === 'completed' ? 'Completed' : 'Mark Done'}</span>
                        </button>

                        {(['skipped', 'not_applicable', 'incorrect'] as TaskStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => updateTaskStatus(task.id, st, scan.roomId)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 hover:text-[#080E20] dark:hover:text-white cursor-pointer"
                          >
                            {st === 'skipped' ? 'Skip' : st === 'not_applicable' ? 'N/A' : 'Incorrect'}
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() => {
                            setEditingTaskId(task.id);
                            setEditTitle(task.title);
                            setEditAction(task.action);
                            setEditDest(task.suggestedDestination);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#080E20] dark:hover:text-white cursor-pointer"
                          aria-label="Edit task"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
            {scanTasks.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                <Check className="w-6 h-6 text-[#06B6D4] mx-auto mb-2" />
                No pressing cleaning or organization tasks detected in this view.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal to Save Object to Room Memory */}
      {memoryPromptObj && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/65 backdrop-blur-sm p-4">
          <form
            onSubmit={confirmSaveMemory}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-[#1E293B] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Confirm Room Memory Preference</h3>
              <button
                type="button"
                onClick={() => setMemoryPromptObj(null)}
                className="p-1 rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Future scans of <strong className="text-[#080E20] dark:text-white">{scan.roomName}</strong> will expect{' '}
              <strong className="text-[#080E20] dark:text-white">{memoryPromptObj.name}</strong> to be placed here:
            </p>
            <input
              type="text"
              required
              value={memoryLocationInput}
              onChange={(e) => setMemoryLocationInput(e.target.value)}
              placeholder="e.g. Shoe rack beside the door"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-[#F5B942]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Preferences are only saved when you confirm them.</span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMemoryPromptObj(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingMemory}
                className="px-4 py-2 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold cursor-pointer"
              >
                {savingMemory ? 'Saving...' : 'Save Preference'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
