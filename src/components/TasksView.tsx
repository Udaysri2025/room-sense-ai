import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Pencil } from 'lucide-react';
import { useRoomSenseData } from '../hooks/useRoomSenseData';
import { PRIORITY_LABELS, TaskStatus } from '../types/roomSense';

interface TasksViewProps {
  onOpenScan: (scanId: string) => void;
}

export const TasksView: React.FC<TasksViewProps> = ({ onOpenScan }) => {
  const { rooms, tasks, updateTaskStatus, editTaskDetails } = useRoomSenseData();

  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('pending');
  const [roomFilter, setRoomFilter] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAction, setEditAction] = useState('');
  const [editDest, setEditDest] = useState('');

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (roomFilter !== 'all' && t.roomId !== roomFilter) return false;
      return true;
    });
  }, [tasks, statusFilter, roomFilter]);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold text-[#080E20] dark:text-white">
          Cleaning &amp; Organization Tasks
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Actions generated directly from your room scans, prioritized by hygiene, safety, and misplaced objects.
        </p>
      </div>

      {/* Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-[#1E293B]">
          {(['pending', 'completed', 'skipped', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer transition-colors ${
                statusFilter === tab
                  ? 'roomsense-gradient-bg text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#080E20] dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <select
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
          className="w-full sm:w-auto max-w-full px-3.5 py-2 rounded-xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
        >
          <option value="all">All Rooms</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      {/* Tasks List */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] divide-y divide-slate-100 dark:divide-[#1E293B]">
        {filtered.map((task) => {
          const roomName = rooms.find((r) => r.id === task.roomId)?.name || 'Room';
          const isEditing = editingId === task.id;
          return (
            <div key={task.id} className="p-4 sm:p-5 space-y-2.5 min-w-0">
              {isEditing ? (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  />
                  <input
                    type="text"
                    value={editAction}
                    onChange={(e) => setEditAction(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  />
                  <input
                    type="text"
                    value={editDest}
                    onChange={(e) => setEditDest(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#0A101D] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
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
                        setEditingId(null);
                      }}
                      className="px-3.5 py-1.5 rounded-lg roomsense-gradient-bg text-white text-xs font-medium cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer"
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
                        {roomName} · {PRIORITY_LABELS[task.priorityLabel]?.label || 'Action'} · {task.location} · ~{task.estimatedMinutes} min
                      </div>
                      <h2
                        className={`text-base font-semibold mt-0.5 ${
                          task.status === 'completed'
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-[#080E20] dark:text-white'
                        }`}
                      >
                        {task.title}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenScan(task.scanId)}
                      className="text-xs font-medium text-[#2563EB] dark:text-[#38BDF8] hover:underline shrink-0 cursor-pointer"
                    >
                      View Scan
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {task.action}{' '}
                    {task.suggestedDestination ? `→ Destination: ${task.suggestedDestination}` : ''}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateTaskStatus(
                          task.id,
                          task.status === 'completed' ? 'pending' : 'completed',
                          task.roomId
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        task.status === 'completed'
                          ? 'bg-[#06B6D4]/15 text-cyan-700 dark:text-[#22D3EE]'
                          : 'bg-[#080E20] dark:bg-white text-white dark:text-[#080E20]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{task.status === 'completed' ? 'Completed' : 'Complete'}</span>
                    </button>

                    {(['skipped', 'not_applicable', 'incorrect'] as TaskStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateTaskStatus(task.id, st, task.roomId)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs text-slate-600 dark:text-slate-400 hover:text-[#080E20] dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer"
                      >
                        {st === 'skipped' ? 'Skip' : st === 'not_applicable' ? 'N/A' : 'Incorrect'}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(task.id);
                        setEditTitle(task.title);
                        setEditAction(task.action);
                        setEditDest(task.suggestedDestination);
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#080E20] dark:hover:text-white cursor-pointer"
                      aria-label="Edit recommendation"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="p-10 text-center">
            <ClipboardCheck className="w-8 h-8 text-[#06B6D4] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#080E20] dark:text-white">
              No tasks match this filter
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Scan a room to generate personalized recommendations from actual observations.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
