import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { getTodayDateKey } from '../lib/imageUtils';
import {
  AnalyzeRoomResponse,
  CleaningTask,
  DEFAULT_ROOM_WEIGHTS,
  DetectedObjectRecord,
  FIELD_LIMITS,
  ObjectCategory,
  ObjectFeedback,
  ProgressRecord,
  Room,
  RoomPreference,
  RoomScan,
  RoomType,
  RoomWeights,
  TaskStatus,
} from '../types/roomSense';
import { useAuth } from './useAuth';

interface RoomSenseDataContextValue {
  rooms: Room[];
  preferences: RoomPreference[];
  scans: RoomScan[];
  detectedObjects: DetectedObjectRecord[];
  tasks: CleaningTask[];
  progressRecords: ProgressRecord[];
  loadingData: boolean;
  createRoom: (input: { name: string; type: RoomType; description: string; weights?: RoomWeights }) => Promise<string>;
  updateRoom: (roomId: string, patch: { name?: string; type?: RoomType; description?: string; weights?: RoomWeights }) => Promise<void>;
  deleteRoom: (roomId: string) => Promise<void>;
  addPreference: (input: {
    roomId: string;
    objectName: string;
    category: ObjectCategory;
    preferredLocation: string;
    storageType?: string;
    frequency?: 'daily' | 'occasional' | 'seasonal';
    clothingStatus?: 'clean' | 'laundry' | 'not_applicable';
    temporaryLocation?: string;
    notes?: string;
    confirmedByUser?: boolean;
  }) => Promise<string>;
  updatePreference: (
    prefId: string,
    patch: Partial<
      Pick<
        RoomPreference,
        'objectName' | 'category' | 'preferredLocation' | 'storageType' | 'frequency' | 'clothingStatus' | 'temporaryLocation' | 'notes' | 'confirmedByUser'
      >
    >
  ) => Promise<void>;
  deletePreference: (prefId: string) => Promise<void>;
  saveScanAnalysis: (input: {
    room: Room;
    sourceType: 'camera' | 'upload';
    photoSaved: boolean;
    thumbnailDataUrl?: string;
    analysis: AnalyzeRoomResponse;
  }) => Promise<string>;
  deleteScanPhoto: (scanId: string) => Promise<void>;
  deleteScan: (scanId: string) => Promise<void>;
  updateDetectedObjectFeedback: (
    objectId: string,
    patch: {
      userFeedback: ObjectFeedback;
      isMisplaced?: boolean;
      suggestedDestination?: string;
      needsConfirmation?: boolean;
    }
  ) => Promise<void>;
  updateTaskStatus: (taskId: string, status: TaskStatus, roomId?: string) => Promise<void>;
  editTaskDetails: (
    taskId: string,
    patch: { title: string; action: string; suggestedDestination: string }
  ) => Promise<void>;
  deleteAllUserData: () => Promise<void>;
}

const RoomSenseDataContext = createContext<RoomSenseDataContextValue | null>(null);

