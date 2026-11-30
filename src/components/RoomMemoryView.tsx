import React, { useEffect, useState } from 'react';
import { Brain, Check, Clock, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useRoomSenseData } from '../hooks/useRoomSenseData';
import { CATEGORY_LABELS, ObjectCategory, RoomPreference } from '../types/roomSense';

interface RoomMemoryViewProps {
  initialRoomId?: string | null;
}

const STARTER_SUGGESTIONS: Array<{
  objectName: string;
  category: ObjectCategory;
  preferredLocation: string;
  storageType: string;
  clothingStatus: 'clean' | 'laundry' | 'not_applicable';
}> = [
  {
    objectName: 'Shoes',
    category: 'personal_belongings',
    preferredLocation: 'Shoe rack beside the door',
    storageType: 'Shoe rack',
    clothingStatus: 'not_applicable',
  },
  {
    objectName: 'Backpack',
    category: 'personal_belongings',
    preferredLocation: 'Hook behind the door',
    storageType: 'Wall hook',
    clothingStatus: 'not_applicable',
  },
  {
    objectName: 'Books',
    category: 'study_workspace',
    preferredLocation: 'Second shelf of the study table',
    storageType: 'Bookshelf',
    clothingStatus: 'not_applicable',
  },
  {
    objectName: 'Chargers & Cables',
    category: 'study_workspace',
    preferredLocation: 'Top desk drawer',
    storageType: 'Drawer',
    clothingStatus: 'not_applicable',
  },
  {
    objectName: 'Clean Clothes',
    category: 'clothing',
    preferredLocation: 'Wardrobe',
    storageType: 'Closet / Wardrobe',
    clothingStatus: 'clean',
  },
  {
    objectName: 'Worn Clothes',
    category: 'clothing',
    preferredLocation: 'Laundry basket',
    storageType: 'Hamper',
    clothingStatus: 'laundry',
  },
];

