import React, { useState } from 'react';
import { Camera, DoorOpen, Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useRoomSenseData } from '../hooks/useRoomSenseData';
import { formatTimestamp } from '../lib/imageUtils';
import {
  DEFAULT_ROOM_WEIGHTS,
  DIMENSION_LABELS,
  DimensionKey,
  ROOM_TYPE_LABELS,
  Room,
  RoomType,
  RoomWeights,
} from '../types/roomSense';

interface RoomsViewProps {
  onStartScan: (roomId: string) => void;
  onOpenMemory: (roomId: string) => void;
  onOpenScan: (scanId: string) => void;
}

export const RoomsView: React.FC<RoomsViewProps> = ({
  onStartScan,
  onOpenMemory,
  onOpenScan,
}) => {
  const { rooms, scans, preferences, tasks, createRoom, updateRoom, deleteRoom } =
    useRoomSenseData();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<RoomType>('bedroom');
  const [description, setDescription] = useState('');
  const [weights, setWeights] = useState<RoomWeights>({ ...DEFAULT_ROOM_WEIGHTS });
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingRoom(null);
    setName('');
    setType('bedroom');
    setDescription('');
    setWeights({ ...DEFAULT_ROOM_WEIGHTS });
    setModalOpen(true);
  };

  const openEditModal = (room: Room) => {
    setEditingRoom(room);
    setName(room.name);
    setType(room.type);
    setDescription(room.description);
    setWeights({ ...DEFAULT_ROOM_WEIGHTS, ...room.weights });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (editingRoom) {
        await updateRoom(editingRoom.id, { name, type, description, weights });
      } else {
        await createRoom({ name, type, description, weights });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#080E20] dark:text-white">My Rooms</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Each room tracks independent scan history, object memory, cleaning tasks, and dimension weights.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Room</span>
        </button>
      </div>

      {rooms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-12 text-center">
          <DoorOpen className="w-9 h-9 text-[#2563EB] dark:text-[#38BDF8] mx-auto mb-3" />
          <h2 className="text-lg font-semibold">No rooms configured yet</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Create your first space—such as a Bedroom, Study Room, or Kitchen—to start scanning and saving room memory preferences.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Room</span>
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {rooms.map((room) => {
            const roomScans = scans.filter((s) => s.roomId === room.id);
            const latestScan = roomScans[0];
            const roomMemCount = preferences.filter((p) => p.roomId === room.id).length;
            const pendingCount = tasks.filter(
              (t) => t.roomId === room.id && t.status === 'pending'
            ).length;

            return (
              <div
                key={room.id}
                className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {latestScan?.thumbnailDataUrl ? (
                    <button
                      type="button"
                      onClick={() => onOpenScan(latestScan.id)}
                      className="w-full h-40 overflow-hidden bg-slate-100 dark:bg-[#070B14] block cursor-pointer"
                    >
                      <img
                        src={latestScan.thumbnailDataUrl}
                        alt={room.name}
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform"
                      />
                    </button>
                  ) : (
                    <div className="h-24 bg-[#F5F7FB] dark:bg-[#070B14] border-b border-slate-100 dark:border-[#1E293B] px-5 flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {ROOM_TYPE_LABELS[room.type]}
                      </span>
                      <DoorOpen className="w-5 h-5 text-[#2563EB] dark:text-[#38BDF8]" />
                    </div>
                  )}

                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {ROOM_TYPE_LABELS[room.type]} · {room.scanCount} {room.scanCount === 1 ? 'scan' : 'scans'}
                        </div>
                        <h2 className="text-lg font-bold text-[#080E20] dark:text-white mt-0.5 truncate">
                          {room.name}
                        </h2>
                      </div>
                      {typeof room.latestOverallScore === 'number' && (
                        <div className="text-right">
                          <div className="text-xl font-bold font-mono-tabular text-[#080E20] dark:text-white">
                            {room.latestOverallScore}
                          </div>
                          <div className="text-[11px] text-slate-400">Overall</div>
                        </div>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {room.description || 'No notes added for this space.'}
                    </p>

                    <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
                      <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#070B14] p-2.5">
                        <div className="text-slate-400">Cleanliness</div>
                        <div className="font-mono-tabular font-semibold text-[#06B6D4] dark:text-[#22D3EE] mt-0.5">
                          {room.latestCleanlinessScore ?? '—'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#070B14] p-2.5">
                        <div className="text-slate-400">Organized</div>
                        <div className="font-mono-tabular font-semibold text-[#6D28D9] dark:text-[#A78BFA] mt-0.5">
                          {room.latestOrganizationScore ?? '—'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F5F7FB] dark:bg-[#070B14] p-2.5">
                        <div className="text-slate-400">Tasks</div>
                        <div className="font-mono-tabular font-semibold mt-0.5">{pendingCount}</div>
                      </div>
                    </div>

                    {latestScan && (
                      <div className="text-[11px] text-slate-400">
                        Last scanned {formatTimestamp(latestScan.createdAt)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(room)}
                      aria-label={`Edit ${room.name}`}
                      className="p-2 rounded-lg text-slate-500 hover:text-[#080E20] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#161F33] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMemory(room.id)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-[#080E20] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#161F33] cursor-pointer"
                    >
                      Memory ({roomMemCount})
                    </button>
                    {confirmDeleteId === room.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteRoom(room.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(room.id)}
                        aria-label={`Delete ${room.name}`}
                        className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartScan(room.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Scan</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Room Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/65 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-[#1E293B] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{editingRoom ? 'Edit Room' : 'Create Room'}</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Room Name</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Master Bedroom"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Space Type</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as RoomType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {Object.entries(ROOM_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Notes</label>
              <input
                type="text"
                maxLength={300}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description of layout or focus areas"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Scoring Dimension Weights</span>
                </span>
                <button
                  type="button"
                  onClick={() => setWeights({ ...DEFAULT_ROOM_WEIGHTS })}
                  className="text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
                >
                  Reset defaults
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(Object.keys(DIMENSION_LABELS) as DimensionKey[]).map((key) => (
                  <div key={key} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-slate-400 truncate">
                      {DIMENSION_LABELS[key].label}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={weights[key]}
                      onChange={(e) =>
                        setWeights((prev) => ({
                          ...prev,
                          [key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-right font-mono-tabular"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer"
              >
                {saving ? 'Saving...' : editingRoom ? 'Save Changes' : 'Create Room'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