export const RoomSenseDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authReady } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [preferences, setPreferences] = useState<RoomPreference[]>([]);
  const [scans, setScans] = useState<RoomScan[]>([]);
  const [detectedObjects, setDetectedObjects] = useState<DetectedObjectRecord[]>([]);
  const [tasks, setTasks] = useState<CleaningTask[]>([]);
  const [progressRecords, setProgressRecords] = useState<ProgressRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !user.emailVerified) {
      setRooms([]);
      setPreferences([]);
      setScans([]);
      setDetectedObjects([]);
      setTasks([]);
      setProgressRecords([]);
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    const uid = user.uid;

    const unsubRooms = onSnapshot(
      query(collection(db, 'rooms'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Room));
        setRooms(items);
        setLoadingData(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
    );

    const unsubPrefs = onSnapshot(
      query(collection(db, 'room_preferences'), where('userId', '==', uid)),
      (snap) => {
        setPreferences(snap.docs.map((d) => ({ id: d.id, ...d.data() } as RoomPreference)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'room_preferences')
    );

    const unsubScans = onSnapshot(
      query(collection(db, 'room_scans'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as RoomScan));
        items.sort((a, b) => {
          const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setScans(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'room_scans')
    );

    const unsubObjects = onSnapshot(
      query(collection(db, 'detected_objects'), where('userId', '==', uid)),
      (snap) => {
        setDetectedObjects(snap.docs.map((d) => ({ id: d.id, ...d.data() } as DetectedObjectRecord)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'detected_objects')
    );

    const unsubTasks = onSnapshot(
      query(collection(db, 'cleaning_tasks'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CleaningTask));
        items.sort((a, b) => a.priority - b.priority);
        setTasks(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'cleaning_tasks')
    );

    const unsubProgress = onSnapshot(
      query(collection(db, 'progress_records'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ProgressRecord));
        items.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
        setProgressRecords(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'progress_records')
    );

    return () => {
      unsubRooms();
      unsubPrefs();
      unsubScans();
      unsubObjects();
      unsubTasks();
      unsubProgress();
    };
  }, [authReady, user]);

  const requireUid = () => {
    if (!user || !user.emailVerified) {
      throw new Error('Please sign in with a verified account.');
    }
    return user.uid;
  };

  const createRoom = async (input: {
    name: string;
    type: RoomType;
    description: string;
    weights?: RoomWeights;
  }) => {
    const uid = requireUid();
    const ref = doc(collection(db, 'rooms'));
    const path = `rooms/${ref.id}`;
    try {
      await setDoc(ref, {
        userId: uid,
        name: input.name.trim().slice(0, FIELD_LIMITS.roomNameMax),
        type: input.type,
        description: input.description.trim().slice(0, FIELD_LIMITS.roomDescMax),
        scanCount: 0,
        weights: input.weights ?? DEFAULT_ROOM_WEIGHTS,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateRoom = async (
    roomId: string,
    patch: { name?: string; type?: RoomType; description?: string; weights?: RoomWeights }
  ) => {
    requireUid();
    const path = `rooms/${roomId}`;
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) cleanPatch.name = patch.name.trim().slice(0, FIELD_LIMITS.roomNameMax);
    if (patch.type !== undefined) cleanPatch.type = patch.type;
    if (patch.description !== undefined) cleanPatch.description = patch.description.trim().slice(0, FIELD_LIMITS.roomDescMax);
    if (patch.weights !== undefined) cleanPatch.weights = patch.weights;
    try {
      await updateDoc(doc(db, 'rooms', roomId), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteRoom = async (roomId: string) => {
    requireUid();
    try {
      const batch = writeBatch(db);
      preferences.filter((p) => p.roomId === roomId).forEach((p) => batch.delete(doc(db, 'room_preferences', p.id)));
      detectedObjects.filter((o) => o.roomId === roomId).forEach((o) => batch.delete(doc(db, 'detected_objects', o.id)));
      tasks.filter((t) => t.roomId === roomId).forEach((t) => batch.delete(doc(db, 'cleaning_tasks', t.id)));
      scans.filter((s) => s.roomId === roomId).forEach((s) => batch.delete(doc(db, 'room_scans', s.id)));
      progressRecords.filter((r) => r.roomId === roomId).forEach((r) => batch.delete(doc(db, 'progress_records', r.id)));
      batch.delete(doc(db, 'rooms', roomId));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rooms/${roomId}`);
    }
  };

  const addPreference = async (input: {
    roomId: string;
    objectName: string;
    category: ObjectCategory;
    preferredLocation: string;
    storageType?: string;
    frequency?: 'daily' | 'occasional' | 'seasonal';
    clothingStatus?: 'clean' | 'laundry' | 'not_applicable';
    temporaryLocation?: string;
    notes?: string;
    confirmedByUser?: boolean;
  }) => {
    const uid = requireUid();
    const ref = doc(collection(db, 'room_preferences'));
    const path = `room_preferences/${ref.id}`;
    try {
      const payload: Record<string, unknown> = {
        userId: uid,
        roomId: input.roomId,
        objectName: input.objectName.trim().slice(0, 80),
        category: input.category,
        preferredLocation: input.preferredLocation.trim().slice(0, FIELD_LIMITS.locationMax),
        frequency: input.frequency ?? 'daily',
        clothingStatus: input.clothingStatus ?? 'not_applicable',
        confirmedByUser: input.confirmedByUser ?? true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (input.storageType?.trim()) payload.storageType = input.storageType.trim().slice(0, 60);
      if (input.temporaryLocation?.trim()) payload.temporaryLocation = input.temporaryLocation.trim().slice(0, FIELD_LIMITS.locationMax);
      if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, FIELD_LIMITS.notesMax);

      await setDoc(ref, payload);
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updatePreference = async (
    prefId: string,
    patch: Partial<
      Pick<
        RoomPreference,
        'objectName' | 'category' | 'preferredLocation' | 'storageType' | 'frequency' | 'clothingStatus' | 'temporaryLocation' | 'notes' | 'confirmedByUser'
      >
    >
  ) => {
    requireUid();
    const path = `room_preferences/${prefId}`;
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.objectName !== undefined) cleanPatch.objectName = patch.objectName.trim().slice(0, 80);
    if (patch.category !== undefined) cleanPatch.category = patch.category;
    if (patch.preferredLocation !== undefined) cleanPatch.preferredLocation = patch.preferredLocation.trim().slice(0, FIELD_LIMITS.locationMax);
    if (patch.storageType !== undefined) cleanPatch.storageType = patch.storageType.trim().slice(0, 60);
    if (patch.frequency !== undefined) cleanPatch.frequency = patch.frequency;
    if (patch.clothingStatus !== undefined) cleanPatch.clothingStatus = patch.clothingStatus;
    if (patch.temporaryLocation !== undefined) cleanPatch.temporaryLocation = patch.temporaryLocation.trim().slice(0, FIELD_LIMITS.locationMax);
    if (patch.notes !== undefined) cleanPatch.notes = patch.notes.trim().slice(0, FIELD_LIMITS.notesMax);
    if (patch.confirmedByUser !== undefined) cleanPatch.confirmedByUser = patch.confirmedByUser;
    try {
      await updateDoc(doc(db, 'room_preferences', prefId), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deletePreference = async (prefId: string) => {
    requireUid();
    try {
      await deleteDoc(doc(db, 'room_preferences', prefId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `room_preferences/${prefId}`);
    }
  };

  const saveScanAnalysis = async (input: {
    room: Room;
    sourceType: 'camera' | 'upload';
    photoSaved: boolean;
    thumbnailDataUrl?: string;
    analysis: AnalyzeRoomResponse;
  }) => {
    const uid = requireUid();
    const scanRef = doc(collection(db, 'room_scans'));
    const scanId = scanRef.id;
    const { room, analysis, photoSaved, thumbnailDataUrl, sourceType } = input;
    const misplacedCount = analysis.detectedObjects.filter((o) => o.isMisplaced).length;

    try {
      // 1. Write the RoomScan document first so ownsScan() resolves in rules for sub-items
      const scanPayload: Record<string, unknown> = {
        userId: uid,
        roomId: room.id,
        roomName: room.name.slice(0, FIELD_LIMITS.roomNameMax),
        sourceType,
        photoSaved: Boolean(photoSaved && thumbnailDataUrl),
        summary: analysis.summary.slice(0, FIELD_LIMITS.summaryMax),
        lightingAndClarity: analysis.lightingAndClarity,
        overallScore: analysis.overallScore,
        cleanlinessScore: analysis.cleanlinessScore,
        organizationScore: analysis.organizationScore,
        confidence: analysis.confidence,
        detectedObjectsCount: analysis.detectedObjects.length,
        misplacedCount,
        issueCount: analysis.visibleCleanlinessIssues.length,
        dimensionScores: analysis.dimensionScores,
        uncertaintyNotes: analysis.uncertaintyNotes.slice(0, 15).map((u) => u.slice(0, 240)),
        createdAt: serverTimestamp(),
      };
      if (photoSaved && thumbnailDataUrl && thumbnailDataUrl.length <= FIELD_LIMITS.thumbnailMax) {
        scanPayload.thumbnailDataUrl = thumbnailDataUrl;
      }
      await setDoc(scanRef, scanPayload);

      // 2. Batch write DetectedObjects, CleaningTasks, Room summary update, and ProgressRecord
      const batch = writeBatch(db);

      for (const obj of analysis.detectedObjects.slice(0, 40)) {
        const objRef = doc(collection(db, 'detected_objects'));
        batch.set(objRef, {
          userId: uid,
          roomId: room.id,
          scanId,
          name: obj.name.slice(0, FIELD_LIMITS.objectNameMax),
          category: obj.category,
          locationInImage: obj.locationInImage.slice(0, FIELD_LIMITS.locationMax),
          bbox: obj.bbox,
          confidence: obj.confidence,
          condition: obj.condition.slice(0, 120),
          isMisplaced: obj.isMisplaced,
          whyAttentionNeeded: obj.whyAttentionNeeded.slice(0, 300),
          recommendedAction: obj.recommendedAction.slice(0, 300),
          suggestedDestination: obj.suggestedDestination.slice(0, FIELD_LIMITS.locationMax),
          needsConfirmation: obj.needsConfirmation,
          userFeedback: 'none',
          createdAt: serverTimestamp(),
        });
      }

      for (const task of analysis.recommendations.slice(0, 25)) {
        const taskRef = doc(collection(db, 'cleaning_tasks'));
        batch.set(taskRef, {
          userId: uid,
          roomId: room.id,
          scanId,
          title: task.title.slice(0, FIELD_LIMITS.taskTitleMax),
          problem: task.problem.slice(0, 240),
          location: task.location.slice(0, FIELD_LIMITS.locationMax),
          reason: task.reason.slice(0, 300),
          action: task.action.slice(0, FIELD_LIMITS.taskActionMax),
          suggestedDestination: task.suggestedDestination.slice(0, FIELD_LIMITS.locationMax),
          ...(task.relatedObjectName ? { relatedObjectName: task.relatedObjectName.slice(0, 100) } : {}),
          priority: Math.max(1, Math.min(6, Math.round(task.priority))),
          priorityLabel: task.priorityLabel,
          estimatedMinutes: Math.max(1, Math.min(240, Math.round(task.estimatedMinutes))),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'rooms', room.id), {
        latestOverallScore: analysis.overallScore,
        latestCleanlinessScore: analysis.cleanlinessScore,
        latestOrganizationScore: analysis.organizationScore,
        scanCount: (room.scanCount || 0) + 1,
        lastScannedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const dateKey = getTodayDateKey();
      const progressId = `${uid}_${room.id}_${dateKey}`.slice(0, 128);
      const existingProgress = progressRecords.find((r) => r.id === progressId);
      if (existingProgress) {
        batch.update(doc(db, 'progress_records', progressId), {
          overallScore: analysis.overallScore,
          cleanlinessScore: analysis.cleanlinessScore,
          organizationScore: analysis.organizationScore,
          scansCompleted: (existingProgress.scansCompleted || 0) + 1,
        });
      } else {
        batch.set(doc(db, 'progress_records', progressId), {
          userId: uid,
          roomId: room.id,
          dateKey,
          overallScore: analysis.overallScore,
          cleanlinessScore: analysis.cleanlinessScore,
          organizationScore: analysis.organizationScore,
          tasksCompleted: 0,
          scansCompleted: 1,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      return scanId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `room_scans/${scanId}`);
    }
  };

  const deleteScanPhoto = async (scanId: string) => {
    requireUid();
    try {
      await updateDoc(doc(db, 'room_scans', scanId), {
        photoSaved: false,
        thumbnailDataUrl: deleteField(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `room_scans/${scanId}`);
    }
  };

  const deleteScan = async (scanId: string) => {
    requireUid();
    try {
      const batch = writeBatch(db);
      detectedObjects.filter((o) => o.scanId === scanId).forEach((o) => batch.delete(doc(db, 'detected_objects', o.id)));
      tasks.filter((t) => t.scanId === scanId).forEach((t) => batch.delete(doc(db, 'cleaning_tasks', t.id)));
      batch.delete(doc(db, 'room_scans', scanId));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `room_scans/${scanId}`);
    }
  };

  const updateDetectedObjectFeedback = async (
    objectId: string,
    patch: {
      userFeedback: ObjectFeedback;
      isMisplaced?: boolean;
      suggestedDestination?: string;
      needsConfirmation?: boolean;
    }
  ) => {
    requireUid();
    const cleanPatch: Record<string, unknown> = { userFeedback: patch.userFeedback };
    if (patch.isMisplaced !== undefined) cleanPatch.isMisplaced = patch.isMisplaced;
    if (patch.suggestedDestination !== undefined) {
      cleanPatch.suggestedDestination = patch.suggestedDestination.slice(0, FIELD_LIMITS.locationMax);
    }
    if (patch.needsConfirmation !== undefined) cleanPatch.needsConfirmation = patch.needsConfirmation;
    try {
      await updateDoc(doc(db, 'detected_objects', objectId), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `detected_objects/${objectId}`);
    }
  };

  const updateTaskStatus = async (taskId: string, status: TaskStatus, roomId?: string) => {
    const uid = requireUid();
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'cleaning_tasks', taskId), {
        status,
        updatedAt: serverTimestamp(),
      });
      if (status === 'completed' && roomId) {
        const dateKey = getTodayDateKey();
        const progressId = `${uid}_${roomId}_${dateKey}`.slice(0, 128);
        const existingProgress = progressRecords.find((r) => r.id === progressId);
        if (existingProgress) {
          batch.update(doc(db, 'progress_records', progressId), {
            tasksCompleted: (existingProgress.tasksCompleted || 0) + 1,
          });
        }
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cleaning_tasks/${taskId}`);
    }
  };

  const editTaskDetails = async (
    taskId: string,
    patch: { title: string; action: string; suggestedDestination: string }
  ) => {
    requireUid();
    try {
      await updateDoc(doc(db, 'cleaning_tasks', taskId), {
        title: patch.title.trim().slice(0, FIELD_LIMITS.taskTitleMax),
        action: patch.action.trim().slice(0, FIELD_LIMITS.taskActionMax),
        suggestedDestination: patch.suggestedDestination.trim().slice(0, FIELD_LIMITS.locationMax),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cleaning_tasks/${taskId}`);
    }
  };

  const deleteAllUserData = async () => {
    const uid = requireUid();
    try {
      const allRefs = [
        ...detectedObjects.map((d) => doc(db, 'detected_objects', d.id)),
        ...tasks.map((d) => doc(db, 'cleaning_tasks', d.id)),
        ...preferences.map((d) => doc(db, 'room_preferences', d.id)),
        ...scans.map((d) => doc(db, 'room_scans', d.id)),
        ...progressRecords.map((d) => doc(db, 'progress_records', d.id)),
        ...rooms.map((d) => doc(db, 'rooms', d.id)),
        doc(db, 'users', uid),
      ];
      // Commit in chunks of 400
      for (let i = 0; i < allRefs.length; i += 400) {
        const batch = writeBatch(db);
        allRefs.slice(i, i + 400).forEach((r) => batch.delete(r));
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  };

  return (
    <RoomSenseDataContext.Provider
      value={{
        rooms,
        preferences,
        scans,
        detectedObjects,
        tasks,
        progressRecords,
        loadingData,
        createRoom,
        updateRoom,
        deleteRoom,
        addPreference,
        updatePreference,
        deletePreference,
        saveScanAnalysis,
        deleteScanPhoto,
        deleteScan,
        updateDetectedObjectFeedback,
        updateTaskStatus,
        editTaskDetails,
        deleteAllUserData,
      }}
    >
      {children}
    </RoomSenseDataContext.Provider>
  );
};

export function useRoomSenseData() {
  const ctx = useContext(RoomSenseDataContext);
  if (!ctx) throw new Error('useRoomSenseData must be used inside RoomSenseDataProvider');
  return ctx;
}