export const RoomMemoryView: React.FC<RoomMemoryViewProps> = ({ initialRoomId }) => {
  const { rooms, preferences, addPreference, updatePreference, deletePreference } =
    useRoomSenseData();

  const [selectedRoomId, setSelectedRoomId] = useState<string>(initialRoomId || rooms[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPref, setEditingPref] = useState<RoomPreference | null>(null);

  const [objectName, setObjectName] = useState('');
  const [category, setCategory] = useState<ObjectCategory>('personal_belongings');
  const [preferredLocation, setPreferredLocation] = useState('');
  const [storageType, setStorageType] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'occasional' | 'seasonal'>('daily');
  const [clothingStatus, setClothingStatus] = useState<'clean' | 'laundry' | 'not_applicable'>(
    'not_applicable'
  );
  const [temporaryLocation, setTemporaryLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialRoomId) {
      setSelectedRoomId(initialRoomId);
    } else if (!selectedRoomId && rooms.length > 0) {
      setSelectedRoomId(rooms[0].id);
    }
  }, [initialRoomId, rooms, selectedRoomId]);

  const roomPrefs = preferences.filter((p) => p.roomId === selectedRoomId);

  const openAddModal = () => {
    setEditingPref(null);
    setObjectName('');
    setCategory('personal_belongings');
    setPreferredLocation('');
    setStorageType('');
    setFrequency('daily');
    setClothingStatus('not_applicable');
    setTemporaryLocation('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (pref: RoomPreference) => {
    setEditingPref(pref);
    setObjectName(pref.objectName);
    setCategory(pref.category);
    setPreferredLocation(pref.preferredLocation);
    setStorageType(pref.storageType || '');
    setFrequency(pref.frequency);
    setClothingStatus(pref.clothingStatus);
    setTemporaryLocation(pref.temporaryLocation || '');
    setNotes(pref.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !objectName.trim() || !preferredLocation.trim()) return;
    setSaving(true);
    try {
      if (editingPref) {
        await updatePreference(editingPref.id, {
          objectName,
          category,
          preferredLocation,
          storageType,
          frequency,
          clothingStatus,
          temporaryLocation,
          notes,
          confirmedByUser: true,
        });
      } else {
        await addPreference({
          roomId: selectedRoomId,
          objectName,
          category,
          preferredLocation,
          storageType,
          frequency,
          clothingStatus,
          temporaryLocation,
          notes,
          confirmedByUser: true,
        });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#080E20] dark:text-white">
            Personalized Room Memory
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Teach RoomSense AI where your belongings belong so recommendations match your real setup.
          </p>
        </div>

        <button
          type="button"
          disabled={!selectedRoomId}
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 self-start cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Add Preference</span>
        </button>
      </div>

      {/* Room Filter Tabs */}
      {rooms.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {rooms.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRoomId(r.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                selectedRoomId === r.id
                  ? 'roomsense-gradient-bg text-white shadow-sm shadow-[#2563EB]/20'
                  : 'bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-[#1E293B] text-slate-600 dark:text-slate-400 hover:text-[#080E20] dark:hover:text-white'
              }`}
            >
              {r.name} ({preferences.filter((p) => p.roomId === r.id).length})
            </button>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          Create a room under My Rooms first to configure its Room Memory.
        </div>
      )}

      {selectedRoomId && (
        <>
          {/* Quick-Add Starter Templates */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-5">
            <div className="text-xs font-semibold text-[#080E20] dark:text-white mb-3">
              Quick-Add Common Rules
            </div>
            <div className="flex flex-wrap gap-2">
              {STARTER_SUGGESTIONS.map((s) => {
                const exists = roomPrefs.some(
                  (p) => p.objectName.toLowerCase() === s.objectName.toLowerCase()
                );
                return (
                  <button
                    key={s.objectName}
                    type="button"
                    disabled={exists}
                    onClick={() =>
                      addPreference({
                        roomId: selectedRoomId,
                        objectName: s.objectName,
                        category: s.category,
                        preferredLocation: s.preferredLocation,
                        storageType: s.storageType,
                        clothingStatus: s.clothingStatus,
                        confirmedByUser: true,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs text-left max-w-full transition-colors ${
                      exists
                        ? 'border-[#06B6D4]/40 bg-[#06B6D4]/10 text-cyan-700 dark:text-[#22D3EE] cursor-default'
                        : 'border-slate-200 dark:border-[#1E293B] hover:border-[#2563EB] hover:bg-[#2563EB]/5 cursor-pointer'
                    }`}
                  >
                    {exists ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Plus className="w-3.5 h-3.5 shrink-0" />}
                    <span className="break-words">
                      {s.objectName} → {s.preferredLocation}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Saved Memory List */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] divide-y divide-slate-100 dark:divide-[#1E293B]">
            {roomPrefs.map((pref) => (
              <div
                key={pref.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {CATEGORY_LABELS[pref.category]} · {pref.frequency} use
                    {pref.clothingStatus !== 'not_applicable' && ` · ${pref.clothingStatus}`}
                  </div>
                  <div className="text-base font-semibold text-[#080E20] dark:text-white flex flex-wrap items-center gap-2">
                    <span>{pref.objectName}</span>
                    <span className="text-slate-400 font-normal">→</span>
                    <span className="text-[#2563EB] dark:text-[#38BDF8] inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {pref.preferredLocation}
                    </span>
                  </div>
                  {pref.temporaryLocation && (
                    <div className="text-xs text-amber-600 dark:text-[#F5B942] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Temporarily relocated to: {pref.temporaryLocation}</span>
                    </div>
                  )}
                  {pref.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{pref.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(pref)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-500 hover:text-[#080E20] dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer"
                    aria-label={`Edit ${pref.objectName}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePreference(pref.id)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                    aria-label={`Delete ${pref.objectName}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {roomPrefs.length === 0 && (
              <div className="p-10 text-center">
                <Brain className="w-8 h-8 text-[#2563EB] dark:text-[#38BDF8] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#080E20] dark:text-white">
                  No custom memory rules for this room yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Use the quick-add templates above or click Add Preference to teach RoomSense AI your layout.
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Add / Edit Preference Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/65 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-[#1E293B] p-5 sm:p-6 space-y-4 shadow-2xl relative"
          >
            <div className="absolute top-0 inset-x-0 h-1 roomsense-arc-line" />
            <div className="flex items-center justify-between pt-1">
              <h2 className="text-lg font-bold text-[#080E20] dark:text-white">
                {editingPref ? 'Edit Memory Rule' : 'New Memory Rule'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#161F33] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                Object or Belonging
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={objectName}
                onChange={(e) => setObjectName(e.target.value)}
                placeholder="e.g. Headphones, Sneakers, Textbooks"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ObjectCategory)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                  Usage Frequency
                </label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as 'daily' | 'occasional' | 'seasonal')}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  <option value="daily">Daily</option>
                  <option value="occasional">Occasional</option>
                  <option value="seasonal">Seasonal</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                Preferred Storage Location
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={preferredLocation}
                onChange={(e) => setPreferredLocation(e.target.value)}
                placeholder="e.g. Second shelf of study table"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              />
            </div>

            {category === 'clothing' && (
              <div>
                <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                  Clothing Distinction
                </label>
                <select
                  value={clothingStatus}
                  onChange={(e) =>
                    setClothingStatus(e.target.value as 'clean' | 'laundry' | 'not_applicable')
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  <option value="clean">Clean / Folded</option>
                  <option value="laundry">Laundry / Needs Wash</option>
                  <option value="not_applicable">General</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                Temporary Location (Optional)
              </label>
              <input
                type="text"
                maxLength={160}
                value={temporaryLocation}
                onChange={(e) => setTemporaryLocation(e.target.value)}
                placeholder="If temporarily moved (e.g. drying rack)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-[#080E20] dark:text-slate-200">
                Notes (Optional)
              </label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Keep coiled inside felt tray"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Rule'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
