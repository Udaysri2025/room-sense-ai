import React from 'react';
import {
  ArrowRight,
  Brain,
  Camera,
  CheckCircle2,
  DoorOpen,
  Plus,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useRoomSenseData } from '../hooks/useRoomSenseData';
import { formatTimestamp } from '../lib/imageUtils';
import { PRIORITY_LABELS, ROOM_TYPE_LABELS } from '../types/roomSense';

interface DashboardViewProps {
  onStartScan: (roomId?: string) => void;
  onOpenRooms: () => void;
  onOpenMemory: () => void;
  onOpenTasks: () => void;
  onOpenScan: (scanId: string) => void;
  onOpenProgress: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onStartScan,
  onOpenRooms,
  onOpenMemory,
  onOpenTasks,
  onOpenScan,
  onOpenProgress,
}) => {
  const { profile } = useAuth();
  const { rooms, scans, tasks, preferences, progressRecords, updateTaskStatus, loadingData } =
    useRoomSenseData();

  const latestScan = scans[0];
  const pendingTasks = tasks.filter((t) => t.status === 'pending').slice(0, 5);
  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  const avgCleanliness =
    rooms.filter((r) => typeof r.latestCleanlinessScore === 'number').length > 0
      ? Math.round(
          rooms
            .filter((r) => typeof r.latestCleanlinessScore === 'number')
            .reduce((acc, r) => acc + (r.latestCleanlinessScore || 0), 0) /
            rooms.filter((r) => typeof r.latestCleanlinessScore === 'number').length
        )
      : latestScan?.cleanlinessScore ?? null;

  const avgOrganization =
    rooms.filter((r) => typeof r.latestOrganizationScore === 'number').length > 0
      ? Math.round(
          rooms
            .filter((r) => typeof r.latestOrganizationScore === 'number')
            .reduce((acc, r) => acc + (r.latestOrganizationScore || 0), 0) /
            rooms.filter((r) => typeof r.latestOrganizationScore === 'number').length
        )
      : latestScan?.organizationScore ?? null;

  const recentPoints = progressRecords.slice(-7);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-8">
      {/* Welcome & Prominent Scan CTA */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] overflow-hidden">
        <div className="h-1 w-full roomsense-arc-line" />
        <div className="p-5 sm:p-6 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              RoomSense Workspace · {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} tracked
            </p>
            <h1 className="mt-1 text-2xl md:text-3xl font-bold text-[#080E20] dark:text-white break-words">
              Welcome back, {profile?.displayName?.split(' ')[0] || 'there'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {pendingTasks.length > 0
                ? `You have ${tasks.filter((t) => t.status === 'pending').length} prioritized action items across your spaces.`
                : rooms.length === 0
                  ? 'Create a bedroom or study room profile and run your first live AI scan.'
                  : 'Scan a room anytime to refresh your cleanliness and organization baseline.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenMemory}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm font-medium text-[#080E20] dark:text-white hover:bg-slate-100 dark:hover:bg-[#161F33] cursor-pointer"
            >
              <Brain className="w-4 h-4 text-[#2563EB] dark:text-[#38BDF8]" />
              <span>Room Memory ({preferences.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onStartScan(rooms[0]?.id)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 transition-all cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Scan My Room</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary KPI Strip (Cleanliness vs Organization separated) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Visible Cleanliness</div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono-tabular text-[#06B6D4] dark:text-[#22D3EE]">
            {avgCleanliness !== null ? avgCleanliness : '—'}
            {avgCleanliness !== null && <span className="text-sm font-normal text-slate-400">/100</span>}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Surfaces, waste &amp; spills
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Organization Score</div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono-tabular roomsense-gradient-text">
            {avgOrganization !== null ? avgOrganization : '—'}
            {avgOrganization !== null && <span className="text-sm font-normal text-slate-400">/100</span>}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Placement, bed &amp; desk
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Completed Actions</div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono-tabular text-[#080E20] dark:text-white">
            {completedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Across {scans.length} {scans.length === 1 ? 'scan' : 'scans'}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">7-Day Trajectory</span>
            <TrendingUp className="w-4 h-4 text-[#06B6D4]" />
          </div>
          {recentPoints.length >= 2 ? (
            <svg viewBox="0 0 120 36" className="w-full h-9 mt-1" aria-label="Score trend sparkline">
              <defs>
                <linearGradient id="dashSparklineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#7C3AED" />
                  <stop offset="55%" stopColor="#2563EB" />
                  <stop offset="100%" stopColor="#06B6D4" />
                </linearGradient>
              </defs>
              <polyline
                fill="none"
                stroke="url(#dashSparklineGrad)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={recentPoints
                  .map((pt, idx) => {
                    const x = (idx / Math.max(1, recentPoints.length - 1)) * 114 + 3;
                    const y = 32 - (pt.overallScore / 100) * 28;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
            </svg>
          ) : (
            <div className="text-xs text-slate-400 mt-2">Complete 2+ scans to plot trend</div>
          )}
          <button
            type="button"
            onClick={onOpenProgress}
            className="text-xs font-medium text-[#2563EB] dark:text-[#38BDF8] hover:underline text-left mt-1 cursor-pointer"
          >
            View full analytics →
          </button>
        </div>
      </div>

      {/* Main Split: Rooms + Pending Tasks */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Rooms Overview */}
        <div className="lg:col-span-7 min-w-0 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#080E20] dark:text-white">My Rooms</h2>
            <button
              type="button"
              onClick={onOpenRooms}
              className="text-xs font-medium text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              Manage rooms →
            </button>
          </div>

          {loadingData ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-36 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] animate-pulse"
                />
              ))}
            </div>
          ) : rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-8 text-center">
              <DoorOpen className="w-8 h-8 text-[#2563EB] dark:text-[#38BDF8] mx-auto mb-3" />
              <h3 className="text-base font-semibold">Add your first room</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                Start with your bedroom, study room, or workspace to build tailored room memory and track cleanliness over time.
              </p>
              <button
                type="button"
                onClick={onOpenRooms}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl roomsense-gradient-bg text-white text-xs font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Bedroom Profile</span>
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {rooms.map((room) => (
                <div
                  key={room.id}
                  className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {ROOM_TYPE_LABELS[room.type]} · {room.scanCount} {room.scanCount === 1 ? 'scan' : 'scans'}
                      </span>
                      {typeof room.latestOverallScore === 'number' && (
                        <span className="font-mono-tabular text-sm font-bold text-[#080E20] dark:text-white">
                          {room.latestOverallScore}/100
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-[#080E20] dark:text-white mt-1">
                      {room.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {room.description || 'No description added.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-[#1E293B] text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {typeof room.latestCleanlinessScore === 'number'
                        ? `Clean ${room.latestCleanlinessScore} · Org ${room.latestOrganizationScore}`
                        : 'Ready for first scan'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartScan(room.id)}
                      className="inline-flex items-center gap-1 font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
                    >
                      <span>Scan</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Recent Scans */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-[#080E20] dark:text-white">Recent Scans</h2>
              <button
                type="button"
                onClick={onOpenProgress}
                className="text-xs font-medium text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
              >
                Scan history →
              </button>
            </div>
            <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] divide-y divide-slate-100 dark:divide-[#1E293B]">
              {scans.slice(0, 4).map((scan) => (
                <button
                  key={scan.id}
                  type="button"
                  onClick={() => onOpenScan(scan.id)}
                  className="w-full p-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-[#161F33] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {scan.thumbnailDataUrl ? (
                      <img
                        src={scan.thumbnailDataUrl}
                        alt={scan.roomName}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-[#1E293B]"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#F5F7FB] dark:bg-[#070B14] flex items-center justify-center shrink-0">
                        <Sparkles className="w-5 h-5 text-[#2563EB] dark:text-[#38BDF8]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#080E20] dark:text-white truncate">
                        {scan.roomName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {formatTimestamp(scan.createdAt)} · {scan.misplacedCount} misplaced · {scan.issueCount} hygiene issues
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold font-mono-tabular text-[#080E20] dark:text-white">
                      {scan.overallScore}/100
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                      C {scan.cleanlinessScore} · O {scan.organizationScore}
                    </div>
                  </div>
                </button>
              ))}
              {scans.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No room scans recorded yet.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Pending Cleaning Tasks */}
        <div className="lg:col-span-5 min-w-0 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#080E20] dark:text-white">
              Priority Actions
            </h2>
            <button
              type="button"
              onClick={onOpenTasks}
              className="text-xs font-medium text-[#2563EB] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              All tasks →
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] divide-y divide-slate-100 dark:divide-[#1E293B]">
            {pendingTasks.map((task) => {
              const roomName = rooms.find((r) => r.id === task.roomId)?.name || 'Room';
              return (
                <div key={task.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {roomName} · {PRIORITY_LABELS[task.priorityLabel]?.label || 'Action'} · ~{task.estimatedMinutes}m
                    </div>
                    <div className="text-sm font-medium text-[#080E20] dark:text-white mt-0.5">
                      {task.title}
                    </div>
                    {task.suggestedDestination && (
                      <div className="text-xs text-[#2563EB] dark:text-[#38BDF8] mt-0.5">
                        → {task.suggestedDestination}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => updateTaskStatus(task.id, 'completed', task.roomId)}
                    aria-label={`Complete ${task.title}`}
                    className="p-2 rounded-xl border border-slate-200 dark:border-[#1E293B] hover:border-[#06B6D4] hover:text-[#06B6D4] transition-colors shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
            {pendingTasks.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                All caught up. Run a fresh scan whenever you want updated guidance.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
